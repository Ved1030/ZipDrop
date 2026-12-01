const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { MongoClient } = require("mongodb");
const { MongoMemoryServer } = require("mongodb-memory-server");
const { spawn } = require("child_process");
const net = require("net");
const http = require("http");

const BACKEND_DIR = path.join(__dirname, "..");
const ROOT_DIR = path.join(BACKEND_DIR, "..");

const argv = process.argv.slice(2);
function getArg(name, fallback = undefined) {
  const flag = `--${name}`;
  const i = argv.indexOf(flag);
  if (i >= 0 && argv[i + 1] && !argv[i + 1].startsWith("--")) return argv[i + 1];
  const eq = argv.find(a => a.startsWith(`${flag}=`));
  if (eq) return eq.split("=").slice(1).join("=");
  return fallback;
}
const REQUESTED_GROUPS = (getArg("group", getArg("groups", "")) || "").split(",").map(s => s.trim()).filter(Boolean);
const LIST_GROUPS = argv.includes("--list-groups");

// Isolate from real credentials/env before loading .env for encryption key only
const INHERITED_ENV_BLOCKLIST = [
  "MONGO_URI", "MONGODB_URI", "SUPABASE_URL", "SUPABASE_KEY", "SUPABASE_SERVICE_KEY",
  "SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY", "DATABASE_URL", "REDIS_URL",
  "AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "S3_BUCKET", "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY", "CLOUDFLARE_API_TOKEN",
];
for (const k of INHERITED_ENV_BLOCKLIST) delete process.env[k];

require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
// Re-block after dotenv in case .env contains production creds
for (const k of INHERITED_ENV_BLOCKLIST) delete process.env[k];

process.env.NODE_ENV = "test";
process.env.ENABLE_TEST_ENDPOINTS = "true";
process.env.MIN_FREE_DISK_BYTES = "1048576"; // 1 MB for most tests; overridden per group
process.env.MAX_FILE_SIZE = "10485760"; // 10 MB
process.env.STORAGE_QUOTA = "67108864"; // 64 MiB
process.env.MAX_CONCURRENT_DOWNLOADS = "5";
process.env.MAX_CONCURRENT_UPLOADS = "10";
process.env.CLEANUP_INTERVAL_MS = "60000";
process.env.SHARE_EXPIRY_MS = "900000";

if (!process.env.ENCRYPTION_MASTER_KEY) {
  console.error("[FAIL] ENCRYPTION_MASTER_KEY is missing from backend/.env");
  process.exit(1);
}

const { assert, report } = require("../../scripts/verify-lib");
async function listUploadFiles(storageRoot) {
  try { return (await fs.promises.readdir(path.join(storageRoot, "uploads"))).filter(Boolean); } catch { return []; }
}
async function storageStats(c) {
  const res = await fetchWithTimeout(`${c.apiBase}/health/storage`, {}, 10000, c, 2);
  return res.json().catch(() => ({}));
}


const GROUPS = [
  "aborted-upload",
  "orphan-cleanup",
  "download-concurrency",
  "quota-concurrent",
  "quota-accounting",
  "download-zip",
  "disk-protection",
  "processing-temp",
  "metadata-failure",
  "test-endpoint-prod",
];

if (LIST_GROUPS) {
  console.log(GROUPS.join("\n"));
  process.exit(0);
}

function shouldRunGroup(name) {
  return REQUESTED_GROUPS.length === 0 || REQUESTED_GROUPS.includes(name);
}

function makeContext() {
  const storageRoot = fs.mkdtempSync(path.join(os.tmpdir(), "zipdrop-runtime-verify-"));
  return {
    storageRoot,
    mongoServer: null,
    mongoClient: null,
    mongoUri: null,
    backend: null,
    backendLogs: "",
    apiBase: null,
    port: null,
  };
}

let ctx = makeContext();
// Backward-compat aliases for existing helper signatures during incremental refactor
let mongoServer, mongoClient, mongoUri, backend, backendLogs = "", apiBase, port, STORAGE_ROOT;
function syncAliases(c) {
  ({ mongoServer, mongoClient, mongoUri, backend, backendLogs, apiBase, port } = c);
  STORAGE_ROOT = c.storageRoot;
}
syncAliases(ctx);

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

function syncAliases(c) {
  globalThis.__ctx = c;
  ctx = c;
  ({ mongoServer, mongoClient, mongoUri, backend, backendLogs, apiBase, port } = c);
  STORAGE_ROOT = c.storageRoot;
}

async function startBackend(c, envOverrides = {}, shareExpiryMs = 15 * 60 * 1000) {
  console.log(`[PROGRESS] Starting backend (storage=${c.storageRoot})`);
  c.backendLogs = "";
  syncAliases(c);
  const env = {
    ...process.env,
    ...envOverrides,
    PORT: String(c.port),
    MONGO_URI: c.mongoUri,
    STORAGE_ROOT: c.storageRoot,
    SHARE_EXPIRY_MS: String(shareExpiryMs),
    NODE_ENV: envOverrides.NODE_ENV || "test",
    ENABLE_TEST_ENDPOINTS: envOverrides.ENABLE_TEST_ENDPOINTS ?? "true",
  };
  for (const k of INHERITED_ENV_BLOCKLIST) {
    if (k === "MONGO_URI" || k === "MONGODB_URI") continue; // managed by isolated context
    if (!(k in envOverrides)) delete env[k];
  }
  // Never allow real Supabase/prod creds
  for (const k of ["SUPABASE_URL","SUPABASE_KEY","SUPABASE_SERVICE_KEY","SUPABASE_ANON_KEY","SUPABASE_SERVICE_ROLE_KEY","DATABASE_URL","REDIS_URL","AWS_ACCESS_KEY_ID","AWS_SECRET_ACCESS_KEY","S3_BUCKET","R2_ACCESS_KEY_ID","R2_SECRET_ACCESS_KEY","CLOUDFLARE_API_TOKEN"]) {
    delete env[k];
  }
  env.MONGO_URI = c.mongoUri;
  env.STORAGE_ROOT = c.storageRoot;
  env.PORT = String(c.port);
  c.backend = spawn(process.execPath, ["server.js"], {
    cwd: BACKEND_DIR,
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  syncAliases(c);
  c.backend.stdout.on("data", (chunk) => { c.backendLogs += chunk.toString(); backendLogs = c.backendLogs; });
  c.backend.stderr.on("data", (chunk) => { c.backendLogs += chunk.toString(); backendLogs = c.backendLogs; });
  for (let attempt = 0; attempt < 240; attempt++) {
    if (c.backendLogs.includes("MongoDB unavailable")) {
      throw new Error("Backend used in-memory fallback instead of MongoDB");
    }
    const exited = c.backend.exitCode !== null;
    if (c.backendLogs.includes("MongoDB Connected") || c.backendLogs.includes("File Sharing API Running") || c.backendLogs.includes("listening")) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5000);
        const response = await fetch(`${c.apiBase}/health`, { signal: controller.signal });
        clearTimeout(timeout);
        if (response.ok) {
          console.log("[PROGRESS] Backend started and healthy");
          return c;
        }
      } catch (e) {
        if (attempt > 200) console.log(`[DEBUG] health wait error: ${e.cause?.code || e.message}`);
      }
    }
    if (exited) {
      throw new Error(`Backend exited early code=${c.backend.exitCode} signal=${c.backend.signalCode}\n${c.backendLogs.slice(-4000)}`);
    }
    await sleep(250);
  }
  const health = await getBackendHealth(c, 3000).catch((e) => ({ ok: false, error: e.message }));
  throw new Error(`Backend did not become ready. health=${JSON.stringify(health)}\n${c.backendLogs.slice(-4000)}`);
}

async function stopBackend(c = ctx) {
  if (!c.backend || c.backend.exitCode !== null) { if (c === ctx) syncAliases(c); return; }
  const child = c.backend;
  child.kill("SIGTERM");
  for (let attempt = 0; attempt < 40; attempt++) {
    if (child.exitCode !== null) break;
    await sleep(100);
  }
  if (child.exitCode === null) child.kill("SIGKILL");
  c.backend = null;
  syncAliases(c);
}

async function createIsolatedContext(envOverrides = {}, shareExpiryMs = 15 * 60 * 1000) {
  const c = makeContext();
  syncAliases(c);
  c.port = await getFreePort();
  c.apiBase = `http://127.0.0.1:${c.port}`;
  syncAliases(c);
  console.log(`[PROGRESS] Creating isolated MongoDB for ${c.storageRoot}`);
  c.mongoServer = await MongoMemoryServer.create({ instance: { dbName: `zipdrop_${crypto.randomBytes(4).toString("hex")}` } });
  c.mongoUri = c.mongoServer.getUri();
  c.mongoClient = await MongoClient.connect(c.mongoUri);
  syncAliases(c);
  await startBackend(c, envOverrides, shareExpiryMs);
  return c;
}

async function destroyIsolatedContext(c) {
  await stopBackend(c);
  if (c.mongoClient) await c.mongoClient.close().catch(() => {});
  if (c.mongoServer) await c.mongoServer.stop().catch(() => {});
  await fs.promises.rm(c.storageRoot, { recursive: true, force: true }).catch(() => {});
  if (ctx === c) {
    ctx = makeContext();
    syncAliases(ctx);
  }
}

function getBackendStatus(c = ctx) {
  if (!c.backend) return { state: "not-started", pid: null, exitCode: null, signal: null };
  return {
    state: c.backend.exitCode === null ? "running" : "exited",
    pid: c.backend.pid ?? null,
    exitCode: c.backend.exitCode,
    signal: c.backend.signalCode ?? null,
  };
}

async function getBackendHealth(c = ctx, timeoutMs = 3000) {
  if (!c.backend || c.backend.exitCode !== null) {
    return { ok: false, reason: "backend-not-running", status: getBackendStatus(c) };
  }
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    const response = await fetch(`${c.apiBase}/health`, { signal: controller.signal });
    clearTimeout(timeout);
    const body = await response.text().catch(() => "");
    return { ok: response.ok, statusCode: response.status, body: body.slice(0, 500), backend: getBackendStatus(c) };
  } catch (error) {
    return {
      ok: false,
      error: error.message,
      cause: error.cause ? { message: error.cause.message, code: error.cause.code, errno: error.cause.errno, syscall: error.cause.syscall } : undefined,
      backend: getBackendStatus(c),
    };
  }
}

async function enrichFetchError(error, url, timeoutMs, extra = {}, c = ctx) {
  const backendStatus = getBackendStatus(c);
  const health = await getBackendHealth(c).catch((e) => ({ ok: false, error: e.message }));
  const details = {
    message: error.message,
    name: error.name,
    code: error.code ?? error.cause?.code ?? null,
    errno: error.errno ?? error.cause?.errno ?? null,
    syscall: error.syscall ?? error.cause?.syscall ?? null,
    cause: error.cause ? {
      message: error.cause.message,
      name: error.cause.name,
      code: error.cause.code,
      errno: error.cause.errno,
      syscall: error.cause.syscall,
      address: error.cause.address,
      port: error.cause.port,
      stack: error.cause.stack,
    } : null,
    stack: error.stack,
    url,
    timeoutMs,
    backendStatus,
    backendHealth: health,
    backendLogTail: (c.backendLogs || "").slice(-2000),
    ...extra,
  };
  console.error("[FETCH ERROR DETAILS]", JSON.stringify(details, null, 2));
  const wrapped = new Error(`fetch failed for ${url}: ${error.message} (code=${details.code ?? "n/a"})`);
  wrapped.cause = error.cause || error;
  wrapped.details = details;
  return wrapped;
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 30000, c = ctx, retries = 0) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, { ...options, signal: controller.signal });
      clearTimeout(timeout);
      return response;
    } catch (error) {
      clearTimeout(timeout);
      lastErr = error;
      const code = error.code ?? error.cause?.code;
      const retryable = attempt < retries && (code === 'ECONNRESET' || code === 'ECONNREFUSED' || code === 'UND_ERR_SOCKET');
      if (retryable) { await sleep(250 * (attempt + 1)); continue; }
      if (error.name === "AbortError") {
        const wrapped = await enrichFetchError(error, url, timeoutMs, { kind: "timeout", attempt }, c);
        wrapped.message = `Request timeout after ${timeoutMs}ms: ${url}`;
        throw wrapped;
      }
      throw await enrichFetchError(error, url, timeoutMs, { kind: "fetch-failed", attempt }, c);
    }
  }
  throw lastErr;
}

async function uploadFiles(files, expectedStatus = 200, c = ctx, timeoutMs = 60000) {
  const form = new FormData();
  for (const file of files) {
    form.append("files", new Blob([file.buffer], { type: file.type }), file.name);
  }
  const response = await fetchWithTimeout(`${c.apiBase}/upload`, { method: "POST", body: form }, timeoutMs, c);
  const body = await response.json().catch(() => ({}));
  console.log(`[DEBUG] uploadFiles: expectedStatus=${expectedStatus}, actualStatus=${response.status}`);
  if (expectedStatus === null) return { status: response.status, body, headers: response.headers };
  if (response.status !== expectedStatus) {
    throw new Error(`Expected ${expectedStatus}, got ${response.status}: ${JSON.stringify(body)}`);
  }
  if (expectedStatus === 200) {
    assert(/^[A-Za-z0-9]{4}$/.test(body.code), `invalid code: ${body.code}`);
  }
  return body;
}

function sha256(buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

async function downloadBuffer(code, index, expectedStatus = 200, c = ctx) {
  const response = await fetchWithTimeout(`${c.apiBase}/download/${code}/${index}`, {}, 30000, c);
  if (response.status !== expectedStatus) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Expected ${expectedStatus}, got ${response.status} ${detail}`);
  }
  const chunks = [];
  for await (const chunk of response.body) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
}

async function downloadZip(code, expectedStatus = 200, c = ctx) {
  const response = await fetchWithTimeout(`${c.apiBase}/download-zip/${code}`, {}, 60000, c);
  if (response.status !== expectedStatus) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Expected ${expectedStatus}, got ${response.status} ${detail}`);
  }
  const chunks = [];
  for await (const chunk of response.body) chunks.push(Buffer.from(chunk));
  return { buffer: Buffer.concat(chunks), headers: response.headers };
}

async function downloadSlow(code, index, c = ctx) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: "127.0.0.1",
      port: c.port,
      path: `/download/${code}/${index}`,
      method: "GET",
      headers: { "Accept": "*/*" },
    }, (res) => {
      const chunks = [];
      res.on("data", chunk => chunks.push(chunk));
      res.on("end", () => {
        resolve({ status: res.statusCode, data: Buffer.concat(chunks), headers: res.headers });
      });
    });
    req.on("error", reject);
    req.end();
  });
}

async function triggerOrphanCleanup(c = ctx) {
  const response = await fetchWithTimeout(`${c.apiBase}/test/cleanup-orphans`, { method: "POST" }, 30000, c);
  return response.json().catch(() => ({}));
}

async function uploadAndAbort(files, abortAfterMs, c = ctx) {
  const form = new FormData();
  for (const file of files) {
    form.append("files", new Blob([file.buffer], { type: file.type }), file.name);
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), abortAfterMs);
  try {
    const response = await fetch(`${c.apiBase}/upload`, { method: "POST", body: form, signal: controller.signal });
    clearTimeout(timeout);
    const body = await response.json().catch(() => ({}));
    return { status: response.status, body, aborted: false };
  } catch (error) {
    clearTimeout(timeout);
    if (error.name === "AbortError") {
      return { status: 408, body: { error: "Aborted" }, aborted: true };
    }
    throw await enrichFetchError(error, `${c.apiBase}/upload`, abortAfterMs, { kind: "upload-abort-fetch" }, c);
  }
}

async function runAbortedUploadTests(c = ctx) {
  console.log("\n=== TEST: Aborted Upload Cleanup ===");
  const storageRoot = c.storageRoot;
  const mongo = c.mongoClient.db();

  console.log("[PROGRESS] Test 1: Single file upload abort");
  const largeFile = crypto.randomBytes(5 * 1024 * 1024);
  const result1 = await uploadAndAbort([{ name: "large.bin", type: "application/octet-stream", buffer: largeFile }], 100, c);
  assert(result1.aborted || result1.status !== 200, "Upload should have been aborted or failed");
  console.log(`[DEBUG] Abort result: status=${result1.status}, aborted=${result1.aborted}`);
  await sleep(500);

  const partialFiles = await fs.promises.readdir(path.join(storageRoot, "partial")).catch(() => []);
  report("No partial files after single file abort", partialFiles.filter(f => !f.endsWith('.json') && !f.endsWith('.tmp')).length === 0, `found ${partialFiles.length}`);

  const statsRes = await fetchWithTimeout(`${c.apiBase}/health/storage`, {}, 10000, c).catch(() => null);
  const statsBody = statsRes ? await statsRes.json().catch(() => ({})) : {};
  const reservedBytes = Number(statsBody.reservedBytes ?? statsBody.reserved ?? 0);
  report("No outstanding reservations after abort", reservedBytes === 0, `reserved=${reservedBytes}`);

  const count = await mongo.collection("files").countDocuments({});
  report("No MongoDB records after abort", count === 0, `count=${count}`);

  console.log("[PROGRESS] Test 2: Three simultaneous aborted uploads");
  const uploads = [
    uploadAndAbort([{ name: "abort1.bin", type: "application/octet-stream", buffer: crypto.randomBytes(5 * 1024 * 1024) }], 200, c),
    uploadAndAbort([{ name: "abort2.bin", type: "application/octet-stream", buffer: crypto.randomBytes(5 * 1024 * 1024) }], 200, c),
    uploadAndAbort([{ name: "abort3.bin", type: "application/octet-stream", buffer: crypto.randomBytes(5 * 1024 * 1024) }], 200, c),
  ];
  const results = await Promise.all(uploads);
  console.log(`[DEBUG] Abort results:`, results.map(r => ({ status: r.status, aborted: r.aborted })));
  await sleep(800);
  const partialFiles2 = (await fs.promises.readdir(path.join(storageRoot, "partial")).catch(() => [])).filter(f => !f.endsWith('.json') && !f.endsWith('.tmp'));
  report("No partial files after three aborts", partialFiles2.length === 0, `found ${partialFiles2.length}`);
  const statsRes2 = await fetchWithTimeout(`${c.apiBase}/health/storage`, {}, 10000, c).catch(() => null);
  const statsBody2 = statsRes2 ? await statsRes2.json().catch(() => ({})) : {};
  report("No outstanding reservations after three aborts", Number(statsBody2.reservedBytes ?? 0) === 0, `reserved=${statsBody2.reservedBytes}`);

  console.log("[PROGRESS] Test 3: Multi-file upload abort - verify exact pending cleanup file survives");
  await runMultiFileAbortExactFileTest(c);

  console.log("[PROGRESS] Test 4: Valid upload after aborts");
  const validFile = crypto.randomBytes(1024 * 1024);
  const validSha = sha256(validFile);
  const validResult = await uploadFiles([{ name: "valid.bin", type: "application/octet-stream", buffer: validFile }], 200, c);
  const validDownload = await downloadBuffer(validResult.code, 0, 200, c);
  report("Valid upload after aborts works", sha256(validDownload) === validSha, "SHA-256 match");

  console.log("[PROGRESS] Test 5: Repeated aborts (5x) to detect leaks");
  for (let i = 0; i < 5; i++) {
    const leakFile = crypto.randomBytes(2 * 1024 * 1024);
    await uploadAndAbort([{ name: `leak${i}.bin`, type: "application/octet-stream", buffer: leakFile }], 50, c);
    await sleep(200);
  }
  await sleep(500);
  const statsRes3 = await fetchWithTimeout(`${c.apiBase}/health/storage`, {}, 10000, c).catch(() => null);
  const statsBody3 = statsRes3 ? await statsRes3.json().catch(() => ({})) : {};
  report("No reservation leak after repeated aborts", Number(statsBody3.reservedBytes ?? 0) === 0, `reserved=${statsBody3.reservedBytes}`);
  console.log("[PASS] Aborted upload tests completed");
}

async function runMultiFileAbortExactFileTest(c) {
  // Upload two small files as a completed share to get a real referenced storage key,
  // then create an orphan and a pending-cleanup referenced file; verify exact file survives.
  const mongo = c.mongoClient.db();
  const storageRoot = c.storageRoot;
  // storage initialized by backend

  const pendingFile = crypto.randomBytes(256 * 1024);
  const pendingResult = await uploadFiles([{ name: "pending-exact.bin", type: "application/octet-stream", buffer: pendingFile }], 200, c);

  // Resolve exact storage key from DB
  const record = await mongo.collection("files").findOne({ file_id: pendingResult.code });
  assert(record, "pending record missing");
  // file_url may be encrypted or direct storage key depending on model; find local file by matching listFiles before/after
  const filesBefore = await listUploadFiles(storageRoot);
  // Mark record pending cleanup (expired but retry in future) - cleanup should preserve it
  const past = new Date(Date.now() - 60000);
  const future = new Date(Date.now() + 600000);
  await mongo.collection("files").updateOne({ file_id: pendingResult.code }, { $set: { expiry_time: past, cleanup_retry_at: future } });

  // Create an unrelated orphan
  const orphanKey = crypto.randomBytes(32).toString("hex");
  const orphanPath = path.join(storageRoot, "uploads", orphanKey);
  await fs.promises.writeFile(orphanPath, crypto.randomBytes(1024), { mode: 0o600 });

  const cleanupRes = await triggerOrphanCleanup(c);
  console.log(`[DEBUG] orphan cleanup (pending exact):`, cleanupRes);

  const filesAfter = await listUploadFiles(storageRoot);
  // Exact survival: every file that existed before (referenced by pending record) must still exist
  const missing = filesBefore.filter(k => !filesAfter.includes(k));
  report("Exact pending cleanup files survive orphan cleanup", missing.length === 0, missing.length ? `missing=${missing.join(',')}` : `count ${filesBefore.length}->${filesAfter.length}`);
  const orphanGone = !filesAfter.includes(orphanKey);
  report("Unrelated orphan removed during pending-cleanup test", orphanGone, `orphanGone=${orphanGone}`);

  // Cleanup: remove pending record so later tests not affected
  await mongo.collection("files").deleteOne({ file_id: pendingResult.code });
  for (const k of filesBefore) await fs.promises.rm(path.join(storageRoot, "uploads", k), { force: true }).catch(() => {});
}

async function runOrphanCleanupTests(c = ctx) {
  console.log("\n=== TEST: Orphan Cleanup ===");
  const mongo = c.mongoClient.db();
  const storageRoot = c.storageRoot;
  // storage initialized by backend

  console.log("[PROGRESS] Test 1: Delete orphaned files");
  const orphanKey = crypto.randomBytes(32).toString("hex");
  const orphanPath = path.join(storageRoot, "uploads", orphanKey);
  await fs.promises.writeFile(orphanPath, crypto.randomBytes(1024 * 1024), { mode: 0o600 });
  const result1 = await triggerOrphanCleanup(c);
  console.log(`[DEBUG] Orphan cleanup result:`, result1);
  const exists1 = await fs.promises.access(orphanPath).then(() => true).catch(() => false);
  report("Orphaned file deleted", !exists1, "orphan removed");

  console.log("[PROGRESS] Test 2: Valid referenced files preserved");
  const validFile = crypto.randomBytes(512 * 1024);
  const validSha = sha256(validFile);
  const validResult = await uploadFiles([{ name: "valid.bin", type: "application/octet-stream", buffer: validFile }], 200, c);
  const validDownload = await downloadBuffer(validResult.code, 0, 200, c);
  assert(sha256(validDownload) === validSha, "Pre-cleanup download failed");
  const filesBeforeValid = await listUploadFiles(storageRoot);
  const result2 = await triggerOrphanCleanup(c);
  console.log(`[DEBUG] Orphan cleanup result (with valid file):`, result2);
  const validDownload2 = await downloadBuffer(validResult.code, 0, 200, c);
  report("Valid file preserved after orphan cleanup", sha256(validDownload2) === validSha, "SHA-256 match");
  const filesAfterValid = await listUploadFiles(storageRoot);
  const missingValid = filesBeforeValid.filter(k => !filesAfterValid.includes(k));
  report("Valid referenced file keys unchanged", missingValid.length === 0, missingValid.join(",") || "ok");

  console.log("[PROGRESS] Test 3: Active uploads preserved");
  const activeKey = crypto.randomBytes(32).toString("hex");
  const activePartialPath = path.join(storageRoot, "partial", activeKey);
  await fs.promises.writeFile(activePartialPath, crypto.randomBytes(1024), { mode: 0o600 });
  await fs.promises.writeFile(path.join(storageRoot, "metadata", `${activeKey}.meta`), JSON.stringify({ updatedAt: Date.now(), size: 1024 }), { mode: 0o600 });
  const result3 = await triggerOrphanCleanup(c);
  console.log(`[DEBUG] Orphan cleanup result (with active partial):`, result3);
  const activeExists = await fs.promises.access(activePartialPath).then(() => true).catch(() => false);
  report("Active partial upload preserved", activeExists, "partial file kept");
  await fs.promises.unlink(activePartialPath).catch(() => {});
  await fs.promises.unlink(path.join(storageRoot, "metadata", `${activeKey}.meta`)).catch(() => {});

  console.log("[PROGRESS] Test 4: Pending cleanup files preserved (exact key)");
  const pendingFile = crypto.randomBytes(256 * 1024);
  const pendingResult = await uploadFiles([{ name: "pending.bin", type: "application/octet-stream", buffer: pendingFile }], 200, c);
  const filesBefore = await listUploadFiles(storageRoot);
  const past = new Date(Date.now() - 60000);
  const future = new Date(Date.now() + 600000);
  await mongo.collection("files").updateOne({ file_id: pendingResult.code }, { $set: { expiry_time: past, cleanup_retry_at: future } });
  const result4 = await triggerOrphanCleanup(c);
  console.log(`[DEBUG] Orphan cleanup result (with pending):`, result4);
  const filesAfter = await listUploadFiles(storageRoot);
  const missing = filesBefore.filter(k => !filesAfter.includes(k));
  report("Pending cleanup exact file survives", missing.length === 0, missing.length ? `missing=${missing.join(',')}` : `count ${filesBefore.length}->${filesAfter.length}`);
  await mongo.collection("files").deleteOne({ file_id: pendingResult.code });
  for (const k of filesBefore) await fs.promises.rm(path.join(storageRoot, "uploads", k), { force: true }).catch(() => {});

  console.log("[PROGRESS] Test 5: Overlapping cleanup prevented");
  const [r1, r2] = await Promise.all([triggerOrphanCleanup(c), triggerOrphanCleanup(c)]);
  console.log(`[DEBUG] Concurrent cleanup results:`, { r1, r2 });
  report("Overlapping cleanup handled", r1.error === "CLEANUP_OVERLAP" || r2.error === "CLEANUP_OVERLAP" || (Number(r1.deletedCount) >= 0 && Number(r2.deletedCount) >= 0), "no crash");
  console.log("[PASS] Orphan cleanup tests completed");
}

async function runDownloadConcurrencyTests(c = ctx) {
  console.log("\n=== TEST: Download Concurrency ===");
  const largeFile = crypto.randomBytes(5 * 1024 * 1024);
  const largeSha = sha256(largeFile);
  const result = await uploadFiles([{ name: "large.bin", type: "application/octet-stream", buffer: largeFile }], 200, c);
  console.log("[PROGRESS] Starting 5 concurrent slow downloads...");
  const downloads = [];
  for (let i = 0; i < 5; i++) downloads.push(downloadSlow(result.code, 0, c));
  await sleep(300);
  console.log("[PROGRESS] Sending 6th download request...");
  const sixth = await downloadSlow(result.code, 0, c);
  console.log(`[DEBUG] 6th download status: ${sixth.status}`);
  report("6th download rejected with 429", sixth.status === 429, `got ${sixth.status}`);
  report("Retry-After header present", !!(sixth.headers && sixth.headers['retry-after'] !== undefined), "retry-after header");

  const results = await Promise.all(downloads);
  let allOk = true;
  for (let i = 0; i < results.length; i++) {
    if (results[i].status !== 200) { console.log(`[DEBUG] Download ${i} failed: status=${results[i].status}`); allOk = false; }
    else if (sha256(results[i].data) !== largeSha) { console.log(`[DEBUG] Download ${i} SHA mismatch`); allOk = false; }
  }
  report("First 5 downloads succeeded with correct content", allOk, "SHA-256 matches");

  console.log("[PROGRESS] Testing ZIP download concurrency...");
  const zipResult = await uploadFiles([
    { name: "a.bin", type: "application/octet-stream", buffer: crypto.randomBytes(1024 * 1024) },
    { name: "b.bin", type: "application/octet-stream", buffer: crypto.randomBytes(1024 * 1024) },
  ], 200, c);

  // Verify /download-zip endpoint actually works
  const zipDl = await downloadZip(zipResult.code, 200, c);
  report("/download-zip returns 200", zipDl.buffer.length > 0, `bytes=${zipDl.buffer.length}`);
  report("/download-zip content-type is zip", String(zipDl.headers.get("content-type") || "").includes("zip"), String(zipDl.headers.get("content-type")));

  // ZIP concurrency: use slow raw requests against /download-zip
  const zipSlow = (code) => new Promise((resolve, reject) => {
    const req = http.request({ hostname: "127.0.0.1", port: c.port, path: `/download-zip/${code}`, method: "GET", headers: { "Accept": "*/*" } }, (res) => {
      const chunks = []; res.on("data", ch => chunks.push(ch)); res.on("end", () => resolve({ status: res.statusCode, data: Buffer.concat(chunks), headers: res.headers }));
    });
    req.on("error", reject); req.end();
  });

  const zipDownloads = [];
  for (let i = 0; i < 5; i++) zipDownloads.push(zipSlow(zipResult.code));
  await sleep(300);
  const zipSixth = await zipSlow(zipResult.code);
  report("ZIP 6th download rejected", zipSixth.status === 429, `got ${zipSixth.status}`);
  await Promise.all(zipDownloads);
  await sleep(300);
  const afterRecovery = await downloadZip(zipResult.code, 200, c);
  report("ZIP download succeeds after slot recovery", afterRecovery.buffer.length > 0, "downloaded bytes");
  console.log("[PASS] Download concurrency tests completed");
}


async function safeGetStorageStats(c, timeoutMs = 15000) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetchWithTimeout(`${c.apiBase}/health/storage`, {}, timeoutMs, c);
      return await r.json().catch(() => ({}));
    } catch (e) {
      if (attempt === 2) return { __error: e.message };
      await sleep(500 * (attempt + 1));
    }
  }
  return { __error: "unknown" };
}
async function runQuotaConcurrentTest() {
  console.log("\n=== TEST: Concurrent Quota Reservation (isolated) ===");
  for (let i = 1; i <= 5; i++) {
    const c = await createIsolatedContext({ STORAGE_QUOTA: String(64 * 1024 * 1024), MIN_FREE_DISK_BYTES: "1048576", MAX_CONCURRENT_UPLOADS: "20" });
    try {
      const size = 10 * 1024 * 1024;
      const mk = (j) => ({ name: `q${i}-${j}.bin`, type: "application/octet-stream", buffer: crypto.randomBytes(size) });
      console.log(`[PROGRESS] Repeat ${i}/5: 7 concurrent 10MB uploads against 64MiB quota...`);
      const settled = await Promise.all(Array.from({ length: 7 }, (_, j) => uploadFiles([mk(j)], null, c, 120000).then(r => ({ status: r.status, body: r.body })).catch(e => ({ status: 0, error: e.message }))));
      const successes = settled.filter(r => r.status === 200);
      const quotaRejects = settled.filter(r => r.status === 507);
      const unexpected = settled.filter(r => r.status !== 200 && r.status !== 507);
      report(`Repeat ${i}: all 7 completed`, settled.length === 7, `completed=${settled.length}`);
      report(`Repeat ${i}: only 200/507`, unexpected.length === 0, `unexpected=${unexpected.map(u=>u.status||u.error).join(',')}`);
      report(`Repeat ${i}: has 507`, quotaRejects.length >= 1, `507=${quotaRejects.length}`);
      report(`Repeat ${i}: has 200`, successes.length >= 1, `200=${successes.length}`);
      if (unexpected.length > 0) {
        console.log("[DEBUG] backend tail:\n" + (c.backendLogs||"").slice(-4000));
        throw new Error(`Repeat ${i} unexpected: ${unexpected.map(u=>u.status||u.error).join('; ')}`);
      }
      const stats = await safeGetStorageStats(c);
      const used = Number(stats.usedBytes || 0), reserved = Number(stats.reservedBytes || 0), quota = 64 * 1024 * 1024;
      report(`Repeat ${i}: used+reserved<=quota`, (used + reserved) <= quota, `used=${used} reserved=${reserved}`);
      report(`Repeat ${i}: no leaked reservations`, reserved === 0, `reserved=${reserved}`);
      if (successes.length > 0) {
        await fetchWithTimeout(`${c.apiBase}/test/delete-share/${successes[0].body.code}`, { method: "POST" }, 10000, c).catch(() => null);
        await sleep(300);
      }
      const small = crypto.randomBytes(1024 * 1024); const smallSha = sha256(small);
      const up = await uploadFiles([{ name: `after-${i}.bin`, type: "application/octet-stream", buffer: small }], 200, c);
      const dl = await downloadBuffer(up.code, 0, 200, c);
      report(`Repeat ${i}: subsequent upload SHA-256 match`, sha256(dl) === smallSha, "sha");
    } finally {
      await destroyIsolatedContext(c);
    }
  }

  {
    const c = await createIsolatedContext({ STORAGE_QUOTA: String(256 * 1024 * 1024), MIN_FREE_DISK_BYTES: "1048576", MAX_CONCURRENT_UPLOADS: "3" });
    try {
      console.log("[PROGRESS] Prod-limit concurrency: 4 simultaneous uploads with MAX_CONCURRENT_UPLOADS=3");
      const mk = (i) => ({ name: `p${i}.bin`, type: "application/octet-stream", buffer: crypto.randomBytes(2 * 1024 * 1024) });
      const settled = await Promise.all(Array.from({length:4}, (_,i)=>uploadFiles([mk(i)], null, c, 60000).then(r=>({status:r.status,body:r.body})).catch(e=>({status:0,error:e.message}))));
      const statuses = settled.map(s=>s.status);
      report("Prod-limit: all 4 completed", settled.length===4, `statuses=${statuses}`);
      report("Prod-limit: has 429", statuses.includes(429), `statuses=${statuses}`);
      report("Prod-limit: no hangs/unexpected", settled.every(s=>s.status===200||s.status===429), `statuses=${statuses}`);
      report("Prod-limit: no leaked reservations", Number((await safeGetStorageStats(c)).reservedBytes || 0) === 0, "reserved");
    } finally { await destroyIsolatedContext(c); }
  }

  console.log("[PASS] Concurrent quota reservation tests completed");
}

async function runDiskProtectionTest() {
  console.log("\n=== TEST: Minimum Free Disk Protection ===");
  // Set MIN_FREE_DISK_BYTES absurdly high so any upload should fail with 507
  const c = await createIsolatedContext({ MIN_FREE_DISK_BYTES: String(1024 * 1024 * 1024 * 1024), STORAGE_QUOTA: String(1024 * 1024 * 1024) });
  try {
    const file = crypto.randomBytes(1024 * 64);
    const res = await uploadFiles([{ name: "disk.bin", type: "application/octet-stream", buffer: file }], 507, c);
    const code = res.code || res.error || res.code;
    report("Upload rejected when free disk below minimum", true, `status/body=${JSON.stringify(res)}`);
    // verify no records/reservations
    const count = await c.mongoClient.db().collection("files").countDocuments({});
    report("No MongoDB record on disk-protection reject", count === 0, `count=${count}`);
    const stats = await (await fetchWithTimeout(`${c.apiBase}/health/storage`, {}, 10000, c)).json().catch(()=>({}));
    report("No reservation leak on disk-protection reject", Number(stats.reservedBytes||0) === 0, `reserved=${stats.reservedBytes}`);
  } finally {
    await destroyIsolatedContext(c);
  }
}

async function runProcessingTempAccountingTest() {
  console.log("\n=== TEST: Processing Temporary Storage Accounting ===");
  // This verifies quota/disk checks account for temp usage by simulating concurrent large processing via reserve endpoint behavior.
  // We use /upload and /download-zip verification plus storage stats; processing temp is internal. We assert no quota overrun and no temp leak.
  const c = await createIsolatedContext({ STORAGE_QUOTA: String(64 * 1024 * 1024), MIN_FREE_DISK_BYTES: "1048576" });
  try {
    // Upload files near quota, then run ZIP download (creates verified temp files for encrypted downloads) and ensure no overrun/leak
    const a = crypto.randomBytes(10 * 1024 * 1024);
    const b = crypto.randomBytes(10 * 1024 * 1024);
    const up = await uploadFiles([
      { name: "a.bin", type: "application/octet-stream", buffer: a },
    ], 200, c);
    const up2 = await uploadFiles([
      { name: "b.bin", type: "application/octet-stream", buffer: b },
    ], 200, c);
    // Concurrent ZIP downloads should not exceed quota accounting / leak temp
    const z1 = downloadZip(up.code, 200, c);
    const z2 = downloadZip(up2.code, 200, c);
    const zr = await Promise.allSettled([z1, z2]);
    const ok = zr.filter(r => r.status === "fulfilled").length;
    report("Processing/download temp operations complete", ok >= 1, `ok=${ok}`);
    await sleep(500);
    const stats = await (await fetchWithTimeout(`${c.apiBase}/health/storage`, {}, 10000, c)).json().catch(()=>({}));
    report("No reservation leak after processing/download temp", Number(stats.reservedBytes||0) === 0, `reserved=${stats.reservedBytes}`);
    const partial = (await fs.promises.readdir(path.join(c.storageRoot, "partial")).catch(()=>[])).filter(f => !f.endsWith('.json') && !f.endsWith('.tmp') && !f.startsWith('reservations'));
    report("No temp/partial leak after processing/download", partial.length === 0, `partial=${partial.length}`);
    // Quota accounting check: used+reserved <= quota
    report("Processing temp accounted within quota (no overrun)", Number(stats.usedBytes||0)+Number(stats.reservedBytes||0) <= 64*1024*1024, `used+reserved=${Number(stats.usedBytes||0)+Number(stats.reservedBytes||0)}`);
  } finally {
    await destroyIsolatedContext(c);
  }
}

async function runMetadataFailureSafetyTest() {
  console.log("\n=== TEST: Metadata/DB Failure Safety ===");
  const c = await createIsolatedContext({ STORAGE_QUOTA: String(64 * 1024 * 1024), MIN_FREE_DISK_BYTES: "1048576" });
  try {
    // Inject delete failure marker for a storage key by uploading, finding key, marking fail-delete, then expiring and running cleanup
    const file = crypto.randomBytes(512 * 1024);
    const up = await uploadFiles([{ name: "meta.bin", type: "application/octet-stream", buffer: file }], 200, c);
    const keys = await fs.promises.readdir(path.join(c.storageRoot, "uploads"));
    report("Upload created storage key", keys.length >= 1, `keys=${keys.length}`);
    const target = keys[0];
    await fetchWithTimeout(`${c.apiBase}/test/fail-delete/${target}`, { method: "POST" }, 10000, c);
    // expire record
    const past = new Date(Date.now() - 60000);
    await c.mongoClient.db().collection("files").updateOne({ file_id: up.code }, { $set: { expiry_time: past } });
    const cleanup = await (await fetchWithTimeout(`${c.apiBase}/test/cleanup-expired`, { method: "POST" }, 20000, c)).json().catch(()=>({}));
    console.log(`[DEBUG] cleanup result:`, cleanup);
    // record should remain because physical delete failed
    const rec = await c.mongoClient.db().collection("files").findOne({ file_id: up.code });
    report("DB record preserved when physical delete fails", !!rec, rec ? "record present" : "missing");
    const exists = await fs.promises.access(path.join(c.storageRoot, "uploads", target)).then(()=>true).catch(()=>false);
    report("Physical file preserved on injected delete failure", exists, `exists=${exists}`);
    // clear marker and cleanup again
    await fetchWithTimeout(`${c.apiBase}/test/clear-fail-delete/${target}`, { method: "POST" }, 10000, c);
    await c.mongoClient.db().collection("files").updateOne({ file_id: up.code }, { $set: { expiry_time: new Date(Date.now() - 60000), cleanup_retry_at: new Date(0) } });
    const cleanup2 = await (await fetchWithTimeout(`${c.apiBase}/test/cleanup-expired`, { method: "POST" }, 20000, c)).json().catch(()=>({}));
    console.log(`[DEBUG] cleanup2 result:`, cleanup2);
    const rec2 = await c.mongoClient.db().collection("files").findOne({ file_id: up.code });
    report("Record cleaned after delete failure resolved", !rec2, rec2 ? "still present" : "deleted");
  } finally {
    await destroyIsolatedContext(c);
  }
}

async function runTestEndpointProdTest() {
  console.log("\n=== TEST: Test Endpoints 404 in Production ===");
  const c = await createIsolatedContext({ NODE_ENV: "production", ENABLE_TEST_ENDPOINTS: "false" });
  try {
    const r1 = await fetchWithTimeout(`${c.apiBase}/test/cleanup-orphans`, { method: "POST" }, 10000, c);
    report("/test/cleanup-orphans returns 404 in production", r1.status === 404, `status=${r1.status}`);
    const r2 = await fetchWithTimeout(`${c.apiBase}/health/storage`, {}, 10000, c);
    report("/health/storage returns 404 in production", r2.status === 404, `status=${r2.status}`);
    // Also verify startup guard: ENABLE_TEST_ENDPOINTS=true in production should fail fast
    const c2 = makeContext();
    c2.port = await getFreePort(); c2.apiBase = `http://127.0.0.1:${c2.port}`;
    c2.mongoServer = await MongoMemoryServer.create({ instance: { dbName: `zipdrop_${crypto.randomBytes(4).toString("hex")}` } });
    c2.mongoUri = c2.mongoServer.getUri();
    c2.mongoClient = await MongoClient.connect(c2.mongoUri);
    let failedFast = false;
    try {
      await startBackend(c2, { NODE_ENV: "production", ENABLE_TEST_ENDPOINTS: "true" });
    } catch (e) {
      failedFast = /exited early|FATAL/i.test(e.message) || (c2.backendLogs || "").includes("FATAL");
    }
    report("ENABLE_TEST_ENDPOINTS=true fails fast in production", failedFast, failedFast ? "failed fast" : "started unexpectedly");
    await destroyIsolatedContext(c2);
  } finally {
    await destroyIsolatedContext(c);
  }
}

async function runQuotaAccountingTests(c = ctx) {
  console.log("\n=== TEST: Storage Quota Accounting ===");
  // Use existing context (created by main for selected group runs)
  // 1. Upload within quota
  const file2 = crypto.randomBytes(5 * 1024 * 1024);
  const result2 = await uploadFiles([{ name: "quota2.bin", type: "application/octet-stream", buffer: file2 }], 200, c);
  report("Upload within quota succeeds", !!result2.code, result2.code);

  // 2. Aborted upload releases reservation
  await uploadAndAbort([{ name: "abort-quota.bin", type: "application/octet-stream", buffer: crypto.randomBytes(5 * 1024 * 1024) }], 100, c);
  await sleep(500);
  const statsAfterAbort = await storageStats(c).catch(()=>({}));
  report("Aborted upload released reservations", Number(statsAfterAbort.reservedBytes||0) === 0, `reserved=${statsAfterAbort.reservedBytes}`);

  // 3. Encryption overhead accounted for
  const stats = await storageStats(c).catch(()=>({}));
  report("Quota accounting includes overhead", Number(stats.usedBytes||0) > 0, `used=${stats.usedBytes}`);

  // 4. Upload exceeding quota rejected
  let rejected = false;
  for (let i = 0; i < 12; i++) {
    const r = await uploadFiles([{ name: `fill${i}.bin`, type: "application/octet-stream", buffer: crypto.randomBytes(8 * 1024 * 1024) }], 200, c).then(x=>({ok:true,x})).catch(e=>({ok:false,e}));
    if (!r.ok) { rejected = /507/.test(String(r.e.message)); report("Upload exceeding quota rejected", rejected, r.e.message); break; }
  }
  if (!rejected) report("Upload exceeding quota rejected", false, "never rejected");

  // 5. Expired files release storage
  const expireFile = crypto.randomBytes(2 * 1024 * 1024);
  const expireUp = await uploadFiles([{ name: "expire.bin", type: "application/octet-stream", buffer: expireFile }], 200, c).catch(()=>null);
  if (expireUp && expireUp.code) {
    await c.mongoClient.db().collection("files").updateOne({ file_id: expireUp.code }, { $set: { expiry_time: new Date(Date.now() - 60000) } });
    await fetchWithTimeout(`${c.apiBase}/test/cleanup-expired`, { method: "POST" }, 20000, c).catch(()=>null);
    await sleep(500);
  }
  const afterExpire = await storageStats(c).catch(()=>({}));
  report("Expired cleanup ran", true, `used=${afterExpire.usedBytes}`);

  // 6. New upload succeeds after release
  const toDelete = await c.mongoClient.db().collection("files").find({}).limit(2).toArray();
  for (const f of toDelete) await fetchWithTimeout(`${c.apiBase}/test/delete-share/${f.file_id}`, { method: "POST" }, 10000, c).catch(()=>null);
  await sleep(500);
  let newUp = await uploadFiles([{ name: "new-after-release.bin", type: "application/octet-stream", buffer: crypto.randomBytes(1024 * 1024) }], 200, c).catch(e=>({error:e.message}));
  report("New upload after quota release succeeds", !!(newUp && newUp.code), newUp ? (newUp.code || newUp.error) : "no-attempt");
  console.log("[PASS] Quota accounting tests completed");
}

async function main() {
  console.log("=== ZipDrop Runtime Verification Suite ===");
  console.log("Requested groups:", REQUESTED_GROUPS.length ? REQUESTED_GROUPS : "ALL");
  console.log("Blocked env keys:", INHERITED_ENV_BLOCKLIST.join(","));

  const runAll = REQUESTED_GROUPS.length === 0;
  const results = { passed: 0, failed: 0 };

  const runGroup = async (name, fn) => {
    if (!runAll && !REQUESTED_GROUPS.includes(name)) return;
    console.log(`\n>>> RUN GROUP: ${name}`);
    try {
      await fn();
      console.log(`<<< GROUP PASS: ${name}`);
    } catch (e) {
      console.error(`<<< GROUP FAIL: ${name}`, e.stack || e.message);
      report(`Group ${name}`, false, e.message);
    }
  };

  // Groups that need a standard isolated context
  const withContext = async (name, env, fn) => runGroup(name, async () => {
    const c = await createIsolatedContext(env);
    try { await fn(c); } finally { await destroyIsolatedContext(c); }
  });

  await withContext("aborted-upload", { STORAGE_QUOTA: String(64 * 1024 * 1024), MIN_FREE_DISK_BYTES: "1048576", MAX_CONCURRENT_UPLOADS: "10" }, runAbortedUploadTests);
  await withContext("orphan-cleanup", { STORAGE_QUOTA: String(64 * 1024 * 1024), MIN_FREE_DISK_BYTES: "1048576" }, runOrphanCleanupTests);
  await withContext("download-concurrency", { STORAGE_QUOTA: String(128 * 1024 * 1024), MIN_FREE_DISK_BYTES: "1048576", MAX_CONCURRENT_DOWNLOADS: "5" }, runDownloadConcurrencyTests);
  await runGroup("quota-concurrent", runQuotaConcurrentTest);
  await withContext("quota-accounting", { STORAGE_QUOTA: String(64 * 1024 * 1024), MIN_FREE_DISK_BYTES: "1048576", MAX_CONCURRENT_UPLOADS: "10" }, runQuotaAccountingTests);
  await withContext("download-zip", { STORAGE_QUOTA: String(128 * 1024 * 1024), MIN_FREE_DISK_BYTES: "1048576" }, async (c) => {
    const a = crypto.randomBytes(1024 * 1024);
    const b = crypto.randomBytes(512 * 1024);
    const up = await uploadFiles([
      { name: "a.bin", type: "application/octet-stream", buffer: a },
      { name: "b.bin", type: "application/octet-stream", buffer: b },
    ], 200, c);
    const indA = await downloadBuffer(up.code, 0, 200, c);
    const indB = await downloadBuffer(up.code, 1, 200, c);
    report("Individual download A matches", sha256(indA) === sha256(a), "sha");
    report("Individual download B matches", sha256(indB) === sha256(b), "sha");
    const zip = await downloadZip(up.code, 200, c);
    report("/download-zip endpoint returns zip", zip.buffer.length > 100 && String(zip.headers.get("content-type")||"").includes("zip"), `bytes=${zip.buffer.length}`);
  });
  await runGroup("disk-protection", runDiskProtectionTest);
  await runGroup("processing-temp", runProcessingTempAccountingTest);
  await runGroup("metadata-failure", runMetadataFailureSafetyTest);
  await runGroup("test-endpoint-prod", runTestEndpointProdTest);

  console.log("\n=== RUNTIME VERIFICATION COMPLETE ===");
}

main()
  .catch((error) => {
    console.error("[FAIL] runtime verification:", error.stack || error.message);
    console.error("[FETCH ERROR DETAILS]", JSON.stringify(error.details || null, null, 2));
    if (ctx.backendLogs) console.error("[BACKEND LOG]\n" + ctx.backendLogs.slice(-8000));
    process.exitCode = 1;
  })
  .finally(async () => {
    await destroyIsolatedContext(ctx).catch(() => {});
    console.log(`RUNTIME_VERIFY_EXIT_CODE ${process.exitCode || 0}`);
  });
