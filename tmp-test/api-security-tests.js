const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { MongoMemoryServer } = require(path.join(process.cwd(), 'backend', 'node_modules', 'mongodb-memory-server'));
const { MongoClient } = require(path.join(process.cwd(), 'backend', 'node_modules', 'mongodb'));
const { decrypt } = require(path.join(process.cwd(), 'backend', 'services', 'encryption.js'));
const { fileMetadataUrlAad } = require(path.join(process.cwd(), 'backend', 'services', 'aad.js'));

const root = process.cwd();
const outDir = path.join(root, 'tmp-test', 'api-artifacts');
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

const masterKey = crypto.randomBytes(32).toString('base64');
process.env.ENCRYPTION_MASTER_KEY = masterKey;
const results = [];
const children = [];

async function main() {
  const mongo = await MongoMemoryServer.create();
  const mongoUri = mongo.getUri('zipdrop-api-tests');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');

async function waitForHealth(port, timeoutMs = 60000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/health`);
      if (res.ok) return;
    } catch {}
    await sleep(250);
  }
  throw new Error(`health timeout on ${port}`);
}

async function stopChild(child) {
  if (!child || child.exitCode !== null) return;
  if (process.platform === 'win32') {
    spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  } else {
    child.kill('SIGTERM');
  }
  await Promise.race([
    new Promise((r) => child.once('exit', r)),
    sleep(2000),
  ]);
}

async function startBackend(name, { port, storage, overrides = {} }) {
  fs.mkdirSync(storage, { recursive: true });
  const env = {
    ...process.env,
    PORT: String(port),
    MONGO_URI: mongoUri,
    NODE_ENV: 'test',
    REQUIRE_DURABLE_STORE: 'true',
    STORAGE_ROOT: storage,
    ENCRYPTION_MASTER_KEY: masterKey,
    MAX_FILE_SIZE: '1000000000',
    STORAGE_QUOTA: '100000000000',
    MIN_FREE_DISK_BYTES: '1000000',
    SHARE_EXPIRY_MS: '900000',
    CLEANUP_INTERVAL: '30000',
    MAX_CONCURRENT_UPLOADS: '3',
    MAX_CONCURRENT_DOWNLOADS: '5',
    MAX_CONCURRENT_PROCESSING_JOBS: '2',
    ...overrides,
  };
  const child = spawn(process.execPath, ['server.js'], { cwd: path.join(root, 'backend'), env, stdio: ['ignore', 'pipe', 'pipe'] });
  child.testLogs = [];
  children.push(child);
  child.stdout.on('data', (d) => child.testLogs.push(`[stdout] ${d}`));
  child.stderr.on('data', (d) => child.testLogs.push(`[stderr] ${d}`));
  try {
    await waitForHealth(port);
  } catch (error) {
    throw new Error(`${error.message}\n${child.testLogs.join('')}`);
  }
  return child;
}

function formFor(files) {
  const form = new FormData();
  for (const file of files) form.append('files', new Blob([file.content]), file.name);
  return form;
}

async function upload(base, files) {
  const response = await fetch(`${base}/api/upload`, { method: 'POST', body: formFor(files) });
  const data = await response.json().catch(() => ({}));
  return { response, data };
}

async function downloadBuffer(base, code, index = 0) {
  const response = await fetch(`${base}/api/download/${code}/${index}`);
  const buffer = Buffer.from(await response.arrayBuffer());
  return { response, buffer };
}

async function receive(base, code) {
  const response = await fetch(`${base}/api/receive/${code}`);
  const data = await response.json().catch(() => ({}));
  return { response, data };
}

async function getRecord(code) {
  const client = new MongoClient(mongoUri);
  try {
    await client.connect();
    return await client.db().collection('files').findOne({ file_id: code });
  } finally {
    await client.close();
  }
}

async function updateRecord(code, update) {
  const client = new MongoClient(mongoUri);
  try {
    await client.connect();
    return await client.db().collection('files').updateOne({ file_id: code }, update);
  } finally {
    await client.close();
  }
}

async function recordExists(code) {
  return Boolean(await getRecord(code));
}

async function storageKeyFor(code, index = 0) {
  const rec = await getRecord(code);
  assert.ok(rec, `record ${code} missing`);
  const entry = rec.files[index];
  const aad = fileMetadataUrlAad(rec.internal_id, entry.aad_version || 1);
  const key = await decrypt(Buffer.from(entry.enc_file_url, 'base64'), aad);
  return key.toString('utf8');
}

async function check(name, fn) {
  try {
    const detail = await fn() || '';
    results.push(['PASS', name, String(detail)]);
    console.log(`PASS\t${name}\t${detail || ''}`);
  } catch (error) {
    results.push(['FAIL', name, error.message]);
    console.log(`FAIL\t${name}\t${error.message}`);
  }
}

try {
  const collisionStorage = path.join(outDir, 'collision');
  const collisionBase = 'http://127.0.0.1:5051';
  await startBackend('collision', { port: 5051, storage: collisionStorage, overrides: { TEST_FORCED_CODES: 'COLL,COLL,NEWX' } });

  await check('duplicate-code collision preserves original and uses a different new code', async () => {
    const original = Buffer.from('original-collision-content');
    const replacement = Buffer.from('different-collision-content');
    const first = await upload(collisionBase, [{ name: 'original.txt', content: original }]);
    assert.equal(first.response.status, 200);
    assert.equal(first.data.code, 'COLL');
    const second = await upload(collisionBase, [{ name: 'replacement.txt', content: replacement }]);
    assert.equal(second.response.status, 200);
    assert.equal(second.data.code, 'NEWX');
    const firstDownload = await downloadBuffer(collisionBase, 'COLL');
    const secondDownload = await downloadBuffer(collisionBase, 'NEWX');
    assert.equal(firstDownload.response.status, 200);
    assert.equal(secondDownload.response.status, 200);
    assert.equal(sha256(firstDownload.buffer), sha256(original));
    assert.equal(sha256(secondDownload.buffer), sha256(replacement));
    return `COLL=${sha256(firstDownload.buffer).slice(0, 12)} NEWX=${sha256(secondDownload.buffer).slice(0, 12)}`;
  });

  await check('ciphertext tampering fails authentication and releases no plaintext', async () => {
    const plaintext = Buffer.from('authenticated-content');
    const uploaded = await upload(collisionBase, [{ name: 'auth.txt', content: plaintext }]);
    assert.equal(uploaded.response.status, 200);
    const code = uploaded.data.code;
    const key = await storageKeyFor(code);
    const filePath = path.join(collisionStorage, 'uploads', key);
    const encrypted = fs.readFileSync(filePath);
    const version = encrypted[0];
    const nonceLen = encrypted.readUInt32BE(1);
    const cipherLen = encrypted.readUInt32BE(5);
    const wrappedLen = encrypted.readUInt32BE(9);
    const keyIdLen = encrypted.readUInt16BE(13);
    assert.equal(version, 1);
    const authTagOffset = 15 + keyIdLen + nonceLen + cipherLen;
    encrypted[authTagOffset] ^= 0xff;
    fs.writeFileSync(filePath, encrypted);
    const result = await downloadBuffer(collisionBase, code);
    assert.ok(result.response.status >= 400, `tampered download status ${result.response.status}`);
    assert.notEqual(result.buffer.toString('utf8'), plaintext.toString('utf8'));
    return `status=${result.response.status}`;
  });

  await check('AAD/metadata tampering fails authentication', async () => {
    const plaintext = Buffer.from('aad-content');
    const uploaded = await upload(collisionBase, [{ name: 'aad.txt', content: plaintext }]);
    assert.equal(uploaded.response.status, 200);
    const code = uploaded.data.code;
    await updateRecord(code, { $set: { internal_id: crypto.randomBytes(16).toString('hex') } });
    const result = await downloadBuffer(collisionBase, code);
    assert.ok(result.response.status >= 400, `AAD-tampered download status ${result.response.status}`);
    assert.notEqual(result.buffer.toString('utf8'), plaintext.toString('utf8'));
    return `status=${result.response.status}`;
  });

  await check('API prefix normalization handles /api and accidental /api/api', async () => {
    const one = await fetch(`${collisionBase}/api/health`);
    const two = await fetch(`${collisionBase}/api/api/health`);
    const three = await receive(`${collisionBase}/api/api`, 'ZZZZ');
    assert.equal(one.status, 200);
    assert.equal(two.status, 200);
    assert.equal(three.response.status, 410);
    return 'health=200,200 double-prefix receive=410';
  });

  const quotaStorage = path.join(outDir, 'quota');
  const quotaBase = 'http://127.0.0.1:5052';
  await startBackend('quota', { port: 5052, storage: quotaStorage, overrides: { STORAGE_QUOTA: '1000', MIN_FREE_DISK_BYTES: '0' } });
  await check('storage quota rejection returns 507 with Retry-After', async () => {
    const result = await upload(quotaBase, [{ name: 'too-big.txt', content: Buffer.alloc(30000, 7) }]);
    assert.equal(result.response.status, 507);
    assert.ok(result.response.headers.get('retry-after'));
    assert.match(result.data.error || '', /disk space|quota/i);
    const journalPath = path.join(quotaStorage, 'metadata', 'reservations.json');
    const journal = JSON.parse(fs.readFileSync(journalPath, 'utf8'));
    assert.equal(Object.keys(journal).length || 0, 0);
    return `status=507 code=${result.data.code}`;
  });

  const freeStorage = path.join(outDir, 'min-free');
  const freeBase = 'http://127.0.0.1:5053';
  await startBackend('min-free', { port: 5053, storage: freeStorage, overrides: { MIN_FREE_DISK_BYTES: '1000000000000000' } });
  await check('minimum free disk rejection returns 507', async () => {
    const result = await upload(freeBase, [{ name: 'small.txt', content: Buffer.from('small') }]);
    assert.equal(result.response.status, 507);
    assert.ok(result.response.headers.get('retry-after'));
    return `status=507 code=${result.data.code}`;
  });

  const concurrencyStorage = path.join(outDir, 'concurrency');
  const concurrencyBase = 'http://127.0.0.1:5054';
  await startBackend('concurrency', { port: 5054, storage: concurrencyStorage, overrides: {
    MAX_CONCURRENT_UPLOADS: '1',
    MAX_CONCURRENT_PROCESSING_JOBS: '1',
    CODE_ACCESS_PER_IP_LIMIT: '2',
    CODE_ACCESS_GLOBAL_LIMIT: '100',
  } });

  await check('upload concurrency limit returns 429 under overlapping requests', async () => {
    const big = Buffer.alloc(8 * 1024 * 1024, 3);
    const requests = Array.from({ length: 12 }, (_, i) => upload(concurrencyBase, [{ name: `big-${i}.bin`, content: big }]));
    const responses = await Promise.all(requests);
    const statuses = responses.map((r) => r.response.status);
    assert.ok(statuses.includes(429), `statuses=${statuses.join(',')}`);
    assert.ok(statuses.includes(200), `statuses=${statuses.join(',')}`);
    return `statuses=${statuses.join(',')}`;
  });

  await check('processing concurrency limit returns 429 under overlapping jobs', async () => {
    const pdf = Buffer.from('%PDF-1.4\n' + 'A'.repeat(1024 * 1024) + '\n%%EOF\n');
    const requests = Array.from({ length: 12 }, () => {
      const form = new FormData();
      form.append('file', new Blob([pdf], { type: 'application/pdf' }), 'dummy.pdf');
      return fetch(`${concurrencyBase}/api/convert-pdf-to-docx`, { method: 'POST', body: form });
    });
    const responses = await Promise.all(requests);
    const statuses = responses.map((r) => r.status);
    assert.ok(statuses.includes(429), `statuses=${statuses.join(',')}`);
    await Promise.all(responses.map((r) => r.arrayBuffer().catch(() => {})));
    return `statuses=${statuses.join(',')}`;
  });

  await check('code access limiter returns 429 with Retry-After after threshold', async () => {
    const responses = [];
    for (let i = 0; i < 5; i++) responses.push(await fetch(`${concurrencyBase}/api/receive/AAAA`));
    const statuses = responses.map((r) => r.status);
    assert.ok(statuses.includes(429), `statuses=${statuses.join(',')}`);
    const limited = responses.find((r) => r.status === 429);
    assert.ok(limited.headers.get('retry-after'));
    return `statuses=${statuses.join(',')}`;
  });

  const expiryStorage = path.join(outDir, 'expiry');
  const expiryBase = 'http://127.0.0.1:5055';
  await startBackend('expiry', { port: 5055, storage: expiryStorage, overrides: { SHARE_EXPIRY_MS: '1500', CLEANUP_INTERVAL: '200' } });

  await check('expired code rejects new requests and cleanup removes DB + physical file', async () => {
    const uploaded = await upload(expiryBase, [{ name: 'expire.txt', content: Buffer.from('expires') }]);
    assert.equal(uploaded.response.status, 200);
    const code = uploaded.data.code;
    const key = await storageKeyFor(code);
    await sleep(3000);
    const result = await receive(expiryBase, code);
    assert.equal(result.response.status, 410);
    assert.equal(await recordExists(code), false);
    assert.equal(fs.existsSync(path.join(expiryStorage, 'uploads', key)), false);
    return `code=${code} removed`;
  });

  await check('failed physical deletion defers DB delete and retries after marker removal', async () => {
    const uploaded = await upload(expiryBase, [{ name: 'retry.txt', content: Buffer.from('retry') }]);
    assert.equal(uploaded.response.status, 200);
    const code = uploaded.data.code;
    const key = await storageKeyFor(code);
    const marker = path.join(expiryStorage, 'metadata', `fail-delete-${key}`);
    fs.writeFileSync(marker, '');
    await sleep(3000);
    let rec = await getRecord(code);
    assert.ok(rec, 'record should remain after failed physical delete');
    assert.equal(rec.cleanup_last_error, 'PHYSICAL_DELETE_FAILED');
    fs.rmSync(marker, { force: true });
    await sleep(1500);
    assert.equal(await recordExists(code), false);
    return `code=${code} deferred then removed`;
  });

  await check('metadata resolution failure defers DB delete', async () => {
    const uploaded = await upload(expiryBase, [{ name: 'bad-meta.txt', content: Buffer.from('bad meta') }]);
    assert.equal(uploaded.response.status, 200);
    const code = uploaded.data.code;
    await updateRecord(code, { $set: { 'files.0.enc_file_url': 'not-base64!!!' } });
    await sleep(3000);
    const rec = await getRecord(code);
    assert.ok(rec, 'record should remain after metadata failure');
    assert.equal(rec.cleanup_last_error, 'METADATA_UNAVAILABLE');
    return `code=${code} deferred METADATA_UNAVAILABLE`;
  });

  const restartStorage = path.join(outDir, 'restart');
  fs.mkdirSync(path.join(restartStorage, 'metadata'), { recursive: true });
  fs.mkdirSync(path.join(restartStorage, 'partial'), { recursive: true });
  const staleKey = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(path.join(restartStorage, 'partial', staleKey), Buffer.alloc(1024, 9));
  fs.writeFileSync(path.join(restartStorage, 'metadata', 'reservations.json'), JSON.stringify({
    stale: { bytes: 1024, createdAt: 0, storageKey: staleKey, purpose: 'upload' },
  }));
  const restartBase = 'http://127.0.0.1:5057';
  await startBackend('restart', { port: 5057, storage: restartStorage });
  await check('restart recovers stale quota reservations and removes abandoned partial', async () => {
    const journal = JSON.parse(fs.readFileSync(path.join(restartStorage, 'metadata', 'reservations.json'), 'utf8'));
    assert.equal(Object.keys(journal).length || 0, 0);
    assert.equal(fs.existsSync(path.join(restartStorage, 'partial', staleKey)), false);
    const uploaded = await upload(restartBase, [{ name: 'after-restart.txt', content: Buffer.from('ok') }]);
    assert.equal(uploaded.response.status, 200);
    return `journal empty, stale partial removed, new code=${uploaded.data.code}`;
  });
} catch (error) {
  results.push(['FAIL', 'test harness', error.stack || error.message]);
  console.log('FAIL\ttest harness\t' + (error.stack || error.message));
  for (const child of children) console.log((child.testLogs || []).join(''));
} finally {
  for (const child of children) await stopChild(child);
  await mongo.stop();
  const failures = results.filter((r) => r[0] === 'FAIL').length;
  console.log(`\nAPI_TESTS_SUMMARY total=${results.length} passed=${results.length - failures} failed=${failures}`);
  if (failures > 0) process.exitCode = 1;
}
}

main();
