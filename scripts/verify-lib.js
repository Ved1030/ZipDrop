const crypto = require("crypto");

const E2EE_VERSION = 2;
const TAG_SIZE = 16;
const NONCE_SIZE = 12;

function requireApiBase(argv = process.argv.slice(2)) {
  const flagIndex = argv.indexOf("--api");
  const apiBase = (flagIndex >= 0 ? argv[flagIndex + 1] : null) || process.env.API_BASE || process.env.STAGING_API_URL;
  if (!apiBase) {
    throw new Error("Set API_BASE or pass --api <staging-url>. Production URLs are not accepted as defaults.");
  }
  if (/(^|\/\/)api\.getzipdrop\.com($|\/)|(^|\/\/)www\.getzipdrop\.com($|\/)/i.test(apiBase)) {
    throw new Error("Refusing to run against production. Provide a staging/local API URL.");
  }
  return apiBase.replace(/\/$/, "");
}

function getArg(name, fallback) {
  const argv = process.argv.slice(2);
  const index = argv.indexOf(`--${name}`);
  if (index >= 0 && argv[index + 1] && !argv[index + 1].startsWith("--")) return argv[index + 1];
  return fallback;
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function base64UrlEncode(input) {
  return Buffer.from(input).toString("base64url");
}

function base64UrlDecode(value) {
  return Buffer.from(value, "base64url");
}

function buildHeader({ fileName, fileSize, chunkSize, nonce }) {
  const name = Buffer.from(fileName, "utf8");
  const chunkCount = Math.ceil(fileSize / chunkSize);
  const chunkSizes = [];
  for (let i = 0; i < chunkCount; i++) {
    chunkSizes.push(Math.min(chunkSize, fileSize - i * chunkSize));
  }

  const header = Buffer.alloc(19 + name.length + nonce.length + 4 + chunkSizes.length * 8);
  header[0] = E2EE_VERSION;
  header.writeUInt32BE(nonce.length, 1);
  header.writeUInt32BE(chunkCount, 5);
  header.writeBigUInt64BE(BigInt(fileSize), 9);
  header.writeUInt16BE(name.length, 17);
  name.copy(header, 19);
  nonce.copy(header, 19 + name.length);

  const sizesOffset = 19 + name.length + nonce.length;
  header.writeUInt32BE(chunkSizes.length, sizesOffset);
  chunkSizes.forEach((size, index) => {
    header.writeBigUInt64BE(BigInt(size), sizesOffset + 4 + index * 8);
  });

  return { header, chunkCount, chunkSizes };
}

function parseHeader(buffer) {
  if (buffer.length < 19 || buffer[0] !== E2EE_VERSION) throw new Error("Invalid E2EE header");
  const nonceLength = buffer.readUInt32BE(1);
  const chunkCount = buffer.readUInt32BE(5);
  const fileSize = Number(buffer.readBigUInt64BE(9));
  const nameLength = buffer.readUInt16BE(17);
  const fileNameEnd = 19 + nameLength;
  const sizesOffset = fileNameEnd + nonceLength;
  const sizesCount = buffer.readUInt32BE(sizesOffset);
  const headerSize = sizesOffset + 4 + sizesCount * 8;
  if (sizesCount !== chunkCount || headerSize > buffer.length) throw new Error("Malformed E2EE header");

  const chunkSizes = [];
  for (let i = 0; i < sizesCount; i++) {
    chunkSizes.push(Number(buffer.readBigUInt64BE(sizesOffset + 4 + i * 8)));
  }

  return {
    version: buffer[0],
    nonce: buffer.subarray(fileNameEnd, fileNameEnd + nonceLength),
    chunkCount,
    fileSize,
    fileName: buffer.subarray(19, fileNameEnd).toString("utf8"),
    headerSize,
    chunkSizes,
  };
}

function deriveChunkNonce(nonce, chunkIndex) {
  const derived = Buffer.from(nonce);
  let index = chunkIndex;
  for (let i = derived.length - 1; i >= 0 && index > 0; i--) {
    const carry = index & 0xff;
    derived[i] = (derived[i] + carry) & 0xff;
    index = Math.floor(index / 256);
  }
  return derived;
}

function chunkAad({ version, index, count, fileSize, fileName, plainLength, cipherLength }) {
  if (version === 1) return Buffer.alloc(0);
  return Buffer.from(`zipdrop:e2ee:v${version}:chunk:${index}:${count}:${fileSize}:${plainLength}:${cipherLength}:${fileName}`, "utf8");
}

function textAad(version, nonceB64, originalLength) {
  return Buffer.from(`zipdrop:e2ee:v${version}:text:${nonceB64}:${originalLength}`, "utf8");
}

async function importRawKey(rawKey) {
  return crypto.webcrypto.subtle.importKey("raw", rawKey, { name: "AES-GCM" }, true, ["encrypt", "decrypt"]);
}

async function encryptChunk(key, plaintext, nonce, meta) {
  const encrypted = Buffer.from(await crypto.webcrypto.subtle.encrypt({
    name: "AES-GCM",
    iv: deriveChunkNonce(nonce, meta.index),
    tagLength: TAG_SIZE * 8,
    additionalData: chunkAad(meta),
  }, key, plaintext));
  assert(encrypted.length === meta.plainLength + TAG_SIZE, "Unexpected ciphertext length");
  return encrypted;
}

async function decryptChunk(key, ciphertext, nonce, meta) {
  return Buffer.from(await crypto.webcrypto.subtle.decrypt({
    name: "AES-GCM",
    iv: deriveChunkNonce(nonce, meta.index),
    tagLength: TAG_SIZE * 8,
    additionalData: chunkAad(meta),
  }, key, ciphertext));
}

async function createUploadSession(apiBase, payload) {
  const response = await fetch(`${apiBase}/api/upload-session`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(`Session failed: ${response.status} ${body.error || ""}`);
    error.status = response.status;
    error.body = body;
    throw error;
  }
  return body;
}

async function uploadChunk(apiBase, sessionId, index, chunk, token) {
  const response = await fetch(`${apiBase}/api/upload-chunk/${sessionId}/${index}`, {
    method: "POST",
    headers: { "Content-Type": "application/octet-stream", "X-Upload-Token": token },
    body: chunk,
  });
  if (!response.ok) throw new Error(`Chunk ${index} failed: ${response.status} ${await response.text()}`);
}

async function finalizeUpload(apiBase, sessionId, chunkCount, token) {
  const response = await fetch(`${apiBase}/api/upload-finalize/${sessionId}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Upload-Token": token },
    body: JSON.stringify({ chunkCount }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`Finalize failed: ${response.status} ${body.error || ""}`);
  return body;
}

async function abortUpload(apiBase, sessionId, token) {
  await fetch(`${apiBase}/api/upload-session/${sessionId}`, {
    method: "DELETE",
    headers: { "X-Upload-Token": token },
  }).catch(() => undefined);
}

function report(name, passed, detail = "") {
  const status = passed ? "PASS" : "FAIL";
  console.log(`[${status}] ${name}${detail ? ` — ${detail}` : ""}`);
  if (!passed) process.exitCode = 1;
}

module.exports = {
  E2EE_VERSION,
  TAG_SIZE,
  NONCE_SIZE,
  requireApiBase,
  getArg,
  assert,
  base64UrlEncode,
  base64UrlDecode,
  buildHeader,
  parseHeader,
  deriveChunkNonce,
  chunkAad,
  textAad,
  importRawKey,
  encryptChunk,
  decryptChunk,
  createUploadSession,
  uploadChunk,
  finalizeUpload,
  abortUpload,
  report,
};
