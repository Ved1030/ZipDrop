const assert = require("node:assert/strict");
const { execFile, spawn } = require("node:child_process");
const { randomBytes } = require("node:crypto");
const { mkdtemp, realpath, rm, statfs } = require("node:fs/promises");
const http = require("node:http");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const { once } = require("node:events");
const { Readable } = require("node:stream");
const { readZip } = require("./vps-integration-lib");
const { isShareCode, isExistingShareCode, randomShareCode, MAX_SHARE_BYTES } = require("../backend/services/sharePolicy");

// Inject fixture records over the private IPC channel in the isolated test process.
// Shares still run through the real routes, encryption and local storage code.
const testEntry = `
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const filename = process.argv[1];
const target = new Module(filename, module);
target.filename = filename;
target.paths = Module._nodeModulePaths(path.dirname(filename));
target._compile(fs.readFileSync(filename, "utf8") + \`
  process.on("message", async ({ from, to, expired }) => {
    try {
      const row = await store.findOne({ file_id: from });
      if (!row) throw new Error("Missing fixture");
      await store.deleteOne({ file_id: from });
      await store.save({ ...row, file_id: to, expiry_time: expired ? new Date(Date.now()-1000) : row.expiry_time });
      process.send({ ok: true });
    } catch { process.send({ ok: false }); }
  });
\`, filename);
`;

function multipart(sizes) {
  const boundary = "zipdrop-test-boundary";
  const block = Buffer.alloc(1024 * 1024, 97);
  const headers = sizes.map((_, i) => Buffer.from(
    `--${boundary}\r\nContent-Disposition: form-data; name="files"; filename="file-${i}.txt"\r\nContent-Type: text/plain\r\n\r\n`,
  ));
  const end = Buffer.from(`--${boundary}--\r\n`);
  const newline = Buffer.from("\r\n");
  return {
    headers: {
      "Content-Type": `multipart/form-data; boundary=${boundary}`,
      "Content-Length": sizes.reduce((sum, size, index) => sum + size + headers[index].length + 2, end.length),
    },
    body: Readable.from((function* () {
      for (const [index, size] of sizes.entries()) {
        yield headers[index];
        for (let offset = 0; offset < size; offset += block.length) {
          yield block.subarray(0, Math.min(size - offset, block.length));
        }
        yield newline;
      }
      yield end;
    })()),
  };
}

async function backend(test) {
  const socket = net.createServer().listen(0, "127.0.0.1");
  await once(socket, "listening");
  const port = socket.address().port;
  await new Promise(resolve => socket.close(resolve));
  const parent = await realpath(os.tmpdir());
  const root = await mkdtemp(path.join(parent, "zipdrop-share-verification-"));
  assert.equal(path.dirname(root), parent);
  const allowedReserve = 5_000_000_000;
  const localSpace = await statfs(parent, { bigint:true });
  const blockedReserve = String(localSpace.bavail * localSpace.bsize + 1_000_000n);
  const server = spawn(process.execPath, ["-e", testEntry, path.resolve(__dirname, "../backend/server.js")], {
    cwd: root,
    env: { ...process.env, NODE_ENV: "test", REQUIRE_DURABLE_STORE: "false", MONGO_URI: "",
      ENABLE_TEST_ENDPOINTS: "true", PORT: String(port), STORAGE_ROOT: path.join(root, "storage"),
      DOTENV_CONFIG_PATH: path.join(root, ".env"),
      ENCRYPTION_MASTER_KEY: test === "no-key" ? "" : randomBytes(32).toString("base64"),
      MIN_FREE_DISK_BYTES: test === "disk-guard" ? blockedReserve : String(allowedReserve),
      STORAGE_QUOTA: "5000000000", MAX_FILE_SIZE: String(MAX_SHARE_BYTES),
      CLEANUP_INTERVAL: "300000", TEST_FORCED_CODES: "abcd,AB12,AB12,CD34" },
    stdio: ["ignore", "pipe", "pipe", "ipc"],
  });
  const exited = once(server, "exit");
  let logs = "";
  server.stdout.on("data", chunk => { logs = (logs + chunk).slice(-12000); });
  server.stderr.on("data", chunk => { logs = (logs + chunk).slice(-12000); });
  const base = `http://127.0.0.1:${port}`;
  const upload = sizes => fetch(base + "/api/upload", { method: "POST", duplex: "half", ...multipart(sizes), signal: AbortSignal.timeout(180000) });
  const remove = async code => assert.equal((await fetch(base + "/test/delete-share/" + code, { method: "POST" })).status, 200);
  const shareText = () => fetch(base + "/api/share-text", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: "ok" }),
  });
  const fixtureRequest = path => fetch(base + path, { headers: { "X-Forwarded-For": "127.0.0.2" } });
  const fixture = async (from,to,expired=false) => {
    const reply = once(server, "message");
    server.send({ from, to, expired });
    assert.equal((await reply)[0].ok, true);
  };
  try {
    for (let attempt = 0; attempt < 100 && !logs.includes("Server running on port"); attempt++) {
      if (server.exitCode !== null) throw new Error("Test backend exited");
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    assert.equal((await fetch(base + "/health")).status, 200);
    if (test === "no-key") {
      const share = await shareText();
      assert.equal(share.status, 500);
      assert.equal((await share.json()).code, "MASTER_KEY_MISSING");
      const file = await upload([2]);
      assert.equal(file.status, 500);
      assert.equal((await file.json()).code, "MASTER_KEY_MISSING");
      console.log("PASS missing master key keeps both share types encrypted and returns an explicit error");
      return;
    }
    if (test === "disk-guard") {
      const file = await upload([2]);
      assert.equal(file.status, 507);
      assert.equal((await file.json()).code, "DISK_SPACE_ERROR");
      const text = await shareText();
      assert.equal(text.status, 200);
      const { code } = await text.json();
      assert.ok(isShareCode(code));
      const received = await fetch(base + "/api/receive/" + code);
      assert.deepEqual(await received.json(), { type: "text", text: "ok" });
      await remove(code);
      console.log("PASS file disk reserve still enforced; inline text round trips below the file reserve");
      return;
    }
    const active = [];
    for (const count of [1, 10, 11, 25, 100]) {
      const uploadResponse = await upload(Array.from({ length: count }, (_, i) => i + 1));
      assert.equal(uploadResponse.status, 200, await uploadResponse.clone().text());
      const { code } = await uploadResponse.json();
      assert.ok(isShareCode(code) && !active.includes(code));
      active.push(code);
      const receive = await fetch(base + "/api/receive/" + code);
      assert.equal(receive.status, 200);
      assert.equal((await receive.json()).files.length, count);
      const archive = await fetch(base + "/api/download-zip/" + code);
      assert.equal(archive.status, 200);
      const entries = readZip(Buffer.from(await archive.arrayBuffer()));
      assert.equal(entries.size, count);
      for (let i = 0; i < count; i++) assert.deepEqual(entries.get(`file-${i}.txt`), Buffer.alloc(i + 1, 97));
      console.log(`PASS upload, receive and ZIP byte comparison: ${count} files (${code})`);
    }
    assert.deepEqual(active.slice(0, 2), ["AB12", "CD34"]);
    for (const invalid of ["AB%201", "AB12%0A", "AB!", "AB123"]) {
      assert.equal((await fixtureRequest("/api/receive/" + invalid)).status, 400, invalid);
    }
    console.log("PASS uppercase validation and forced active-code collision");
    const created = await shareText();
    assert.equal(created.status, 200);
    const { code: textCode } = await created.json();
    assert.ok(isShareCode(textCode));
    assert.deepEqual(await (await fixtureRequest("/api/receive/" + textCode)).json(), { type: "text", text: "ok" });
    await fixture(textCode,"aB7x");
    assert.deepEqual(await (await fixtureRequest("/api/receive/aB7x")).json(), { type: "text", text: "ok" });
    assert.equal((await fixtureRequest("/api/receive/AB7X")).status, 404);
    await fixture(active.shift(),"z9Fa");
    const orphanScan = await fetch(base + "/test/cleanup-orphans", { method: "POST" });
    assert.equal((await orphanScan.json()).skipped, "DURABLE_STORE_UNAVAILABLE");
    assert.equal((await fixtureRequest("/api/receive/z9Fa")).status, 200);
    const download = await fixtureRequest("/api/download/z9Fa/0");
    assert.equal(download.status, 200);
    assert.deepEqual(Buffer.from(await download.arrayBuffer()), Buffer.from("a"));
    const archive = await fixtureRequest("/api/download-zip/z9Fa");
    assert.equal(archive.status, 200);
    assert.deepEqual(readZip(Buffer.from(await archive.arrayBuffer())).get("file-0.txt"), Buffer.from("a"));
    await fixture("aB7x","aB7x",true);
    await fixture("z9Fa","z9Fa",true);
    assert.equal((await fixtureRequest("/api/receive/aB7x")).status, 410);
    assert.equal((await fixtureRequest("/api/download/z9Fa/0")).status, 410);
    const cleanup = await fetch(base + "/test/cleanup-expired", { method: "POST" });
    assert.equal(cleanup.status, 200);
    assert.equal((await fixtureRequest("/api/receive/aB7x")).status, 404);
    console.log("PASS text, exact-case legacy receiving/downloads, expiry and expired-share cleanup");
    for (const code of active) await remove(code);
    for (const total of [MAX_SHARE_BYTES - 1, MAX_SHARE_BYTES, MAX_SHARE_BYTES + 1]) {
      const response = await upload([500_000_000, total - 500_000_000]);
      assert.equal(response.status, total > MAX_SHARE_BYTES ? 413 : 200, await response.clone().text());
      const body = await response.json();
      if (response.ok) {
        assert.equal(body.files.reduce((sum, file) => sum + file.file_size, 0), total);
        await remove(body.code);
      }
      console.log(`PASS streamed ${total} file bytes: HTTP ${response.status}`);
    }
    const storageStats = () => fetch(base + "/health/storage").then(response => response.json());
    const interrupted = multipart([50_000_000]);
    const client = http.request(base + "/api/upload", { method: "POST", headers: interrupted.headers });
    client.on("error", () => {});
    const prefix = interrupted.body[Symbol.asyncIterator]();
    client.write((await prefix.next()).value);
    client.write((await prefix.next()).value);
    let stats;
    for (let i = 0; i < 40; i++) {
      stats = await storageStats();
      if (stats.reservedBytes > 0) break;
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    assert.ok(stats.reservedBytes > 0, "Upload never acquired a storage reservation");
    client.destroy();
    await prefix.return();
    for (let i = 0; i < 40; i++) {
      stats = await storageStats();
      if (stats.reservedBytes === 0 && stats.usedBytes === 0) break;
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    assert.equal(stats.usedBytes, 0);
    assert.equal(stats.reservedBytes, 0);
    console.log("PASS cancelled upload released storage and reservation");
    console.log("Storage after cleanup:", JSON.stringify(stats));
  } catch (error) {
    console.error(logs);
    throw error;
  } finally {
    if (server.exitCode === null) {
      if (process.platform === "win32") {
        await new Promise(resolve => execFile("taskkill.exe", ["/PID", String(server.pid), "/T", "/F"], resolve));
      } else server.kill();
    }
    await exited;
    await rm(root, { recursive: true, force: true, maxRetries: 4 });
  }
}

async function main() {
  const codes = Array.from({ length: 2000 }, randomShareCode);
  assert.ok(codes.every(isShareCode) && new Set(codes).size > 1900);
  assert.ok(isExistingShareCode("aB7x") && !isShareCode("aB7x"));
  for (const invalid of ["AB CD", "AB!D", "ABCD\n", " ABCD", 1234, null]) assert.equal(isExistingShareCode(invalid), false);
  await backend("disk-guard");
  await backend("no-key");
  if (!process.argv.includes("--storage-only")) await backend("round-trip");
}

main().catch(error => { console.error(error); process.exitCode = 1; });
