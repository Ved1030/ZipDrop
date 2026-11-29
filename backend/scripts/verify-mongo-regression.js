const crypto = require("crypto");
const fs = require("fs");
const net = require("net");
const os = require("os");
const path = require("path");
const { spawn, spawnSync } = require("child_process");
const { MongoClient } = require("mongodb");
const { MongoMemoryServer } = require("mongodb-memory-server");

require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const BACKEND_DIR = path.join(__dirname, "..");
const ROOT_DIR = path.join(BACKEND_DIR, "..");
const STORAGE_ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "zipdrop-mongo-regression-"));
process.env.STORAGE_ROOT = STORAGE_ROOT;

if (!process.env.ENCRYPTION_MASTER_KEY) {
  console.error("[FAIL] ENCRYPTION_MASTER_KEY is missing from backend/.env");
  process.exit(1);
}

const {
  TAG_SIZE,
  NONCE_SIZE,
  assert,
  buildHeader,
  parseHeader,
  importRawKey,
  encryptChunk,
  decryptChunk,
  createUploadSession,
  uploadChunk,
  finalizeUpload,
  report,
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
        const response = await fetch(`${apiBase}/health`);
        if (response.ok) return;
      } catch {}
    }
    await sleep(250);
  }

  throw new Error(`Backend did not become ready:\n${backendLogs}`);
}

async function stopBackend() {
  if (!backend || backend.exitCode !== null) return;
  const child = backend;
  child.kill("SIGTERM");
  for (let attempt = 0; attempt < 40; attempt++) {
    if (child.exitCode !== null) break;
    await sleep(100);
  }
  if (child.exitCode === null) child.kill("SIGKILL");
  backend = null;
}

function collection() {
  return mongoClient.db().collection("files");
}

async function getRecord(code) {
  return collection().findOne({ file_id: code });
}

async function uploadFiles(files) {
  const form = new FormData();
  for (const file of files) {
    form.append("files", new Blob([file.buffer], { type: file.type }), file.name);
  }
  const response = await fetch(`${apiBase}/upload`, { method: "POST", body: form });
  const body = await response.json().catch(() => ({}));
  assert(response.status === 200, `upload failed: ${response.status} ${JSON.stringify(body)}`);
  assert(/^[A-Za-z0-9]{4}$/.test(body.code), `invalid code: ${body.code}`);
  return body;
}

async function resendFile(buffer, name, type) {
  const form = new FormData();
  form.append("file", new Blob([buffer], { type }), name);
  const response = await fetch(`${apiBase}/resend`, { method: "POST", body: form });
  const body = await response.json().catch(() => ({}));
  assert(response.status === 200, `resend failed: ${response.status} ${JSON.stringify(body)}`);
  assert(/^[A-Za-z0-9]{4}$/.test(body.code), `invalid resend code: ${body.code}`);
  return body;
}

async function downloadBuffer(code, index) {
  const response = await fetch(`${apiBase}/download/${code}/${index}`);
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
  const response = await fetch(`${apiBase}/receive/${code}`);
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
      version: 2,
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
  const receiveResponse = await fetch(`${apiBase}/receive/${finalized.code}`);
  const receiveBody = await receiveResponse.json().catch(() => ({}));
  assert(receiveResponse.status === 200 && receiveBody.e2ee === true, `E2EE receive failed: ${JSON.stringify(receiveBody)}`);

  const download = await fetch(`${apiBase}/download-e2ee/${finalized.code}/0`);
  assert(download.ok, `E2EE download failed: ${download.status}`);
  const body = Buffer.from(await download.arrayBuffer());
  const parsed = parseHeader(body);
  const cipherLength = parsed.chunkSizes[0] + TAG_SIZE;
  const decrypted = await decryptChunk(key, body.subarray(parsed.headerSize, parsed.headerSize + cipherLength), parsed.nonce, {
    version: 2,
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
  const entry = record.files[index];
  const storageKey = (await decrypt(Buffer.from(entry.enc_file_url, "base64"), fileMetadataUrlAad(record.file_id, FILE_AAD_VERSION))).toString("utf8");
  assert(/^[a-f0-9]{64}$/.test(storageKey), `invalid storage key: ${storageKey}`);
  return storageKey;
}

async function runScript(scriptName, args, label) {
  const result = spawnSync(process.execPath, [scriptName, "--api", apiBase, ...args], {
    cwd: ROOT_DIR,
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  });
  process.stdout.write(result.stdout || "");
  process.stderr.write(result.stderr || "");
  report(label, result.status === 0, `exit ${result.status}`);
}

async function runTools() {
  await runScript("verify-tools.js", [], "conversion and compression tools remain functional");
}

async function main() {
  port = await getFreePort();
  apiBase = `http://127.0.0.1:${port}`;

  mongoServer = await MongoMemoryServer.create({ instance: { dbName: "zipdrop_regression" } });
  mongoUri = mongoServer.getUri("zipdrop_regression");
  mongoClient = await MongoClient.connect(mongoUri);
  report("isolated real MongoDB started", true, mongoUri.replace(/\/\/[^@]+@/, "//***@"));

  await startBackend(15 * 60 * 1000);
  report("backend uses MongoDB persistence", backendLogs.includes("MongoDB Connected"), "MongoDB Connected");

  const first = Buffer.from("alpha".repeat(1000), "utf8");
  const second = crypto.randomBytes(2048);
  const standard = await uploadFiles([
    { name: "alpha.txt", type: "text/plain", buffer: first },
    { name: "beta.bin", type: "application/octet-stream", buffer: second },
  ]);
  report("POST /upload returns 200 with 4-character code", true, standard.code);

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

  const standardReceive = await receiveFiles(standard.code);
  report(
    "GET /receive/:code returns correct filenames",
    standardReceive.files[0].file_name === "alpha.txt" && standardReceive.files[1].file_name === "beta.bin",
    standardReceive.files.map((file) => file.file_name).join(", ")
  );

  const firstDownload = await downloadBuffer(standard.code, 0);
  const secondDownload = await downloadBuffer(standard.code, 1);
  report(
    "GET /download/:code/:index returns authenticated bytes",
    sha256(firstDownload) === sha256(first) && sha256(secondDownload) === sha256(second),
    `sha256 ${sha256(firstDownload).slice(0, 16)}.. / ${sha256(secondDownload).slice(0, 16)}..`
  );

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
  const resentReceive = await receiveFiles(resent.code);
  const resentDownload = await downloadBuffer(resent.code, 0);
  report(
    "resend receive and download work",
    resentReceive.files[0].file_name === "resend.txt" && sha256(resentDownload) === sha256(resendBuffer),
    sha256(resentDownload).slice(0, 16)
  );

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

  await runScript("verify-1gb-transfer.js", [], "exact 1GB streaming transfer works with MongoDB persistence");

  await runTools();

  await stopBackend();
  await startBackend(15 * 60 * 1000);
  report("backend restart retains MongoDB-backed records", Boolean(await getRecord(standard.code)), "restart completed");

  const receivedAfterRestart = await receiveFiles(standard.code);
  const downloadedAfterRestart = await downloadBuffer(standard.code, 0);
  report(
    "receive and download work after backend restart",
    receivedAfterRestart.files[0].file_name === "alpha.txt" && sha256(downloadedAfterRestart) === sha256(first),
    standard.code
  );

  const e2eeAfterRestart = await fetch(`${apiBase}/receive/${e2ee.code}`).then((response) => response.json());
  report("E2EE receive works after backend restart", e2eeAfterRestart.e2ee === true, e2ee.code);

  const tamperedRecord = await getRecord(standard.code);
  const tamperedKey = await getStorageKeyFromRecord(tamperedRecord, 1);
  const tamperedPath = getStoragePath(tamperedKey);
  const original = await fs.promises.readFile(tamperedPath);
  const corrupted = Buffer.from(original);
  corrupted[80] ^= 0xff;
  await fs.promises.writeFile(tamperedPath, corrupted);
  const tamperedDownload = await fetch(`${apiBase}/download/${standard.code}/1`);
  report("tampered ciphertext is rejected", tamperedDownload.status >= 400, `HTTP ${tamperedDownload.status}`);

  const wrongAadCiphertext = await encrypt(Buffer.from("sensitive"), fileMetadataNameAad("AbCd", FILE_AAD_VERSION));
  let wrongAadRejected = false;
  try {
    await decrypt(wrongAadCiphertext, fileMetadataUrlAad("AbCd", FILE_AAD_VERSION));
  } catch (error) {
    wrongAadRejected = error.code === "DECRYPT_AUTH_FAILED";
  }
  report("incorrect AAD is rejected by authentication", wrongAadRejected, "DECRYPT_AUTH_FAILED");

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
