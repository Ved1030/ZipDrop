const crypto = require("crypto");
const fs = require("fs");
const http = require("http");
const os = require("os");
const path = require("path");
const zlib = require("zlib");
const { execFile } = require("child_process");
const { promisify } = require("util");

const execFileAsync = promisify(execFile);

const E2EE_VERSION = 2;
const TAG_SIZE = 16;
const NONCE_SIZE = 12;
const PRODUCTION_HOSTS = new Set([
  "api.getzipdrop.com",
  "www.getzipdrop.com",
  "getzipdrop.com",
]);

function splitFlag(token) {
  const index = token.indexOf("=");
  if (index === -1) return [token, undefined];
  return [token.slice(0, index), token.slice(index + 1)];
}

function toInt(value, fallback, minimum = 1) {
  if (value === undefined || value === null || value === "") return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < minimum) {
    throw new Error(`Expected an integer >= ${minimum}, got ${value}`);
  }
  return parsed;
}

function insideTempDir(candidate) {
  const resolved = path.resolve(candidate);
  const tempRoot = path.resolve(os.tmpdir());
  return resolved === tempRoot || resolved.startsWith(tempRoot + path.sep);
}

function parseArgs(argv = process.argv.slice(2), env = process.env) {
  const config = {
    tests: [],
    skip: new Set(),
    allowProduction: env.ALLOW_PRODUCTION === "1" || env.ALLOW_PRODUCTION === "true",
    launch: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const [flag, inlineValue] = splitFlag(argv[i]);
    const value = () => {
      if (inlineValue !== undefined) return inlineValue;
      const next = argv[++i];
      if (next === undefined || next.startsWith("--")) {
        throw new Error(`${flag} requires a value`);
      }
      return next;
    };

    switch (flag) {
      case "-h":
      case "--help":
        config.help = true;
        break;
      case "--allow-production":
        config.allowProduction = true;
        break;
      case "--launch":
        config.launch = true;
        break;
      case "--api-url":
      case "--api":
        config.apiUrl = value();
        break;
      case "--quota-api-url":
        config.quotaApiUrl = value();
        break;
      case "--disk-api-url":
        config.diskApiUrl = value();
        break;
      case "--expiry-api-url":
        config.expiryApiUrl = value();
        break;
      case "--out-dir":
        config.outDir = value();
        break;
      case "--test":
      case "--only":
        config.tests.push(value());
        break;
      case "--skip":
        config.skip.add(value());
        break;
      case "--backend-dir":
        config.backendDir = value();
        break;
      case "--node-image":
        config.nodeImage = value();
        break;
      case "--mongo-image":
        config.mongoImage = value();
        break;
      case "--port":
        config.port = toInt(value(), 18080);
        break;
      case "--storage-dir":
        config.storageDir = value();
        break;
      case "--restart-container":
        config.restartContainer = value();
        break;
      case "--master-key":
        config.masterKey = value();
        break;
      case "--max-uploads":
        config.maxUploads = toInt(value(), 3);
        break;
      case "--max-downloads":
        config.maxDownloads = toInt(value(), 5);
        break;
      case "--processing-limit":
        config.processingLimit = toInt(value(), 2);
        break;
      case "--share-expiry-ms":
        config.shareExpiryMs = toInt(value(), 3600000);
        break;
      case "--cleanup-interval-ms":
        config.cleanupIntervalMs = toInt(value(), 1000);
        break;
      case "--quota-bytes":
        config.quotaBytes = toInt(value(), 8 * 1000 * 1000 * 1000);
        break;
      case "--min-free-disk-bytes":
        config.minFreeDiskBytes = toInt(value(), 0, 0);
        break;
      case "--quota-probe-bytes":
        config.quotaProbeBytes = toInt(value(), 100 * 1000 * 1000);
        break;
      case "--min-disk-probe-bytes":
        config.minDiskProbeBytes = toInt(value(), 1024 * 1024);
        break;
      case "--rate-burst":
        config.rateBurst = toInt(value(), 45);
        break;
      case "--expiry-wait-ms":
        config.expiryWaitMs = toInt(value(), 20000);
        break;
      case "--chunk-size":
        config.chunkSize = toInt(value(), 2 * 1024 * 1024);
        break;
      case "--timeout-ms":
        config.timeoutMs = toInt(value(), 900000);
        break;
      default:
        throw new Error(`Unknown option: ${flag}`);
    }
  }

  config.apiUrl = config.apiUrl || env.API_URL || env.API_BASE || env.STAGING_API_URL;
  config.quotaApiUrl = config.quotaApiUrl || env.QUOTA_API_URL || config.apiUrl;
  config.diskApiUrl = config.diskApiUrl || env.DISK_API_URL || config.apiUrl;
  config.outDir = config.outDir || env.OUTPUT_DIR;
  config.backendDir = config.backendDir || env.BACKEND_DIR;
  config.nodeImage = config.nodeImage || env.NODE_IMAGE || "node:20-bookworm-slim";
  config.mongoImage = config.mongoImage || env.MONGO_IMAGE || "mongo:7";
  config.port = config.port || toInt(env.API_PORT, 18080);
  config.storageDir = config.storageDir || env.STORAGE_DIR;
  config.restartContainer = config.restartContainer || env.RESTART_CONTAINER;
  config.masterKey = config.masterKey || env.ENCRYPTION_MASTER_KEY;
  config.maxUploads = config.maxUploads || toInt(env.MAX_CONCURRENT_UPLOADS, 3);
  config.maxDownloads = config.maxDownloads || toInt(env.MAX_CONCURRENT_DOWNLOADS, 5);
  config.processingLimit = config.processingLimit || toInt(env.MAX_CONCURRENT_PROCESSING_JOBS, 2);
  config.shareExpiryMs = config.shareExpiryMs || toInt(env.SHARE_EXPIRY_MS, 3600000);
  config.expiryApiUrl = config.expiryApiUrl || env.EXPIRY_API_URL || config.apiUrl;
  config.cleanupIntervalMs = config.cleanupIntervalMs || toInt(env.CLEANUP_INTERVAL, 1000);
  config.quotaBytes = config.quotaBytes || toInt(env.STORAGE_QUOTA, 8 * 1000 * 1000 * 1000);
  config.minFreeDiskBytes = config.minFreeDiskBytes === undefined
    ? toInt(env.MIN_FREE_DISK_BYTES, 0, 0)
    : config.minFreeDiskBytes;
  config.quotaProbeBytes = config.quotaProbeBytes || 100 * 1000 * 1000;
  config.minDiskProbeBytes = config.minDiskProbeBytes || 1024 * 1024;
  config.rateBurst = config.rateBurst || 45;
  config.expiryWaitMs = config.expiryWaitMs || 20000;
  config.chunkSize = config.chunkSize || 2 * 1024 * 1024;
  config.timeoutMs = config.timeoutMs || 900000;

  if (config.outDir && !insideTempDir(config.outDir)) {
    throw new Error("--out-dir must be inside the operating system temporary directory");
  }
  if (config.chunkSize < 1024 * 1024 || config.chunkSize > 4 * 1024 * 1024) {
    throw new Error("--chunk-size must be between 1048576 and 4194304");
  }
  if (config.masterKey) {
    const decoded = Buffer.from(config.masterKey, "base64");
    if (decoded.length !== 32) {
      throw new Error("--master-key must be a base64-encoded synthetic 32-byte key");
    }
  }
  return config;
}

function assertSafeApiUrl(raw, allowProduction, label = "API URL") {
  if (!raw) throw new Error(`${label} is required; pass --api-url or set API_URL`);
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error(`${label} is not a valid URL: ${raw}`);
  }
  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new Error(`${label} must use http or https`);
  }
  const host = parsed.hostname.toLowerCase().replace(/\.$/, "");
  if (PRODUCTION_HOSTS.has(host) && !allowProduction) {
    throw new Error(
      `Refusing to run against production host ${host}. Use an isolated/local/staging URL, or pass --allow-production explicitly.`
    );
  }
  return raw.replace(/\/$/, "");
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function report(name, passed, detail = "") {
  const status = passed ? "PASS" : "FAIL";
  console.log(`[${status}] ${name}${detail ? ` - ${detail}` : ""}`);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function randomHex(bytes = 16) {
  return crypto.randomBytes(bytes).toString("hex");
}

function joinUrl(base, route) {
  return `${base.replace(/\/$/, "")}/${route.replace(/^\//, "")}`;
}

async function request(apiBase, route, options = {}) {
  const {
    method = "GET",
    headers = {},
    body,
    timeoutMs = 120000,
    maxBodyBytes = 32 * 1024 * 1024,
  } = options;
  const response = await fetch(joinUrl(apiBase, route), {
    method,
    headers,
    body,
    signal: AbortSignal.timeout(timeoutMs),
  });
  const buffer = Buffer.from(await response.arrayBuffer());
  assert(buffer.length <= maxBodyBytes, `Response body too large (${buffer.length} bytes)`);
  return {
    ok: response.ok,
    status: response.status,
    headers: response.headers,
    buffer,
    text: buffer.toString("utf8"),
    json() {
      try {
        return JSON.parse(this.text);
      } catch {
        return {};
      }
    },
  };
}

function base64UrlEncode(value) {
  return Buffer.from(value).toString("base64url");
}

function base64UrlDecode(value) {
  return Buffer.from(value, "base64url");
}

function buildClientHeader({ fileName, fileSize, chunkSize, nonce }) {
  const name = Buffer.from(fileName, "utf8");
  const chunkCount = Math.ceil(fileSize / chunkSize);
  const chunkSizes = [];
  for (let i = 0; i < chunkCount; i++) {
    chunkSizes.push(Math.min(chunkSize, fileSize - i * chunkSize));
  }
  const header = Buffer.alloc(19 + name.length + NONCE_SIZE + 4 + chunkSizes.length * 8);
  header[0] = E2EE_VERSION;
  header.writeUInt32BE(NONCE_SIZE, 1);
  header.writeUInt32BE(chunkCount, 5);
  header.writeBigUInt64BE(BigInt(fileSize), 9);
  header.writeUInt16BE(name.length, 17);
  name.copy(header, 19);
  nonce.copy(header, 19 + name.length);
  const sizesOffset = 19 + name.length + NONCE_SIZE;
  header.writeUInt32BE(chunkSizes.length, sizesOffset);
  chunkSizes.forEach((size, index) => {
    header.writeBigUInt64BE(BigInt(size), sizesOffset + 4 + index * 8);
  });
  return { header, chunkCount, chunkSizes };
}

function parseClientHeader(buffer) {
  assert(buffer.length >= 19 && buffer[0] === E2EE_VERSION, "Invalid E2EE header");
  const nonceLength = buffer.readUInt32BE(1);
  const chunkCount = buffer.readUInt32BE(5);
  const fileSize = Number(buffer.readBigUInt64BE(9));
  const nameLength = buffer.readUInt16BE(17);
  const nameEnd = 19 + nameLength;
  const sizesOffset = nameEnd + nonceLength;
  const sizesCount = buffer.readUInt32BE(sizesOffset);
  const headerSize = sizesOffset + 4 + sizesCount * 8;
  assert(sizesCount === chunkCount && headerSize <= buffer.length, "Malformed E2EE header");
  const chunkSizes = [];
  for (let i = 0; i < sizesCount; i++) {
    chunkSizes.push(Number(buffer.readBigUInt64BE(sizesOffset + 4 + i * 8)));
  }
  return {
    version: buffer[0],
    nonce: buffer.subarray(nameEnd, nameEnd + nonceLength),
    chunkCount,
    fileSize,
    fileName: buffer.subarray(19, nameEnd).toString("utf8"),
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
  return Buffer.from(
    `zipdrop:e2ee:v${version}:chunk:${index}:${count}:${fileSize}:${plainLength}:${cipherLength}:${fileName}`,
    "utf8"
  );
}

async function importRawKey(rawKey) {
  return crypto.webcrypto.subtle.importKey("raw", rawKey, { name: "AES-GCM" }, true, [
    "encrypt",
    "decrypt",
  ]);
}

async function encryptChunk(key, plaintext, nonce, meta) {
  const encrypted = Buffer.from(
    await crypto.webcrypto.subtle.encrypt(
      {
        name: "AES-GCM",
        iv: deriveChunkNonce(nonce, meta.index),
        tagLength: TAG_SIZE * 8,
        additionalData: chunkAad(meta),
      },
      key,
      plaintext
    )
  );
  assert(encrypted.length === meta.plainLength + TAG_SIZE, "Unexpected ciphertext length");
  return encrypted;
}

async function decryptChunk(key, ciphertext, nonce, meta) {
  return Buffer.from(
    await crypto.webcrypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: deriveChunkNonce(nonce, meta.index),
        tagLength: TAG_SIZE * 8,
        additionalData: chunkAad(meta),
      },
      key,
      ciphertext
    )
  );
}

async function createUploadSession(apiBase, payload, timeoutMs = 120000) {
  const response = await request(apiBase, "/upload-session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    timeoutMs,
  });
  if (!response.ok) {
    const error = new Error(`upload-session failed: ${response.status} ${response.text}`);
    error.status = response.status;
    error.body = response.json();
    throw error;
  }
  return response.json();
}

async function uploadChunk(apiBase, sessionId, index, chunk, token, timeoutMs = 120000) {
  const response = await request(apiBase, `/upload-chunk/${sessionId}/${index}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/octet-stream",
      "X-Upload-Token": token,
    },
    body: chunk,
    timeoutMs,
    maxBodyBytes: 64 * 1024,
  });
  assert(response.ok, `chunk ${index} failed: ${response.status} ${response.text}`);
  return response.json();
}

async function finalizeSession(apiBase, sessionId, chunkCount, token, timeoutMs = 120000) {
  const response = await request(apiBase, `/upload-finalize/${sessionId}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Upload-Token": token },
    body: JSON.stringify({ chunkCount }),
    timeoutMs,
  });
  if (!response.ok) {
    const error = new Error(`upload-finalize failed: ${response.status} ${response.text}`);
    error.status = response.status;
    throw error;
  }
  return response.json();
}

async function abortSession(apiBase, sessionId, token) {
  if (!sessionId || !token) return;
  await request(apiBase, `/upload-session/${sessionId}`, {
    method: "DELETE",
    headers: { "X-Upload-Token": token },
    timeoutMs: 15000,
  }).catch(() => undefined);
}

async function uploadPlainFiles(apiBase, files, timeoutMs = 120000) {
  const form = new FormData();
  for (const file of files) {
    form.append("files", new Blob([file.buffer], { type: file.mimeType || "application/octet-stream" }), file.name);
  }
  const response = await request(apiBase, "/upload", {
    method: "POST",
    body: form,
    timeoutMs,
  });
  assert(response.ok, `/upload failed: ${response.status} ${response.text}`);
  return response.json();
}

function openSlowUpload(apiBase, { name = "slow.bin", bytes = 65536 } = {}) {
  const boundary = `----zipdrop${randomHex(8)}`;
  const target = new URL(joinUrl(apiBase, "/upload"));
  const req = http.request(
    target,
    {
      method: "POST",
      headers: {
        "Content-Type": `multipart/form-data; boundary=${boundary}`,
        "Transfer-Encoding": "chunked",
      },
    },
    (res) => {
      res.resume();
    }
  );
  req.on("error", () => undefined);
  req.write(
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="files"; filename="${name}"\r\nContent-Type: application/octet-stream\r\n\r\n`,
      "utf8"
    )
  );
  req.write(Buffer.alloc(bytes, 0x5a));
  return {
    req,
    close() {
      req.destroy();
    },
  };
}

function openPartialChunkUpload(apiBase, sessionId, index, token, chunk, fraction) {
  const target = new URL(joinUrl(apiBase, `/upload-chunk/${sessionId}/${index}`));
  const req = http.request(
    target,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Length": String(chunk.length),
        "X-Upload-Token": token,
      },
    },
    (res) => {
      res.resume();
    }
  );
  req.on("error", () => undefined);
  req.write(chunk.subarray(0, Math.floor(chunk.length * fraction)));
  return req;
}

function fillPattern(buffer, seed) {
  for (let i = 0; i < buffer.length; i++) {
    buffer[i] = (i + seed * 31) & 0xff;
  }
  return buffer;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let value = n;
    for (let k = 0; k < 8; k++) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[n] = value >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let value = 0xffffffff;
  for (const byte of buffer) {
    value = CRC_TABLE[(value ^ byte) & 0xff] ^ (value >>> 8);
  }
  return (value ^ 0xffffffff) >>> 0;
}

function readZip(buffer) {
  let eocd = -1;
  const minimum = Math.max(0, buffer.length - 65557);
  for (let i = buffer.length - 22; i >= minimum; i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  assert(eocd >= 0, "ZIP end-of-central-directory not found");
  const entries = buffer.readUInt16LE(eocd + 10);
  let offset = buffer.readUInt32LE(eocd + 16);
  const files = new Map();
  for (let i = 0; i < entries; i++) {
    assert(buffer.readUInt32LE(offset) === 0x02014b50, "ZIP central directory entry not found");
    const method = buffer.readUInt16LE(offset + 10);
    const expectedCrc = buffer.readUInt32LE(offset + 16);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const uncompressedSize = buffer.readUInt32LE(offset + 24);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const localOffset = buffer.readUInt32LE(offset + 42);
    const name = buffer.subarray(offset + 46, offset + 46 + nameLength).toString("utf8");
    assert(buffer.readUInt32LE(localOffset) === 0x04034b50, "ZIP local header not found");
    const localNameLength = buffer.readUInt16LE(localOffset + 26);
    const localExtraLength = buffer.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    const compressed = buffer.subarray(dataStart, dataStart + compressedSize);
    const plain = method === 0 ? Buffer.from(compressed) : zlib.inflateRawSync(compressed);
    assert(plain.length === uncompressedSize, `ZIP size mismatch for ${name}`);
    assert(crc32(plain) === expectedCrc, `ZIP CRC mismatch for ${name}`);
    files.set(name, plain);
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return files;
}

async function docker(args, options = {}) {
  const { allowFailure = false, timeoutMs = 120000 } = options;
  try {
    const { stdout, stderr } = await execFileAsync("docker", args, {
      maxBuffer: 16 * 1024 * 1024,
      timeout: timeoutMs,
    });
    return { code: 0, stdout: String(stdout || ""), stderr: String(stderr || "") };
  } catch (error) {
    if (allowFailure) {
      return {
        code: error.code || 1,
        stdout: String(error.stdout || ""),
        stderr: String(error.stderr || error.message || ""),
      };
    }
    throw new Error(`docker ${args.join(" ")} failed: ${error.stderr || error.message}`);
  }
}

class TempWorkspace {
  constructor(dir) {
    this.dir = dir;
  }

  static async create(preferred) {
    const base = preferred || os.tmpdir();
    if (preferred) {
      await fs.promises.mkdir(base, { recursive: true, mode: 0o700 });
    }
    const dir = await fs.promises.mkdtemp(path.join(base, "zipdrop-vps-it-"), { mode: 0o700 });
    return new TempWorkspace(dir);
  }

  async subdir(name) {
    const target = path.join(this.dir, name);
    await fs.promises.mkdir(target, { recursive: true, mode: 0o700 });
    return target;
  }

  async cleanup() {
    await fs.promises.rm(this.dir, { recursive: true, force: true });
  }
}

async function listFilesRecursive(root) {
  const result = [];
  async function walk(current) {
    let entries;
    try {
      entries = await fs.promises.readdir(current, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) await walk(full);
      else if (entry.isFile()) result.push(full);
    }
  }
  await walk(root);
  return result.sort();
}

function fileNames(files) {
  return new Set(files.map((file) => path.basename(file)));
}

function difference(a, b) {
  return [...a].filter((item) => !b.has(item));
}

async function mutateByte(file, offset, value) {
  const original = await fs.promises.readFile(file);
  const changed = Buffer.from(original);
  changed[offset] = value === undefined ? changed[offset] ^ 0x01 : value;
  await fs.promises.writeFile(file, changed);
  return original;
}

async function restoreBytes(file, original) {
  await fs.promises.writeFile(file, original);
}

function parseServerEncryptedFile(buffer) {
  assert(buffer.length >= 15 && buffer[0] === 1, "Unsupported server encryption format");
  const nonceLength = buffer.readUInt32BE(1);
  const ciphertextLength = buffer.readUInt32BE(5);
  const wrappedKeyLength = buffer.readUInt32BE(9);
  const keyIdLength = buffer.readUInt16BE(13);
  const ciphertextStart = 15 + keyIdLength + nonceLength;
  const authTagOffset = ciphertextStart + ciphertextLength;
  assert(
    nonceLength === 12 &&
      wrappedKeyLength >= 48 &&
      ciphertextStart + ciphertextLength + 16 + wrappedKeyLength === buffer.length,
    "Invalid server encryption format"
  );
  return { ciphertextStart, ciphertextLength, authTagOffset, wrappedKeyLength };
}

module.exports = {
  E2EE_VERSION,
  TAG_SIZE,
  NONCE_SIZE,
  PRODUCTION_HOSTS,
  parseArgs,
  assertSafeApiUrl,
  assert,
  report,
  sleep,
  randomHex,
  joinUrl,
  request,
  base64UrlEncode,
  base64UrlDecode,
  buildClientHeader,
  parseClientHeader,
  deriveChunkNonce,
  chunkAad,
  importRawKey,
  encryptChunk,
  decryptChunk,
  createUploadSession,
  uploadChunk,
  finalizeSession,
  abortSession,
  uploadPlainFiles,
  openSlowUpload,
  openPartialChunkUpload,
  fillPattern,
  crc32,
  readZip,
  docker,
  TempWorkspace,
  listFilesRecursive,
  fileNames,
  difference,
  mutateByte,
  restoreBytes,
  parseServerEncryptedFile,
};
