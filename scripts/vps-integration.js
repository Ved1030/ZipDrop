#!/usr/bin/env node
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const {
  parseArgs,
  assertSafeApiUrl,
  assert,
  report,
  sleep,
  randomHex,
  docker,
  TempWorkspace,
  request,
} = require("./vps-integration-lib");
const { TESTS } = require("./vps-integration-tests");

const HELP = `ZipDrop VPS integration tests

Usage:
  node scripts/vps-integration.js --launch
  node scripts/vps-integration.js --api-url http://127.0.0.1:18080 --storage-dir /tmp/.../storage

Options:
  --api-url <url>          Target API URL (env: API_URL / API_BASE / STAGING_API_URL)
  --quota-api-url <url>    Backend configured with a small STORAGE_QUOTA
  --disk-api-url <url>     Backend configured with a high MIN_FREE_DISK_BYTES
  --expiry-api-url <url>   Backend configured with a short SHARE_EXPIRY_MS
  --allow-production       Required if targeting api.getzipdrop.com, www.getzipdrop.com or getzipdrop.com
  --launch                 Provision temporary Docker containers on Linux
  --backend-dir <path>     Backend source directory (default: ../backend)
  --out-dir <path>         Temp-only artifact root (default: os.tmpdir())
  --storage-dir <path>     Host path of the backend storage mount
  --restart-container <n>  Container to restart for restart-recovery
  --master-key <base64>    Synthetic 32-byte key (generated when omitted)
  --port <port>            Host port for --launch (default: 18080)
  --test <name>            Run a named test (repeatable)
  --skip <name>            Skip a named test (repeatable)
  --max-uploads <n>        Upload concurrency limit to probe (default: 3)
  --max-downloads <n>      Download concurrency limit to probe (default: 5)
  --processing-limit <n>   Processing concurrency limit to probe (default: 2)
  --timeout-ms <n>         Per-transfer timeout (default: 900000)
  --help                   Show this help

Tests: ${TESTS.map((test) => test.name).join(", ")}
`;

async function waitFor(url, label, attempts = 120) {
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const response = await request(url, "/health", { timeoutMs: 3000 }).catch(() => null);
    if (response && response.ok) return;
    await sleep(500);
  }
  throw new Error(`${label} did not become healthy at ${url}`);
}

async function waitForMongo(containerName) {
  for (let attempt = 0; attempt < 120; attempt++) {
    const result = await docker(
      ["exec", containerName, "mongosh", "--quiet", "--eval", "db.adminCommand({ ping: 1 }).ok"],
      { allowFailure: true, timeoutMs: 10000 }
    );
    if (result.code === 0 && result.stdout.includes("1")) return;
    await sleep(500);
  }
  throw new Error("MongoDB container did not become ready");
}

async function launchEnvironment(config, workspace, masterKey) {
  const backendDir = path.resolve(config.backendDir || path.join(__dirname, "..", "backend"));
  assert(fs.existsSync(path.join(backendDir, "server.js")), `Backend source not found at ${backendDir}`);
  assert(fs.existsSync(path.join(backendDir, "node_modules")), `backend/node_modules not found at ${backendDir}`);
  const dockerVersion = await docker(["version", "--format", "{{.Server.Version}}"], { allowFailure: true });
  assert(dockerVersion.code === 0, "--launch requires a reachable Docker daemon on Linux");

  const suffix = randomHex(4);
  const network = `zipdrop-it-${suffix}-net`;
  const mongoName = `zipdrop-it-${suffix}-mongo`;
  const names = {
    main: `zipdrop-it-${suffix}-main`,
    quota: `zipdrop-it-${suffix}-quota`,
    disk: `zipdrop-it-${suffix}-disk`,
    expiry: `zipdrop-it-${suffix}-expiry`,
  };
  const created = [];
  try {
    const mongoData = await workspace.subdir("mongo");
    const storageMain = await workspace.subdir("storage-main");
    const storageQuota = await workspace.subdir("storage-quota");
    const storageDisk = await workspace.subdir("storage-disk");
    const storageExpiry = await workspace.subdir("storage-expiry");

    await docker(["network", "create", network]);
    await docker([
      "run",
      "-d",
      "--name",
      mongoName,
      "--network",
      network,
      "-v",
      `${mongoData}:/data/db`,
      config.mongoImage,
    ]);
    created.push(mongoName);
    await waitForMongo(mongoName);

    const startBackend = async ({ name, port, storage, quotaBytes, minFreeDiskBytes, expiryMs, database }) => {
      assert(port > 1024 && port < 65535, `Invalid host port ${port}`);
      const args = [
        "run",
        "-d",
        "--name",
        name,
        "--network",
        network,
        "-w",
        "/app",
        "-v",
        `${backendDir}:/app:ro`,
        "-v",
        `${storage}:/var/lib/zipdrop/storage`,
        "-p",
        `${port}:5000`,
        "-e",
        `MONGO_URI=mongodb://${mongoName}:27017/${database}`,
        "-e",
        `ENCRYPTION_MASTER_KEY=${masterKey}`,
        "-e",
        "STORAGE_ROOT=/var/lib/zipdrop/storage",
        "-e",
        "MAX_FILE_SIZE=1000000000",
        "-e",
        `STORAGE_QUOTA=${quotaBytes}`,
        "-e",
        `MIN_FREE_DISK_BYTES=${minFreeDiskBytes}`,
        "-e",
        `MAX_CONCURRENT_UPLOADS=${config.maxUploads}`,
        "-e",
        `MAX_CONCURRENT_DOWNLOADS=${config.maxDownloads}`,
        "-e",
        `MAX_CONCURRENT_PROCESSING_JOBS=${config.processingLimit}`,
        "-e",
        `SHARE_EXPIRY_MS=${expiryMs}`,
        "-e",
        `CLEANUP_INTERVAL=${config.cleanupIntervalMs}`,
        "-e",
        "PORT=5000",
        config.nodeImage,
        "node",
        "server.js",
      ];
      await docker(args);
      created.push(name);
      const url = `http://127.0.0.1:${port}`;
      await waitFor(url, name);
      return url;
    };

    const api = await startBackend({
      name: names.main,
      port: config.port,
      storage: storageMain,
      quotaBytes: config.quotaBytes,
      minFreeDiskBytes: config.minFreeDiskBytes,
      expiryMs: config.shareExpiryMs,
      database: "zipdrop_it",
    });
    const quotaApi = await startBackend({
      name: names.quota,
      port: config.port + 1,
      storage: storageQuota,
      quotaBytes: 64 * 1024 * 1024,
      minFreeDiskBytes: 0,
      expiryMs: config.shareExpiryMs,
      database: "zipdrop_quota",
    });
    const diskApi = await startBackend({
      name: names.disk,
      port: config.port + 2,
      storage: storageDisk,
      quotaBytes: 8 * 1000 * 1000 * 1000,
      minFreeDiskBytes: Number.MAX_SAFE_INTEGER,
      expiryMs: config.shareExpiryMs,
      database: "zipdrop_disk",
    });
    const expiryApi = await startBackend({
      name: names.expiry,
      port: config.port + 3,
      storage: storageExpiry,
      quotaBytes: config.quotaBytes,
      minFreeDiskBytes: config.minFreeDiskBytes,
      expiryMs: 3000,
      database: "zipdrop_expiry",
    });

    return {
      api,
      quotaApi,
      diskApi,
      expiryApi,
      storageDir: storageMain,
      restart: async () => {
        await docker(["restart", names.main], { timeoutMs: 60000 });
      },
      cleanup: async () => {
        for (const name of [...created].reverse()) {
          await docker(["rm", "-f", name], { allowFailure: true, timeoutMs: 30000 });
        }
        await docker(["network", "rm", network], { allowFailure: true, timeoutMs: 30000 });
      },
    };
  } catch (error) {
    for (const name of [...created].reverse()) {
      await docker(["rm", "-f", name], { allowFailure: true, timeoutMs: 30000 });
    }
    await docker(["network", "rm", network], { allowFailure: true, timeoutMs: 30000 });
    throw error;
  }
}

async function main() {
  const config = parseArgs();
  if (config.help) {
    process.stdout.write(HELP);
    return;
  }

  const validate = (value, label, required) => {
    if (!value && config.launch && !required) return undefined;
    return assertSafeApiUrl(value, config.allowProduction, label);
  };
  const api = validate(config.apiUrl, "API_URL", !config.launch);
  const quotaApi = validate(config.quotaApiUrl, "QUOTA_API_URL", !config.launch);
  const diskApi = validate(config.diskApiUrl, "DISK_API_URL", !config.launch);
  const expiryApi = validate(config.expiryApiUrl, "EXPIRY_API_URL", !config.launch);
  if (config.allowProduction) {
    console.log("[WARN] --allow-production is active; confirm this is an authorized disposable test target");
  }

  const selected = config.tests.length ? config.tests : TESTS.map((test) => test.name);
  for (const name of selected) {
    assert(TESTS.some((test) => test.name === name), `Unknown test: ${name}`);
  }
  const tests = TESTS.filter((test) => selected.includes(test.name) && !config.skip.has(test.name));
  assert(tests.length > 0, "No tests selected");

  const masterKey = config.masterKey || crypto.randomBytes(32).toString("base64");
  assert(Buffer.from(masterKey, "base64").length === 32, "Synthetic master key must decode to 32 bytes");

  const workspace = await TempWorkspace.create(config.outDir);
  let environment = null;
  try {
    if (config.launch) {
      environment = await launchEnvironment(config, workspace, masterKey);
    }

    const storageDir = environment ? environment.storageDir : config.storageDir;
    if (storageDir) {
      assert(fs.existsSync(storageDir), `Storage directory does not exist: ${storageDir}`);
    }
    const restart = environment
      ? environment.restart
      : config.restartContainer
        ? async () => {
            await docker(["restart", config.restartContainer], { timeoutMs: 60000 });
          }
        : undefined;

    console.log(`Artifacts: ${workspace.dir}`);
    console.log(`API: ${environment ? environment.api : api}`);
    console.log(`Tests: ${tests.map((test) => test.name).join(", ")}`);

    let passed = 0;
    let failed = 0;
    for (const test of tests) {
      const started = Date.now();
      const ctx = {
        api: environment ? environment.api : api,
        quotaApi: environment ? environment.quotaApi : quotaApi,
        diskApi: environment ? environment.diskApi : diskApi,
        expiryApi: environment ? environment.expiryApi : expiryApi,
        storageDir,
        masterKey,
        config,
        restart,
        progress(message) {
          console.log(`  ${message}`);
        },
      };
      try {
        const detail = await test.run(ctx);
        passed++;
        report(test.name, true, `${detail} (${Date.now() - started}ms)`);
      } catch (error) {
        failed++;
        report(test.name, false, `${error.message} (${Date.now() - started}ms)`);
      }
    }
    console.log(`Summary: ${passed} passed, ${failed} failed`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    if (environment && environment.cleanup) await environment.cleanup();
    await workspace.cleanup();
  }
}

main().catch((error) => {
  console.error(`[ERROR] ${error.message}`);
  process.exitCode = 1;
});
