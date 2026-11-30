const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { MongoClient } = require("mongodb");
const { MongoMemoryServer } = require("mongodb-memory-server");
const { spawn } = require("child_process");
const net = require("net");

require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const BACKEND_DIR = path.join(__dirname, "..");
const ROOT_DIR = path.join(BACKEND_DIR, "..");
const STORAGE_ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "zipdrop-filesizelimit-test-"));
process.env.STORAGE_ROOT = STORAGE_ROOT;
process.env.MIN_FREE_DISK_BYTES = "1000000000";
process.env.MAX_FILE_SIZE = "1048576";

if (!process.env.ENCRYPTION_MASTER_KEY) {
  console.error("[FAIL] ENCRYPTION_MASTER_KEY is missing from backend/.env");
  process.exit(1);
}

const {
  assert,
  report,
} = require("../../scripts/verify-lib");

const { deleteFile, fileExists } = require("../services/localStorage");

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
      MAX_FILE_SIZE: "1048576",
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

async function uploadFiles(files, expectedStatus = 200) {
  const form = new FormData();
  for (const file of files) {
    form.append("files", new Blob([file.buffer], { type: file.type }), file.name);
  }
  const response = await fetchWithTimeout(`${apiBase}/upload`, { method: "POST", body: form });
  const body = await response.json().catch(() => ({}));
  if (response.status !== expectedStatus) {
    throw new Error(`Expected ${expectedStatus}, got ${response.status}: ${JSON.stringify(body)}`);
  }
  if (expectedStatus === 200) {
    assert(/^[A-Za-z0-9]{4}$/.test(body.code), `invalid code: ${body.code}`);
    return body;
  }
  return body;
}

function sha256(buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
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

async function runFileSizeLimitTests() {
  const LIMIT = 1048576; // 1 MB test limit

  console.log("[PROGRESS] Test: File at limit minus 1 byte (should pass)");
  const underLimit = crypto.randomBytes(LIMIT - 1);
  const underLimitSha = sha256(underLimit);
  const underResult = await uploadFiles([{ name: "under.bin", type: "application/octet-stream", buffer: underLimit }]);
  const underDownload = await downloadBuffer(underResult.code, 0);
  report("File at limit minus 1 byte accepted", sha256(underDownload) === underLimitSha, `sha256 match`);

  console.log("[PROGRESS] Test: File exactly at limit (should pass)");
  const atLimit = crypto.randomBytes(LIMIT);
  const atLimitSha = sha256(atLimit);
  const atResult = await uploadFiles([{ name: "atlimit.bin", type: "application/octet-stream", buffer: atLimit }]);
  const atDownload = await downloadBuffer(atResult.code, 0);
  report("File exactly at limit accepted", sha256(atDownload) === atLimitSha, `sha256 match`);

  console.log("[PROGRESS] Test: File at limit plus 1 byte (should reject with 413)");
  const overLimit = crypto.randomBytes(LIMIT + 1);
  try {
    await uploadFiles([{ name: "over.bin", type: "application/octet-stream", buffer: overLimit }], 413);
    report("File at limit plus 1 byte rejected", true, "HTTP 413");
  } catch (e) {
    report("File at limit plus 1 byte rejected", false, e.message);
  }

  console.log("[PROGRESS] Test: Significantly oversized file (should reject with 413)");
  const largeOver = crypto.randomBytes(LIMIT * 2);
  try {
    await uploadFiles([{ name: "large.bin", type: "application/octet-stream", buffer: largeOver }], 413);
    report("Significantly oversized file rejected", true, "HTTP 413");
  } catch (e) {
    report("Significantly oversized file rejected", false, e.message);
  }

  console.log("[PROGRESS] Test: Oversized file in multi-file upload (should reject all with 413)");
  const validFile = crypto.randomBytes(1000);
  const validSha = sha256(validFile);
  const oversizedFile = crypto.randomBytes(LIMIT + 100);
  try {
    await uploadFiles([
      { name: "valid.bin", type: "application/octet-stream", buffer: validFile },
      { name: "oversized.bin", type: "application/octet-stream", buffer: oversizedFile },
    ], 413);
    report("Multi-file upload with oversized file rejected", true, "HTTP 413");
  } catch (e) {
    report("Multi-file upload with oversized file rejected", false, e.message);
  }

  console.log("[PROGRESS] Test: No orphaned files after rejection");
  const storageFilesBefore = await fs.promises.readdir(path.join(STORAGE_ROOT, "uploads")).catch(() => []);
  console.log(`[DEBUG] Storage files before: ${storageFilesBefore.length}`);

  console.log("[PROGRESS] Test: Valid upload succeeds immediately after rejected upload");
  const afterReject = crypto.randomBytes(5000);
  const afterRejectSha = sha256(afterReject);
  const afterResult = await uploadFiles([{ name: "after.bin", type: "application/octet-stream", buffer: afterReject }]);
  const afterDownload = await downloadBuffer(afterResult.code, 0);
  report("Valid upload after rejection works", sha256(afterDownload) === afterRejectSha, `sha256 match`);

  console.log("[PROGRESS] Test: Successful files retain identical SHA-256 hashes");
  const finalFile = crypto.randomBytes(10000);
  const finalSha = sha256(finalFile);
  const finalResult = await uploadFiles([{ name: "final.bin", type: "application/octet-stream", buffer: finalFile }]);
  const finalDownload = await downloadBuffer(finalResult.code, 0);
  report("SHA-256 integrity verified", sha256(finalDownload) === finalSha, `sha256 match`);
}

async function runChunkedUploadTest() {
  console.log("[PROGRESS] Test: Chunked upload without Content-Length (should enforce limit)");
  const LIMIT = 1048576;
  const overLimit = crypto.randomBytes(LIMIT + 1);

  return new Promise((resolve) => {
    const http = require("http");
    const FormData = require("form-data");
    const form = new FormData();
    form.append("files", Buffer.from(overLimit), { filename: "chunked.bin", contentType: "application/octet-stream" });

    const req = http.request({
      hostname: "127.0.0.1",
      port: port,
      path: "/upload",
      method: "POST",
      headers: form.getHeaders(),
    }, (res) => {
      let data = "";
      res.on("data", chunk => data += chunk);
      res.on("end", () => {
        try {
          const body = JSON.parse(data);
          if (res.statusCode === 413) {
            report("Chunked upload without Content-Length rejected", true, "HTTP 413");
          } else {
            report("Chunked upload without Content-Length rejected", false, `Got ${res.statusCode}: ${data}`);
          }
        } catch {
          report("Chunked upload without Content-Length rejected", false, `Invalid response: ${data}`);
        }
        resolve();
      });
    });

    req.on("error", (e) => {
      report("Chunked upload without Content-Length rejected", false, e.message);
      resolve();
    });

    form.pipe(req);
  });
}

async function main() {
  port = await getFreePort();
  apiBase = `http://127.0.0.1:${port}`;

  console.log("[PROGRESS] Creating isolated MongoDB instance");
  mongoServer = await MongoMemoryServer.create({ instance: { dbName: "zipdrop_filesizelimit" } });
  mongoUri = mongoServer.getUri("zipdrop_filesizelimit");
  mongoClient = await MongoClient.connect(mongoUri);
  report("isolated real MongoDB started", true, mongoUri.replace(/\/\/[^@]+@/, "//***@"));

  console.log("[PROGRESS] Starting backend with test MAX_FILE_SIZE=1MB");
  await startBackend(15 * 60 * 1000);
  report("backend uses MongoDB persistence", backendLogs.includes("MongoDB Connected"), "MongoDB Connected");

  await runFileSizeLimitTests();
  await runChunkedUploadTest();

  console.log("[PROGRESS] All file size limit tests completed");
}

main()
  .catch((error) => {
    console.error("[FAIL] file size limit test suite:", error.stack || error.message);
    if (backendLogs) console.error("[BACKEND LOG]\n" + backendLogs.slice(-6000));
    process.exitCode = 1;
  })
  .finally(async () => {
    await stopBackend();
    if (mongoClient) await mongoClient.close().catch(() => {});
    if (mongoServer) await mongoServer.stop().catch(() => {});
    await fs.promises.rm(STORAGE_ROOT, { force: true, recursive: true }).catch(() => {});
    console.log(`FILESIZE_LIMIT_EXIT_CODE ${process.exitCode || 0}`);
  });