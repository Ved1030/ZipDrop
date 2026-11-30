const crypto = require("crypto");
const fs = require("fs");
const net = require("net");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");
const { MongoClient } = require("mongodb");
const { MongoMemoryServer } = require("mongodb-memory-server");

require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const BACKEND_DIR = path.join(__dirname, "..");
const ROOT_DIR = path.join(BACKEND_DIR, "..");
const STORAGE_ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "zipdrop-mongo-regression-"));
process.env.STORAGE_ROOT = STORAGE_ROOT;
process.env.MIN_FREE_DISK_BYTES = "1000000000";

if (!process.env.ENCRYPTION_MASTER_KEY) {
  console.error("[FAIL] ENCRYPTION_MASTER_KEY is missing from backend/.env");
  process.exit(1);
}

const {
  assert,
  report,
  buildHeader,
  parseHeader,
  importRawKey,
  encryptChunk,
  decryptChunk,
  createUploadSession,
  uploadChunk,
  finalizeUpload,
  TAG_SIZE,
  NONCE_SIZE,
  E2EE_VERSION,
} = require("../../scripts/verify-lib");
const {
  encrypt,
  decrypt,
} = require("../services/encryption");
const {
  fileMetadataNameAad,
  fileMetadataUrlAad,
  FILE_AAD_VERSION,
  FILE_METADATA_FORMAT,
  textAad,
  textAadCandidatesForIds,
  fileContentAadCandidatesForIds,
} = require("../services/aad");
const {
  getStoragePath,
  fileExists,
} = require("../services/localStorage");

let mongoServer;
let mongoClient;
let mongoUri;
let backend;
let backendLogs = "";
let apiBase;
let port;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close(() => resolve(address.port));
    });
  });
}

async function startBackend(shareExpiryMs) {
  console.log("[PROGRESS] Starting backend with SHARE_EXPIRY_MS=" + shareExpiryMs);
  backendLogs = "";
  backend = spawn(process.execPath, ["server.js"], {
    cwd: BACKEND_DIR,
    env: {
      ...process.env,
      PORT: String(port),
      MONGO_URI: mongoUri,
      STORAGE_ROOT,
      SHARE_EXPIRY_MS: String(shareExpiryMs),
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  backend.stdout.on("data", (chunk) => { backendLogs += chunk.toString(); });
  backend.stderr.on("data", (chunk) => { backendLogs += chunk.toString(); });

  for (let attempt = 0; attempt < 240; attempt++) {
    if (backendLogs.includes("MongoDB unavailable — using in-memory store")) {
      throw new Error("Backend used in-memory fallback instead of MongoDB");
    }
    if (backendLogs.includes("MongoDB Connected")) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5000);
        const response = await fetch(`${apiBase}/health`, { signal: controller.signal });
        clearTimeout(timeout);
        if (response.ok) {
          console.log("[PROGRESS] Backend started and healthy");
          return;
        }
      } catch {}
    }
    await sleep(250);
  }

  throw new Error(`Backend did not become ready:\n${backendLogs}`);
}

async function stopBackend() {
  if (!backend || backend.exitCode !== null) return;
  console.log("[PROGRESS] Stopping backend");
  const child = backend;
  child.kill("SIGTERM");
  for (let attempt = 0; attempt < 40; attempt++) {
    if (child.exitCode !== null) break;
    await sleep(100);
  }
  if (child.exitCode === null) child.kill("SIGKILL");
  backend = null;
  console.log("[PROGRESS] Backend stopped");
}

function collection() {
  return mongoClient.db().collection("files");
}

async function getRecord(code) {
  return collection().findOne({ file_id: code });
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 30000) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    clearTimeout(timeout);
    return response;
  } catch (error) {
    clearTimeout(timeout);
    if (error.name === "AbortError") {
      throw new Error(`Request timeout after ${timeoutMs}ms: ${url}`);
    }
    throw error;
  }
}

async function uploadFiles(files) {
  const form = new FormData();
  for (const file of files) {
    form.append("files", new Blob([file.buffer], { type: file.type }), file.name);
  }
  const response = await fetchWithTimeout(`${apiBase}/upload`, { method: "POST", body: form });
  const body = await response.json().catch(() => ({}));
  assert(response.status === 200, `upload failed: ${response.status} ${JSON.stringify(body)}`);
  assert(/^[A-Za-z0-9]{4}$/.test(body.code), `invalid code: ${body.code}`);
  return body;
}

async function resendFile(buffer, name, type) {
  const form = new FormData();
  form.append("file", new Blob([buffer], { type }), name);
  const response = await fetchWithTimeout(`${apiBase}/resend`, { method: "POST", body: form });
  const body = await response.json().catch(() => ({}));
  assert(response.status === 200, `resend failed: ${response.status} ${JSON.stringify(body)}`);
  assert(/^[A-Za-z0-9]{4}$/.test(body.code), `invalid resend code: ${body.code}`);
  return body;
}

async function downloadBuffer(code, index) {
  const response = await fetchWithTimeout(`${apiBase}/download/${code}/${index}`);
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`download failed: ${response.status} ${detail}`);
  }
  const chunks = [];
  for await (const chunk of response.body) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
}

function sha256(buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

async function receiveFiles(code) {
  const response = await fetchWithTimeout(`${apiBase}/receive/${code}`);
  const body = await response.json().catch(() => ({}));
  assert(response.status === 200, `receive failed: ${response.status} ${JSON.stringify(body)}`);
  assert(body.type === "files", `unexpected receive type: ${body.type}`);
  assert(Array.isArray(body.files), "receive files is not an array");
  return body;
}

async function e2eeUploadAndDownload(fileName, plain) {
  const keyRaw = crypto.randomBytes(32);
  const key = await importRawKey(keyRaw);
  const nonce = crypto.randomBytes(NONCE_SIZE);
  const chunkSize = Math.max(1024 * 1024, plain.length);
  const { header, chunkCount, chunkSizes } = buildHeader({ fileName, fileSize: plain.length, chunkSize, nonce });
  const ciphertextSizes = chunkSizes.map((size) => size + TAG_SIZE);

  const session = await createUploadSession(apiBase, {
    fileName,
    fileSize: plain.length,
    mimeType: "application/octet-stream",
    chunkCount,
    chunkSize,
    header: Buffer.from(header).toString("base64url"),
    ciphertextSizes,
  });

  let offset = 0;
  for (let index = 0; index < chunkCount; index++) {
    const slice = plain.subarray(offset, offset + chunkSizes[index]);
    const cipher = await encryptChunk(key, slice, nonce, {
      version: E2EE_VERSION,
      index,
      count: chunkCount,
      fileSize: plain.length,
      fileName,
      plainLength: slice.length,
      cipherLength: slice.length + TAG_SIZE,
    });
    await uploadChunk(apiBase, session.sessionId, index, cipher, session.uploadToken);
    offset += slice.length;
  }

  const finalized = await finalizeUpload(apiBase, session.sessionId, chunkCount, session.uploadToken);
  const receiveResponse = await fetchWithTimeout(`${apiBase}/receive/${finalized.code}`);
  const receiveBody = await receiveResponse.json().catch(() => ({}));
  assert(receiveResponse.status === 200 && receiveBody.e2ee === true, `E2EE receive failed: ${JSON.stringify(receiveBody)}`);

  const download = await fetchWithTimeout(`${apiBase}/download-e2ee/${finalized.code}/0`);
  assert(download.ok, `E2EE download failed: ${download.status}`);
  const body = Buffer.from(await download.arrayBuffer());
  const parsed = parseHeader(body);
  const cipherLength = parsed.chunkSizes[0] + TAG_SIZE;
  const decrypted = await decryptChunk(key, body.subarray(parsed.headerSize, parsed.headerSize + cipherLength), parsed.nonce, {
    version: E2EE_VERSION,
    index: 0,
    count: 1,
    fileSize: parsed.fileSize,
    fileName: parsed.fileName,
    plainLength: parsed.chunkSizes[0],
    cipherLength,
  });

  assert(Buffer.compare(decrypted, plain) === 0, "E2EE downloaded bytes differ");
  return { code: finalized.code, fileName: parsed.fileName, hash: sha256(decrypted) };
}

async function getStorageKeyFromRecord(record, index) {
  if (record.file_name === "text") {
    const ids = [record.internal_id, record.file_id].filter(Boolean);
    const candidates = textAadCandidatesForIds(ids);
    let decrypted = false;
    for (const candidate of candidates) {
      try {
        const key = (await decrypt(Buffer.from(record.enc_file_url, "base64"), candidate.aad)).toString("utf8");
        assert(/^[a-f0-9]{64}$/.test(key), `invalid storage key: ${key}`);
        return key;
      } catch (e) {
        // Try next candidate
      }
    }
    throw new Error("Text storage key decryption failed");
  }
  
  const entry = record.files[index];
  const ids = [record.internal_id, record.file_id].filter(Boolean);
  const candidates = fileContentAadCandidatesForIds(ids, entry.storage_key_hash);
  let decrypted = false;
  let storageKey;
  for (const candidate of candidates) {
    try {
      storageKey = (await decrypt(Buffer.from(entry.enc_file_url, "base64"), candidate.aad)).toString("utf8");
      decrypted = true;
      break;
    } catch (e) {
      // Try next candidate
    }
  }
  if (!decrypted) {
    throw new Error("File storage key decryption failed");
  }
  assert(/^[a-f0-9]{64}$/.test(storageKey), `invalid storage key: ${storageKey}`);
  return storageKey;
}

async function runScript(scriptName, args, label, timeoutMs = 120000) {
  console.log(`[PROGRESS] Starting child test: ${label}`);
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [scriptName, "--api", apiBase, ...args], {
      cwd: ROOT_DIR,
      stdio: ["ignore", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";
    let timedOut = false;

    const timeout = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
      reject(new Error(`${label} timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    child.stdout.on("data", (chunk) => {
      const text = chunk.toString();
      stdout += text;
      process.stdout.write(text);
    });

    child.stderr.on("data", (chunk) => {
      const text = chunk.toString();
      stderr += text;
      process.stderr.write(text);
    });

    child.on("close", (code) => {
      clearTimeout(timeout);
      if (timedOut) return;
      console.log(`[PROGRESS] Completed child test: ${label} (exit ${code})`);
      if (code === 0) {
        resolve({ stdout, stderr });
      } else {
        reject(new Error(`${label} failed with exit code ${code}: ${stderr}`));
      }
    });

    child.on("error", (error) => {
      clearTimeout(timeout);
      if (timedOut) return;
      reject(new Error(`${label} spawn error: ${error.message}`));
    });
  });
}

async function runTools() {
  await runScript("verify-tools.js", [], "conversion and compression tools remain functional", 60000);
}

async function run1gbTransferTest() {
  console.log("[PROGRESS] 1GB transfer test: PENDING VPS VERIFICATION");
  console.log("[PENDING] exact 1GB streaming transfer works with MongoDB persistence — requires Linux VPS staging environment");
  console.log("[PENDING] exact 1GB streaming transfer works with MongoDB persistence — PENDING VPS VERIFICATION");
}

async function main() {
  port = await getFreePort();
  apiBase = `http://127.0.0.1:${port}`;

  console.log("[PROGRESS] Creating isolated MongoDB instance");
  mongoServer = await MongoMemoryServer.create({ instance: { dbName: "zipdrop_regression" } });
  mongoUri = mongoServer.getUri("zipdrop_regression");
  mongoClient = await MongoClient.connect(mongoUri);
  report("isolated real MongoDB started", true, mongoUri.replace(/\/\/[^@]+@/, "//***@"));

  console.log("[PROGRESS] Starting backend with 15-minute expiry");
  await startBackend(15 * 60 * 1000);
  report("backend uses MongoDB persistence", backendLogs.includes("MongoDB Connected"), "MongoDB Connected");

  console.log("[PROGRESS] Test: POST /upload returns 200 with 4-character code");
  const first = Buffer.from("alpha".repeat(1000), "utf8");
  const second = crypto.randomBytes(2048);
  const standard = await uploadFiles([
    { name: "alpha.txt", type: "text/plain", buffer: first },
    { name: "beta.bin", type: "application/octet-stream", buffer: second },
  ]);
  report("POST /upload returns 200 with 4-character code", true, standard.code);

  console.log("[PROGRESS] Test: MongoDB persists encryption metadata and streaming flags");
  const standardRecord = await getRecord(standard.code);
  assert(standardRecord, "standard record not found in MongoDB");
  report(
    "MongoDB persists encryption metadata and streaming flags",
    standardRecord.streaming === true &&
      standardRecord.e2ee === false &&
      standardRecord.is_encrypted === true &&
      standardRecord.encryption_version === 1 &&
      standardRecord.aad_version === FILE_AAD_VERSION &&
      standardRecord.metadata_format === FILE_METADATA_FORMAT &&
      standardRecord.files.every((entry) => entry.aad_version === FILE_AAD_VERSION && entry.metadata_format === FILE_METADATA_FORMAT && entry.storage_key_hash),
    `streaming=${standardRecord.streaming} aad_version=${standardRecord.aad_version} files=${standardRecord.files.length}`
  );

  console.log("[PROGRESS] Test: GET /receive/:code returns correct filenames");
  const standardReceive = await receiveFiles(standard.code);
  report(
    "GET /receive/:code returns correct filenames",
    standardReceive.files[0].file_name === "alpha.txt" && standardReceive.files[1].file_name === "beta.bin",
    standardReceive.files.map((file) => file.file_name).join(", ")
  );

  console.log("[PROGRESS] Test: GET /download/:code/:index returns authenticated bytes");
  const firstDownload = await downloadBuffer(standard.code, 0);
  const secondDownload = await downloadBuffer(standard.code, 1);
  report(
    "GET /download/:code/:index returns authenticated bytes",
    sha256(firstDownload) === sha256(first) && sha256(secondDownload) === sha256(second),
    `sha256 ${sha256(firstDownload).slice(0, 16)}.. / ${sha256(secondDownload).slice(0, 16)}..`
  );

  console.log("[PROGRESS] Test: resend persists canonical AAD metadata");
  const resendBuffer = Buffer.from("resend-payload".repeat(100), "utf8");
  const resent = await resendFile(resendBuffer, "resend.txt", "text/plain");
  const resentRecord = await getRecord(resent.code);
  report(
    "resend persists canonical AAD metadata",
    resentRecord.aad_version === FILE_AAD_VERSION &&
      resentRecord.metadata_format === FILE_METADATA_FORMAT &&
      resentRecord.streaming === false &&
      resentRecord.e2ee === false,
    resent.code
  );
  console.log("[PROGRESS] Test: resend receive and download work");
  const resentReceive = await receiveFiles(resent.code);
  const resentDownload = await downloadBuffer(resent.code, 0);
  report(
    "resend receive and download work",
    resentReceive.files[0].file_name === "resend.txt" && sha256(resentDownload) === sha256(resendBuffer),
    sha256(resentDownload).slice(0, 16)
  );

  console.log("[PROGRESS] Test: E2EE upload and download");
  const e2eePlain = Buffer.from("client encrypted content".repeat(200), "utf8");
  const e2ee = await e2eeUploadAndDownload("secret.txt", e2eePlain);
  const e2eeRecord = await getRecord(e2ee.code);
  report(
    "E2EE metadata survives MongoDB persistence",
    e2eeRecord.e2ee === true &&
      e2eeRecord.encryption_version === 2 &&
      e2eeRecord.files[0].e2ee === true &&
      e2eeRecord.files[0].chunk_count === 1 &&
      e2eeRecord.files[0].storage_key_hash,
    `e2ee=${e2eeRecord.e2ee} code=${e2ee.code}`
  );
  report("E2EE upload and download work", true, `${e2ee.fileName} ${e2ee.hash.slice(0, 16)}..`);

  console.log("[PROGRESS] Test: 1GB transfer (PENDING VPS)");
  await run1gbTransferTest();

  console.log("[PROGRESS] Test: conversion and compression tools");
  await runTools();

  console.log("[PROGRESS] Restarting backend to test persistence");
  await stopBackend();
  await startBackend(15 * 60 * 1000);
  report("backend restart retains MongoDB-backed records", Boolean(await getRecord(standard.code)), "restart completed");

  console.log("[PROGRESS] Test: receive and download work after backend restart");
  const receivedAfterRestart = await receiveFiles(standard.code);
  const downloadedAfterRestart = await downloadBuffer(standard.code, 0);
  report(
    "receive and download work after backend restart",
    receivedAfterRestart.files[0].file_name === "alpha.txt" && sha256(downloadedAfterRestart) === sha256(first),
    standard.code
  );

  console.log("[PROGRESS] Test: E2EE receive works after backend restart");
  const e2eeAfterRestart = await fetchWithTimeout(`${apiBase}/receive/${e2ee.code}`).then((response) => response.json());
  report("E2EE receive works after backend restart", e2eeAfterRestart.e2ee === true, e2ee.code);

  console.log("[PROGRESS] Test: tampered ciphertext is rejected");
  const tamperedRecord = await getRecord(standard.code);
  const tamperedKey = await getStorageKeyFromRecord(tamperedRecord, 1);
  const tamperedPath = getStoragePath(tamperedKey);
  const original = await fs.promises.readFile(tamperedPath);
  const corrupted = Buffer.from(original);
  corrupted[80] ^= 0xff;
  await fs.promises.writeFile(tamperedPath, corrupted);
  const tamperedDownload = await fetchWithTimeout(`${apiBase}/download/${standard.code}/1`);
  report("tampered ciphertext is rejected", tamperedDownload.status >= 400, `HTTP ${tamperedDownload.status}`);

  console.log("[PROGRESS] Test: incorrect AAD is rejected by authentication");
  const wrongAadCiphertext = await encrypt(Buffer.from("sensitive"), fileMetadataNameAad("AbCd", FILE_AAD_VERSION));
  let wrongAadRejected = false;
  try {
    await decrypt(wrongAadCiphertext, fileMetadataUrlAad("AbCd", FILE_AAD_VERSION));
  } catch (error) {
    wrongAadRejected = error.code === "DECRYPT_AUTH_FAILED";
  }
  report("incorrect AAD is rejected by authentication", wrongAadRejected, "DECRYPT_AUTH_FAILED");

  console.log("[PROGRESS] Test: expiry cleanup deletes MongoDB record and NVMe file");
  await stopBackend();
  await startBackend(2000);

  const expiring = await uploadFiles([{ name: "expiring.txt", type: "text/plain", buffer: Buffer.from("expire-me") }]);
  const expiringRecord = await getRecord(expiring.code);
  const expiringKey = await getStorageKeyFromRecord(expiringRecord, 0);
  await sleep(35000);
  const recordAfterExpiry = await getRecord(expiring.code);
  const fileAfterExpiry = await fileExists(expiringKey);
  report(
    "expiry cleanup deletes MongoDB record and NVMe file",
    recordAfterExpiry === null && fileAfterExpiry === false,
    `code=${expiring.code} mongo=${recordAfterExpiry ? "present" : "deleted"} file=${fileAfterExpiry ? "present" : "deleted"}`
  );

  console.log("[PROGRESS] All tests completed");
}

main()
  .catch((error) => {
    console.error("[FAIL] mongo regression suite:", error.stack || error.message);
    if (backendLogs) console.error("[BACKEND LOG]\n" + backendLogs.slice(-6000));
    process.exitCode = 1;
  })
  .finally(async () => {
    await stopBackend();
    if (mongoClient) await mongoClient.close().catch(() => {});
    if (mongoServer) await mongoServer.stop().catch(() => {});
    await fs.promises.rm(STORAGE_ROOT, { force: true, recursive: true }).catch(() => {});
    console.log(`MONGO_REGRESSION_EXIT_CODE ${process.exitCode || 0}`);
  });