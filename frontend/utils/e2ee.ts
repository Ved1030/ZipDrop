import {
  createUploadSession,
  uploadChunk,
  finalizeUpload,
  abortUploadSession,
  downloadE2EECiphertext,
  EncryptedTextPayload,
} from "./api";
import { isExistingShareCode } from "@/lib/sharePolicy";

const E2EE_VERSION = 2;
const LEGACY_E2EE_VERSION = 1;
const KEY_SIZE_BITS = 256;
const NONCE_SIZE_BYTES = 12;
const TAG_SIZE_BYTES = 16;
const CHUNK_SIZE = 1024 * 1024;

export class E2EEError extends Error {
  readonly code: string;

  constructor(message: string, code = "E2EE_ERROR") {
    super(message);
    this.name = "E2EEError";
    this.code = code;
  }
}

function getCrypto(): SubtleCrypto {
  if (typeof window === "undefined" || !window.crypto || !window.crypto.subtle) {
    throw new E2EEError("Web Crypto API not available", "CRYPTO_UNAVAILABLE");
  }
  return window.crypto.subtle;
}

function getCryptoGlobal(): Crypto {
  if (typeof window === "undefined" || !window.crypto) {
    throw new E2EEError("Web Crypto API not available", "CRYPTO_UNAVAILABLE");
  }
  return window.crypto;
}

function generateRandomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  getCryptoGlobal().getRandomValues(bytes);
  return bytes;
}

function base64UrlEncode(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}

function base64UrlDecode(str: string): Uint8Array {
  const normalized = str.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function base64UrlToArrayBuffer(str: string): ArrayBuffer {
  const bytes = base64UrlDecode(str);
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

async function generateFileKey(): Promise<CryptoKey> {
  return getCrypto().generateKey(
    { name: "AES-GCM", length: KEY_SIZE_BITS },
    true,
    ["encrypt", "decrypt"]
  );
}

export async function exportKey(key: CryptoKey): Promise<string> {
  return base64UrlEncode(await getCrypto().exportKey("raw", key));
}

export async function importKey(rawKey: string): Promise<CryptoKey> {
  return getCrypto().importKey(
    "raw",
    base64UrlToArrayBuffer(rawKey),
    { name: "AES-GCM", length: KEY_SIZE_BITS },
    true,
    ["encrypt", "decrypt"]
  );
}

function createEncryptionHeader(
  nonce: Uint8Array,
  chunkCount: number,
  fileSize: number,
  fileName: string,
  chunkSizes: number[]
): ArrayBuffer {
  const fileNameBytes = new TextEncoder().encode(fileName);
  const offset = 19 + fileNameBytes.length;
  const header = new ArrayBuffer(offset + nonce.length + 4 + chunkSizes.length * 8);
  const view = new DataView(header);

  view.setUint8(0, E2EE_VERSION);
  view.setUint32(1, nonce.length, false);
  view.setUint32(5, chunkCount, false);
  view.setBigUint64(9, BigInt(fileSize), false);
  view.setUint16(17, fileNameBytes.length, false);
  new Uint8Array(header, 19, fileNameBytes.length).set(fileNameBytes);
  new Uint8Array(header, offset, nonce.length).set(nonce);

  const sizesOffset = offset + nonce.length;
  new DataView(header, sizesOffset).setUint32(0, chunkSizes.length, false);
  const sizesView = new DataView(header, sizesOffset + 4);
  for (let i = 0; i < chunkSizes.length; i++) {
    sizesView.setBigUint64(i * 8, BigInt(chunkSizes[i]), false);
  }

  return header;
}

interface ParsedHeader {
  version: number;
  nonce: Uint8Array;
  chunkCount: number;
  fileSize: number;
  fileName: string;
  headerSize: number;
  chunkSizes: number[];
}

function parseEncryptionHeader(headerBuffer: ArrayBuffer): ParsedHeader {
  if (headerBuffer.byteLength < 19) {
    throw new E2EEError("Invalid encryption header: too small", "INVALID_HEADER");
  }

  const view = new DataView(headerBuffer);
  const version = view.getUint8(0);
  if (version !== E2EE_VERSION && version !== LEGACY_E2EE_VERSION) {
    throw new E2EEError(`Unsupported encryption version: ${version}`, "UNSUPPORTED_VERSION");
  }

  const nonceLength = view.getUint32(1, false);
  const chunkCount = view.getUint32(5, false);
  const fileSize = Number(view.getBigUint64(9, false));
  const fileNameLength = view.getUint16(17, false);
  const fileNameEnd = 19 + fileNameLength;

  if (nonceLength !== NONCE_SIZE_BYTES || headerBuffer.byteLength < fileNameEnd + nonceLength + 4) {
    throw new E2EEError("Invalid encryption header: truncated", "TRUNCATED_HEADER");
  }

  const fileName = new TextDecoder().decode(new Uint8Array(headerBuffer, 19, fileNameLength));
  const nonce = new Uint8Array(headerBuffer, fileNameEnd, nonceLength);
  const sizesOffset = fileNameEnd + nonceLength;
  const chunkSizesCount = new DataView(headerBuffer, sizesOffset).getUint32(0, false);
  const headerSize = sizesOffset + 4 + chunkSizesCount * 8;

  if (headerBuffer.byteLength < headerSize) {
    throw new E2EEError("Invalid encryption header: truncated chunk sizes", "TRUNCATED_HEADER");
  }

  const sizesView = new DataView(headerBuffer, sizesOffset + 4);
  const chunkSizes: number[] = [];
  for (let i = 0; i < chunkSizesCount; i++) {
    chunkSizes.push(Number(sizesView.getBigUint64(i * 8, false)));
  }

  if (chunkSizes.length !== chunkCount) {
    throw new E2EEError("Chunk count mismatch in encryption header", "INVALID_HEADER");
  }

  return { version, nonce, chunkCount, fileSize, fileName, headerSize, chunkSizes };
}

function deriveChunkNonce(nonce: Uint8Array, chunkIndex: number): Uint8Array {
  const chunkNonce = new Uint8Array(nonce);
  let index = chunkIndex;
  for (let i = NONCE_SIZE_BYTES - 1; i >= 0 && index > 0; i--) {
    const carry = index & 0xff;
    chunkNonce[i] = (chunkNonce[i] + carry) & 0xff;
    index = Math.floor(index / 256);
  }
  return chunkNonce;
}

function chunkAdditionalData(
  version: number,
  chunkIndex: number,
  chunkCount: number,
  fileSize: number,
  fileName: string,
  plainLength: number,
  cipherLength: number
): ArrayBuffer {
  if (version === LEGACY_E2EE_VERSION) return new ArrayBuffer(0);
  const value = `zipdrop:e2ee:v${version}:chunk:${chunkIndex}:${chunkCount}:${fileSize}:${plainLength}:${cipherLength}:${fileName}`;
  return new TextEncoder().encode(value).buffer as ArrayBuffer;
}

async function encryptChunk(
  key: CryptoKey,
  data: ArrayBuffer,
  nonce: Uint8Array,
  chunkIndex: number,
  additionalData: ArrayBuffer
): Promise<Uint8Array> {
  return new Uint8Array(await getCrypto().encrypt(
    {
      name: "AES-GCM",
      iv: deriveChunkNonce(nonce, chunkIndex) as BufferSource,
      tagLength: TAG_SIZE_BYTES * 8,
      additionalData,
    },
    key,
    data
  ));
}

async function decryptChunk(
  key: CryptoKey,
  encryptedData: ArrayBuffer,
  nonce: Uint8Array,
  chunkIndex: number,
  additionalData: ArrayBuffer
): Promise<Uint8Array> {
  try {
    return new Uint8Array(await getCrypto().decrypt(
      {
        name: "AES-GCM",
        iv: deriveChunkNonce(nonce, chunkIndex) as BufferSource,
        tagLength: TAG_SIZE_BYTES * 8,
        additionalData,
      },
      key,
      encryptedData
    ));
  } catch {
    throw new E2EEError("Decryption failed - authentication tag verification failed", "DECRYPT_AUTH_FAILED");
  }
}

export interface E2EEFileData {
  key: string;
  header: string;
  chunks: string[];
  fileName: string;
  fileSize: number;
  mimeType: string;
  chunkCount: number;
}

export interface DecryptedFileResult {
  blob: Blob;
  fileName: string;
  fileSize: number;
  mimeType: string;
}

export async function encryptFile(
  file: File,
  onProgress?: (progress: number) => void
): Promise<E2EEFileData> {
  const key = await generateFileKey();
  const nonce = generateRandomBytes(NONCE_SIZE_BYTES);
  const fileSize = file.size;
  const fileName = file.name;
  const chunkCount = Math.ceil(fileSize / CHUNK_SIZE);
  const chunkSizes: number[] = [];
  const chunks: string[] = [];
  let totalProcessed = 0;

  for (let chunkIndex = 0; chunkIndex < chunkCount; chunkIndex++) {
    const start = chunkIndex * CHUNK_SIZE;
    const end = Math.min(start + CHUNK_SIZE, fileSize);
    const chunk = await file.slice(start, end).arrayBuffer();
    chunkSizes.push(chunk.byteLength);
    const cipherLength = chunk.byteLength + TAG_SIZE_BYTES;
    const aad = chunkAdditionalData(E2EE_VERSION, chunkIndex, chunkCount, fileSize, fileName, chunk.byteLength, cipherLength);
    const encrypted = await encryptChunk(key, chunk, nonce, chunkIndex, aad);
    chunks.push(base64UrlEncode(encrypted));
    totalProcessed += chunk.byteLength;
    onProgress?.(totalProcessed / fileSize);
  }

  const header = createEncryptionHeader(nonce, chunkCount, fileSize, fileName, chunkSizes);

  return {
    key: await exportKey(key),
    header: base64UrlEncode(header),
    chunks,
    fileName,
    fileSize,
    mimeType: file.type || "application/octet-stream",
    chunkCount,
  };
}

export async function decryptFile(
  encryptedData: E2EEFileData,
  keyRaw: string,
  onProgress?: (progress: number) => void
): Promise<DecryptedFileResult> {
  const key = await importKey(keyRaw);
  const header = parseEncryptionHeader(base64UrlToArrayBuffer(encryptedData.header));
  const parts: ArrayBuffer[] = [];
  let totalProcessed = 0;

  for (let chunkIndex = 0; chunkIndex < header.chunkCount; chunkIndex++) {
    const cipher = base64UrlToArrayBuffer(encryptedData.chunks[chunkIndex]);
    const plainLength = header.chunkSizes[chunkIndex];
    const aad = chunkAdditionalData(
      header.version,
      chunkIndex,
      header.chunkCount,
      header.fileSize,
      header.fileName,
      plainLength,
      cipher.byteLength
    );
    const decrypted = await decryptChunk(key, cipher, header.nonce, chunkIndex, aad);
    if (decrypted.byteLength !== plainLength) {
      throw new E2EEError("Chunk size mismatch", "CHUNK_SIZE_MISMATCH");
    }
    parts.push(decrypted.buffer as ArrayBuffer);
    totalProcessed += decrypted.byteLength;
    onProgress?.(totalProcessed / header.fileSize);
  }

  if (totalProcessed !== header.fileSize) {
    throw new E2EEError("Decrypted file size mismatch", "SIZE_MISMATCH");
  }

  return {
    blob: new Blob(parts, { type: encryptedData.mimeType }),
    fileName: header.fileName,
    fileSize: totalProcessed,
    mimeType: encryptedData.mimeType,
  };
}

export interface E2EETextData {
  version: number;
  key: string;
  nonce: string;
  ciphertext: string;
  authTag: string;
  originalLength: number;
}

function textAdditionalData(version: number, nonce: string, originalLength: number): ArrayBuffer {
  return new TextEncoder().encode(`zipdrop:e2ee:v${version}:text:${nonce}:${originalLength}`).buffer as ArrayBuffer;
}

export async function encryptText(text: string): Promise<E2EETextData> {
  const key = await generateFileKey();
  const nonce = generateRandomBytes(NONCE_SIZE_BYTES);
  const nonceB64 = base64UrlEncode(nonce);
  const data = new TextEncoder().encode(text);
  const encrypted = new Uint8Array(await getCrypto().encrypt(
    {
      name: "AES-GCM",
      iv: nonce as BufferSource,
      tagLength: TAG_SIZE_BYTES * 8,
      additionalData: textAdditionalData(E2EE_VERSION, nonceB64, data.byteLength),
    },
    key,
    data
  ));

  return {
    version: E2EE_VERSION,
    key: await exportKey(key),
    nonce: nonceB64,
    ciphertext: base64UrlEncode(encrypted.slice(0, -TAG_SIZE_BYTES)),
    authTag: base64UrlEncode(encrypted.slice(-TAG_SIZE_BYTES)),
    originalLength: data.byteLength,
  };
}

export async function decryptText(payload: EncryptedTextPayload, keyRaw: string): Promise<string> {
  const key = await importKey(keyRaw);
  const ciphertext = base64UrlDecode(payload.ciphertext);
  const authTag = base64UrlDecode(payload.authTag);
  const combined = new Uint8Array(ciphertext.byteLength + authTag.byteLength);
  combined.set(ciphertext, 0);
  combined.set(authTag, ciphertext.byteLength);

  try {
    const decrypted = await getCrypto().decrypt(
      {
        name: "AES-GCM",
        iv: base64UrlDecode(payload.nonce) as BufferSource,
        tagLength: TAG_SIZE_BYTES * 8,
        additionalData: textAdditionalData(payload.version || LEGACY_E2EE_VERSION, payload.nonce, payload.originalLength),
      },
      key,
      combined
    );
    return new TextDecoder().decode(decrypted);
  } catch {
    throw new E2EEError("Text decryption failed - authentication tag verification failed", "DECRYPT_AUTH_FAILED");
  }
}

export function generateSharingSecret(): string {
  return base64UrlEncode(generateRandomBytes(32));
}

export interface UploadSessionResult {
  sessionId: string;
  fileId: string;
  chunkSize: number;
  uploadToken: string;
}

export interface BinaryChunkUploadOptions {
  file: File;
  code?: string;
  chunkSize?: number;
  onProgress?: (phase: "encrypting" | "uploading" | "finalizing", progress: number, currentFile?: string) => void;
  onSessionCreated?: (sessionId: string, fileId: string) => void;
  onChunkUploaded?: (chunkIndex: number, totalChunks: number) => void;
  signal?: AbortSignal;
}

export interface E2EEUploadResult {
  code: string;
  key: string;
  shareUrl: string;
  fileId: string;
}

export async function encryptAndUploadFile(
  options: BinaryChunkUploadOptions
): Promise<E2EEUploadResult> {
  const { file, code, chunkSize = 2 * 1024 * 1024, onProgress, onSessionCreated, onChunkUploaded, signal } = options;

  if (chunkSize < 1024 * 1024 || chunkSize > 4 * 1024 * 1024) {
    throw new E2EEError("Chunk size must be between 1MB and 4MB", "INVALID_CHUNK_SIZE");
  }

  const fileSize = file.size;
  const fileName = file.name;
  const chunkCount = Math.ceil(fileSize / chunkSize);
  const key = await generateFileKey();
  const keyRaw = await exportKey(key);
  const nonce = generateRandomBytes(NONCE_SIZE_BYTES);
  const chunkSizes: number[] = [];
  const ciphertextSizes: number[] = [];

  for (let i = 0; i < chunkCount; i++) {
    const plainLength = Math.min(chunkSize, fileSize - i * chunkSize);
    chunkSizes.push(plainLength);
    ciphertextSizes.push(plainLength + TAG_SIZE_BYTES);
  }

  const header = createEncryptionHeader(nonce, chunkCount, fileSize, fileName, chunkSizes);
  let sessionId: string | null = null;
  let uploadToken: string | null = null;

  try {
    onProgress?.("encrypting", 0, "Initializing upload session...");
    const session = await createUploadSession({
      fileName,
      fileSize,
      mimeType: file.type || "application/octet-stream",
      chunkCount,
      chunkSize,
      header: base64UrlEncode(header),
      ciphertextSizes,
      code,
    });
    sessionId = session.sessionId;
    uploadToken = session.uploadToken;
    if (session.chunkSize !== chunkSize) {
      throw new E2EEError("Server returned different chunk size", "CHUNK_SIZE_MISMATCH");
    }

    onSessionCreated?.(sessionId, session.fileId);
    onProgress?.("uploading", 0.1, "Starting chunk uploads...");

    for (let chunkIndex = 0; chunkIndex < chunkCount; chunkIndex++) {
      if (signal?.aborted) {
        throw new E2EEError("Upload aborted", "ABORTED");
      }

      const start = chunkIndex * chunkSize;
      const end = Math.min(start + chunkSize, fileSize);
      const plain = await file.slice(start, end).arrayBuffer();
      const aad = chunkAdditionalData(
        E2EE_VERSION,
        chunkIndex,
        chunkCount,
        fileSize,
        fileName,
        plain.byteLength,
        plain.byteLength + TAG_SIZE_BYTES
      );
      const cipher = await encryptChunk(key, plain, nonce, chunkIndex, aad);
      await uploadChunk(sessionId, chunkIndex, cipher, uploadToken);
      onChunkUploaded?.(chunkIndex, chunkCount);
      onProgress?.("uploading", 0.1 + 0.8 * (chunkIndex + 1) / chunkCount, `Uploading chunk ${chunkIndex + 1}/${chunkCount}`);
    }

    onProgress?.("finalizing", 0.9, "Finalizing upload...");
    const finalized = await finalizeUpload(sessionId, chunkCount, uploadToken);

    return {
      code: finalized.code,
      key: keyRaw,
      shareUrl: buildE2EEReceiveUrl(finalized.code, keyRaw),
      fileId: finalized.code,
    };
  } catch (error) {
    if (sessionId && uploadToken) {
      await abortUploadSession(sessionId, uploadToken);
    }
    throw error;
  }
}

export interface E2EEDecryptOptions {
  code: string;
  index: number;
  keyRaw: string;
  onProgress?: (progress: number) => void;
  onChunk?: (chunk: Uint8Array, final: boolean) => Promise<void> | void;
}

export async function downloadAndDecryptFile(options: E2EEDecryptOptions): Promise<Blob | null> {
  const { code, index, keyRaw, onProgress, onChunk } = options;
  const key = await importKey(keyRaw);
  const response = await downloadE2EECiphertext(code, index);
  if (!response.body) {
    throw new E2EEError("Streaming download is not supported in this browser", "STREAM_UNAVAILABLE");
  }

  const reader = response.body.getReader();
  let pending = new Uint8Array(0);

  const appendPending = (chunk: Uint8Array) => {
    if (chunk.byteLength === 0) return;
    const merged = new Uint8Array(pending.byteLength + chunk.byteLength);
    merged.set(pending, 0);
    merged.set(chunk, pending.byteLength);
    pending = merged;
  };

  const tryParseHeader = (): ParsedHeader | null => {
    if (pending.byteLength < 19) return null;
    const preliminary = new DataView(pending.buffer, pending.byteOffset, pending.byteLength);
    const fileNameEnd = 19 + preliminary.getUint16(17, false);
    const nonceLength = preliminary.getUint32(1, false);
    if (pending.byteLength < fileNameEnd + nonceLength + 4) return null;
    const sizesOffset = fileNameEnd + nonceLength;
    const sizesCount = preliminary.getUint32(sizesOffset, false);
    const minimum = sizesOffset + 4 + sizesCount * 8;
    if (pending.byteLength < minimum) return null;
    return parseEncryptionHeader(pending.buffer.slice(pending.byteOffset, pending.byteOffset + minimum) as ArrayBuffer);
  };

  let parsed: ParsedHeader | null = null;
  while (!parsed) {
    const { done, value } = await reader.read();
    if (done || !value) {
      throw new E2EEError("Download ended before encryption header was complete", "TRUNCATED_HEADER");
    }
    appendPending(value);
    const candidate = tryParseHeader();
    if (candidate) {
      parsed = candidate;
      pending = pending.slice(candidate.headerSize);
    }
  }
  const parsedHeader = parsed;
  const parts: BlobPart[] = [];
  let chunkIndex = 0;
  let totalPlain = 0;

  const processChunk = async (cipherBytes: Uint8Array) => {
    if (chunkIndex >= parsedHeader.chunkCount) {
      throw new E2EEError("Unexpected extra ciphertext", "EXTRA_CIPHERTEXT");
    }
    const plainLength = parsedHeader.chunkSizes[chunkIndex];
    const aad = chunkAdditionalData(
      parsedHeader.version,
      chunkIndex,
      parsedHeader.chunkCount,
      parsedHeader.fileSize,
      parsedHeader.fileName,
      plainLength,
      cipherBytes.byteLength
    );
    const plain = await decryptChunk(
      key,
      cipherBytes.buffer.slice(cipherBytes.byteOffset, cipherBytes.byteOffset + cipherBytes.byteLength) as ArrayBuffer,
      parsedHeader.nonce,
      chunkIndex,
      aad
    );
    if (plain.byteLength !== plainLength) {
      throw new E2EEError("Chunk size mismatch", "CHUNK_SIZE_MISMATCH");
    }
    totalPlain += plain.byteLength;
    if (parsedHeader.fileSize > 0) {
      onProgress?.(totalPlain / parsedHeader.fileSize);
    }
    if (onChunk) {
      await onChunk(plain, chunkIndex === parsedHeader.chunkCount - 1);
    } else {
      parts.push(plain.slice().buffer as ArrayBuffer);
    }
    chunkIndex++;
  };

  const consume = async (bytes: Uint8Array) => {
    appendPending(bytes);
    while (chunkIndex < parsedHeader.chunkCount && pending.byteLength >= parsedHeader.chunkSizes[chunkIndex] + TAG_SIZE_BYTES) {
      const size = parsedHeader.chunkSizes[chunkIndex] + TAG_SIZE_BYTES;
      const cipherBytes = pending.slice(0, size);
      pending = pending.slice(size);
      await processChunk(cipherBytes);
    }
  };

  await consume(new Uint8Array(0));
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    await consume(value);
  }

  if (pending.byteLength !== 0 || chunkIndex !== parsedHeader.chunkCount || totalPlain !== parsedHeader.fileSize) {
    throw new E2EEError("Downloaded ciphertext is incomplete or malformed", "INVALID_CIPHERTEXT");
  }

  if (onChunk) return null;
  return new Blob(parts, { type: "application/octet-stream" });
}

export function buildE2EEReceiveUrl(code: string, secret: string): string {
  const baseUrl = typeof window !== "undefined" && window.location?.origin
    ? window.location.origin
    : process.env.NEXT_PUBLIC_SITE_URL || "https://www.getzipdrop.com";
  return `${baseUrl}/receive/${code}#${secret}`;
}

export function parseE2EEReceiveUrl(url: string): { code: string | null; secret: string | null } {
  try {
    const hashIndex = url.indexOf("#");
    if (hashIndex === -1) return { code: null, secret: null };
    const pathname = new URL(url, "https://www.getzipdrop.com").pathname;
    const codeMatch = pathname.match(/^\/receive\/([^/]+)\/?$/);
    return {
      code: isExistingShareCode(codeMatch?.[1]) ? codeMatch[1] : null,
      secret: url.substring(hashIndex + 1),
    };
  } catch {
    return { code: null, secret: null };
  }
}

export function extractE2EESecretFromHash(): string | null {
  if (typeof window === "undefined") return null;
  const hash = window.location.hash;
  if (!hash || hash.length < 2) return null;
  return hash.substring(1);
}

export function clearE2EESecretFromUrl(): void {
  if (typeof window !== "undefined" && window.history && window.location.hash) {
    window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
  }
}

export function isE2EEAvailable(): boolean {
  return typeof window !== "undefined" &&
    window.crypto &&
    window.crypto.subtle &&
    typeof window.crypto.subtle.encrypt === "function" &&
    typeof window.crypto.subtle.decrypt === "function" &&
    typeof window.crypto.subtle.generateKey === "function" &&
    typeof window.crypto.subtle.importKey === "function" &&
    typeof window.crypto.subtle.exportKey === "function";
}
