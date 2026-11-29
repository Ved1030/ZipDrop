const E2EE_VERSION = 1;
const KEY_SIZE_BITS = 256;
const NONCE_SIZE_BYTES = 12;
const TAG_SIZE_BYTES = 16;
const CHUNK_SIZE = 1024 * 1024; // 1 MB chunks for large files

export class E2EEError extends Error {
  readonly code: string;

  constructor(message: string, code = 'E2EE_ERROR') {
    super(message);
    this.name = 'E2EEError';
    this.code = code;
  }
}

function getCrypto(): SubtleCrypto {
  if (typeof window === 'undefined' || !window.crypto || !window.crypto.subtle) {
    throw new E2EEError('Web Crypto API not available', 'CRYPTO_UNAVAILABLE');
  }
  return window.crypto.subtle;
}

function getCryptoGlobal(): Crypto {
  if (typeof window === 'undefined' || !window.crypto) {
    throw new E2EEError('Web Crypto API not available', 'CRYPTO_UNAVAILABLE');
  }
  return window.crypto;
}

function generateRandomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  getCryptoGlobal().getRandomValues(bytes);
  return bytes;
}

function base64UrlEncode(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer as ArrayBuffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
}

function base64UrlDecode(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function arrayBufferToBase64Url(buffer: ArrayBuffer): string {
  return base64UrlEncode(new Uint8Array(buffer));
}

function base64UrlToArrayBuffer(str: string): ArrayBuffer {
  return base64UrlDecode(str).buffer as ArrayBuffer;
}

async function deriveKeyFromPassword(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const keyMaterial = await getCrypto().importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  
  return getCrypto().deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: KEY_SIZE_BITS },
    false,
    ['encrypt', 'decrypt']
  );
}

async function generateFileKey(): Promise<CryptoKey> {
  return getCrypto().generateKey(
    { name: 'AES-GCM', length: KEY_SIZE_BITS },
    true,
    ['encrypt', 'decrypt']
  );
}

export async function exportKey(key: CryptoKey): Promise<string> {
  const raw = await getCrypto().exportKey('raw', key);
  return arrayBufferToBase64Url(raw);
}

export async function importKey(rawKey: string): Promise<CryptoKey> {
  const keyData = base64UrlToArrayBuffer(rawKey);
  return getCrypto().importKey(
    'raw',
    keyData,
    { name: 'AES-GCM', length: KEY_SIZE_BITS },
    true,
    ['encrypt', 'decrypt']
  );
}

function createEncryptionHeader(
  version: number, 
  nonce: Uint8Array, 
  chunkCount: number, 
  fileSize: number, 
  fileName: string,
  chunkSizes?: number[]
): ArrayBuffer {
  const encoder = new TextEncoder();
  const fileNameBytes = encoder.encode(fileName);
  
  // Header: version(1) + nonceLength(4) + chunkCount(4) + fileSize(8) + fileNameLength(2) + fileName + chunkSizesCount(4) + chunkSizes[]
  const chunkSizesCount = chunkSizes ? chunkSizes.length : 0;
  const chunkSizesBytes = chunkSizesCount * 8; // 8 bytes per chunk size (uint64)
  const header = new ArrayBuffer(1 + 4 + 4 + 8 + 2 + fileNameBytes.length + 4 + chunkSizesBytes);
  const view = new DataView(header);
  
  view.setUint8(0, version);
  view.setUint32(1, nonce.length, false);
  view.setUint32(5, chunkCount, false);
  view.setBigUint64(9, BigInt(fileSize), false);
  view.setUint16(17, fileNameBytes.length, false);
  
  const fileNameView = new Uint8Array(header, 19);
  fileNameView.set(fileNameBytes);
  
  const chunkSizesOffset = 19 + fileNameBytes.length;
  const chunkSizesCountView = new DataView(header, chunkSizesOffset);
  chunkSizesCountView.setUint32(0, chunkSizesCount, false);
  
  if (chunkSizes && chunkSizes.length > 0) {
    const sizesView = new DataView(header, chunkSizesOffset + 4);
    for (let i = 0; i < chunkSizes.length; i++) {
      sizesView.setBigUint64(i * 8, BigInt(chunkSizes[i]), false);
    }
  }
  
  return header;
}

interface ParsedHeader {
  version: number;
  nonceLength: number;
  chunkCount: number;
  fileSize: number;
  fileName: string;
  nonce: Uint8Array;
  headerSize: number;
  chunkSizes: number[];
}

function parseEncryptionHeader(headerBuffer: ArrayBuffer): ParsedHeader {
  if (headerBuffer.byteLength < 19) {
    throw new E2EEError('Invalid encryption header: too small', 'INVALID_HEADER');
  }
  
  const view = new DataView(headerBuffer);
  const version = view.getUint8(0);
  
  if (version !== E2EE_VERSION) {
    throw new E2EEError(`Unsupported encryption version: ${version}`, 'UNSUPPORTED_VERSION');
  }
  
  const nonceLength = view.getUint32(1, false);
  const chunkCount = view.getUint32(5, false);
  const fileSize = Number(view.getBigUint64(9, false));
  const fileNameLength = view.getUint16(17, false);
  
  if (headerBuffer.byteLength < 19 + fileNameLength) {
    throw new E2EEError('Invalid encryption header: truncated', 'TRUNCATED_HEADER');
  }
  
  const fileNameBytes = new Uint8Array(headerBuffer, 19, fileNameLength);
  const fileName = new TextDecoder().decode(fileNameBytes);
  
  const nonceStart = 19 + fileNameLength;
  const nonce = new Uint8Array(headerBuffer, nonceStart, nonceLength);
  
  const chunkSizesOffset = nonceStart + nonceLength;
  let chunkSizes: number[] = [];
  
  if (headerBuffer.byteLength >= chunkSizesOffset + 4) {
    const chunkSizesCountView = new DataView(headerBuffer, chunkSizesOffset);
    const chunkSizesCount = chunkSizesCountView.getUint32(0, false);
    
    if (headerBuffer.byteLength >= chunkSizesOffset + 4 + chunkSizesCount * 8) {
      const sizesView = new DataView(headerBuffer, chunkSizesOffset + 4);
      for (let i = 0; i < chunkSizesCount; i++) {
        chunkSizes.push(Number(sizesView.getBigUint64(i * 8, false)));
      }
    }
  }
  
  const headerSize = chunkSizesOffset + 4 + chunkSizes.length * 8;
  
  return { version, nonceLength, chunkCount, fileSize, fileName, nonce, headerSize, chunkSizes };
}

async function encryptChunk(
  key: CryptoKey, 
  data: ArrayBuffer, 
  nonce: Uint8Array, 
  chunkIndex: number
): Promise<Uint8Array> {
  const chunkNonce = new Uint8Array(nonce);
  for (let i = NONCE_SIZE_BYTES - 1; i >= 0; i--) {
    const carry = (chunkIndex >> ((NONCE_SIZE_BYTES - 1 - i) * 8)) & 0xFF;
    chunkNonce[i] = (chunkNonce[i] + carry) & 0xFF;
  }
  
  const encrypted = await getCrypto().encrypt(
    { name: 'AES-GCM', iv: chunkNonce as BufferSource, tagLength: TAG_SIZE_BYTES * 8 },
    key,
    data
  );
  
  return new Uint8Array(encrypted);
}

async function decryptChunk(
  key: CryptoKey, 
  encryptedData: ArrayBuffer, 
  nonce: Uint8Array, 
  chunkIndex: number
): Promise<Uint8Array> {
  const chunkNonce = new Uint8Array(nonce);
  for (let i = NONCE_SIZE_BYTES - 1; i >= 0; i--) {
    const carry = (chunkIndex >> ((NONCE_SIZE_BYTES - 1 - i) * 8)) & 0xFF;
    chunkNonce[i] = (chunkNonce[i] + carry) & 0xFF;
  }
  
  try {
    const decrypted = await getCrypto().decrypt(
      { name: 'AES-GCM', iv: chunkNonce as BufferSource, tagLength: TAG_SIZE_BYTES * 8 },
      key,
      encryptedData
    );
    return new Uint8Array(decrypted);
  } catch (error) {
    throw new E2EEError('Decryption failed - authentication tag verification failed', 'DECRYPT_AUTH_FAILED');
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
  
  // Create initial header without chunk sizes (will be recreated after collecting sizes)
  let header = createEncryptionHeader(E2EE_VERSION, nonce, chunkCount, fileSize, fileName, chunkSizes);
  
  const chunks: string[] = [];
  let totalProcessed = 0;
  
  for (let chunkIndex = 0; chunkIndex < chunkCount; chunkIndex++) {
    const start = chunkIndex * CHUNK_SIZE;
    const end = Math.min(start + CHUNK_SIZE, fileSize);
    const chunk = await file.slice(start, end).arrayBuffer();
    chunkSizes.push(chunk.byteLength);
    
    const encryptedChunk = await encryptChunk(key, chunk, nonce, chunkIndex);
    chunks.push(arrayBufferToBase64Url(encryptedChunk.buffer as ArrayBuffer));
    
    totalProcessed += chunk.byteLength;
    if (onProgress) {
      onProgress(totalProcessed / fileSize);
    }
  }
  
  // Recreate header with chunk sizes
  header = createEncryptionHeader(E2EE_VERSION, nonce, chunkCount, fileSize, fileName, chunkSizes);
  
  const keyRaw = await exportKey(key);
  
  return {
    key: keyRaw,
    header: arrayBufferToBase64Url(header),
    chunks,
    fileName,
    fileSize,
    mimeType: file.type,
    chunkCount,
  };
}

export async function decryptFile(
  encryptedData: E2EEFileData, 
  keyRaw: string, 
  onProgress?: (progress: number) => void
): Promise<DecryptedFileResult> {
  const key = await importKey(keyRaw);
  
  const headerBuffer = base64UrlToArrayBuffer(encryptedData.header);
  const { nonce, chunkCount, fileSize, fileName, chunkSizes } = parseEncryptionHeader(headerBuffer);
  
  const chunks: ArrayBuffer[] = [];
  let totalProcessed = 0;
  
  for (let chunkIndex = 0; chunkIndex < chunkCount; chunkIndex++) {
    const chunkData = base64UrlToArrayBuffer(encryptedData.chunks[chunkIndex]);
    const decryptedChunk = await decryptChunk(key, chunkData, nonce, chunkIndex);
    
    // Verify chunk size matches expected (if chunk sizes provided)
    if (chunkSizes.length > 0 && chunkIndex < chunkSizes.length) {
      const expectedSize = chunkSizes[chunkIndex];
      if (decryptedChunk.byteLength !== expectedSize) {
        throw new E2EEError(
          `Chunk ${chunkIndex} size mismatch: expected ${expectedSize}, got ${decryptedChunk.byteLength}`,
          'CHUNK_SIZE_MISMATCH'
        );
      }
    }
    
    chunks.push(decryptedChunk.buffer as ArrayBuffer);
    
    totalProcessed += decryptedChunk.byteLength;
    if (onProgress) {
      onProgress(totalProcessed / fileSize);
    }
  }
  
  const totalSize = chunks.reduce((sum, c) => sum + c.byteLength, 0);
  if (totalSize !== fileSize) {
    throw new E2EEError('Decrypted file size mismatch', 'SIZE_MISMATCH');
  }
  
  const blob = new Blob(chunks, { type: encryptedData.mimeType });
  
  return {
    blob,
    fileName,
    fileSize: totalSize,
    mimeType: encryptedData.mimeType,
  };
}

export interface E2EETextData {
  key: string;
  nonce: string;
  ciphertext: string;
  authTag: string;
  originalLength: number;
}

export async function encryptText(text: string): Promise<E2EETextData> {
  const key = await generateFileKey();
  const nonce = generateRandomBytes(NONCE_SIZE_BYTES);
  const encoder = new TextEncoder();
  const data = encoder.encode(text);
  
  const encrypted = await getCrypto().encrypt(
    { name: 'AES-GCM', iv: nonce as BufferSource, tagLength: TAG_SIZE_BYTES * 8 },
    key,
    data
  );
  
  const keyRaw = await exportKey(key);
  
  const encryptedBytes = new Uint8Array(encrypted);
  const ciphertext = encryptedBytes.slice(0, -TAG_SIZE_BYTES);
  const authTag = encryptedBytes.slice(-TAG_SIZE_BYTES);
  
  return {
    key: keyRaw,
    nonce: arrayBufferToBase64Url(nonce.buffer as ArrayBuffer),
    ciphertext: arrayBufferToBase64Url(ciphertext.buffer as ArrayBuffer),
    authTag: arrayBufferToBase64Url(authTag.buffer as ArrayBuffer),
    originalLength: text.length,
  };
}

export async function decryptText(encryptedData: E2EETextData, keyRaw: string): Promise<string> {
  const key = await importKey(keyRaw);
  
  const nonce = base64UrlToArrayBuffer(encryptedData.nonce);
  const ciphertext = base64UrlToArrayBuffer(encryptedData.ciphertext);
  const authTag = base64UrlToArrayBuffer(encryptedData.authTag);
  
  const combined = new Uint8Array(ciphertext.byteLength + authTag.byteLength);
  combined.set(new Uint8Array(ciphertext), 0);
  combined.set(new Uint8Array(authTag), ciphertext.byteLength);
  
  try {
    const decrypted = await getCrypto().decrypt(
      { name: 'AES-GCM', iv: new Uint8Array(nonce) as BufferSource, tagLength: TAG_SIZE_BYTES * 8 },
      key,
      combined
    );
    
    const decoder = new TextDecoder();
    return decoder.decode(decrypted);
  } catch (error) {
    throw new E2EEError('Text decryption failed - authentication tag verification failed', 'DECRYPT_AUTH_FAILED');
  }
}

export function generateSharingSecret(): string {
  const bytes = generateRandomBytes(32);
  return arrayBufferToBase64Url(bytes.buffer as ArrayBuffer);
}

export function buildE2EEReceiveUrl(code: string, secret: string): string {
  const baseUrl = 'https://www.getzipdrop.com';
  return `${baseUrl}/receive/${code}#${secret}`;
}

export function parseE2EEReceiveUrl(url: string): { code: string | null; secret: string | null } {
  try {
    const hashIndex = url.indexOf('#');
    if (hashIndex === -1) {
      return { code: null, secret: null };
    }
    
    const pathPart = url.substring(0, hashIndex);
    const codeMatch = pathPart.match(/\/receive\/([A-Za-z0-9]{4})/);
    const code = codeMatch ? codeMatch[1] : null;
    const secret = url.substring(hashIndex + 1);
    
    return { code, secret };
  } catch {
    return { code: null, secret: null };
  }
}

export function extractE2EESecretFromHash(): string | null {
  if (typeof window === 'undefined') return null;
  const hash = window.location.hash;
  if (!hash || hash.length < 2) return null;
  return hash.substring(1);
}

export function clearE2EESecretFromUrl(): void {
  if (typeof window !== 'undefined' && window.history && window.location.hash) {
    window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
  }
}

export function isE2EEAvailable(): boolean {
  return typeof window !== 'undefined' && 
         window.crypto && 
         window.crypto.subtle && 
         typeof window.crypto.subtle.encrypt === 'function' &&
         typeof window.crypto.subtle.decrypt === 'function' &&
         typeof window.crypto.subtle.generateKey === 'function' &&
         typeof window.crypto.subtle.importKey === 'function' &&
         typeof window.crypto.subtle.exportKey === 'function';
}