const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const { Readable, Writable } = require('node:stream');
const express = require('express');
const { createToolUploads } = require('./toolUploads');
const { buildUploadPolicies } = require('./uploadPolicies');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const digest = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

function multipart(files, fields = []) {
  const boundary = 'zipdrop-test-boundary';
  const parts = [];
  for (const [name, value] of fields) parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`));
  for (const file of files) parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${file.field || 'file'}"; filename="${file.name || 'file.bin'}"\r\nContent-Type: ${file.type || 'application/octet-stream'}\r\n\r\n`), file.bytes, Buffer.from('\r\n'));
  parts.push(Buffer.from(`--${boundary}--\r\n`));
  return { body: Buffer.concat(parts), type: `multipart/form-data; boundary=${boundary}` };
}
function send(port, route, payload, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ hostname: '127.0.0.1', port, path: route, method: 'POST', headers: { 'content-type': payload.type, ...headers } }, res => {
      let body = ''; res.on('data', b => body += b); res.on('end', () => resolve({ status: res.statusCode, body, headers: res.headers }));
    });
    req.on('error', reject); req.end(payload.body);
  });
}
async function fixture(profiles, options = {}, handler) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zipdrop-upload-test-'));
  const reservations = new Map(); let outstanding = 0;
  const quota = { MAX_CONCURRENT_UPLOADS: 3, UPLOAD_TIMEOUT: 1000, TEMP_FILE_MAX_AGE: 3600000,
    async reserveQuota(bytes) { if (options.quotaFail) throw Object.assign(new Error('quota'), { code: 'STORAGE_QUOTA_EXCEEDED' }); const id = crypto.randomUUID(); reservations.set(id, bytes); outstanding += bytes; return id; },
    async settleUploadReservation(id) { outstanding -= reservations.get(id) || 0; reservations.delete(id); },
  };
  const tempManager = { baseDir: root, generateTempWorkDir: () => fs.mkdtempSync(path.join(root, 'work-')) };
  const uploads = createToolUploads({ profiles, quota, tempManager, ...options });
  const app = express();
  app.use((req, _res, next) => { if (req.headers['x-test-length']) req.headers['content-length'] = req.headers['x-test-length']; next(); });
  for (const [route, p] of Object.entries(profiles)) {
    app.post(route, p.files > 1 ? uploads.array('files', p.files) : uploads.single('file'), uploads.wrap(handler || (async (req, res) => {
      const files = req.files || (req.file ? [req.file] : []);
      const result = [];
      for (const file of files) result.push({ size: file.size, name: file.originalname, type: file.mimetype, buffer: Boolean(file.buffer), hash: digest(file.buffer || await fs.promises.readFile(file.path)) });
      res.json({ files: result, fields: req.body });
    })));
  }
  app.use((e, _req, res, _next) => res.status(e.status || 500).json({ error: e.message }));
  const server = http.createServer(app); await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  return { root, uploads, server, port: server.address().port, reservations,
    async clean() {
      for (let n = 0; n < 100 && uploads.getState().active; n++) await sleep(10);
      assert.equal(uploads.getState().active, 0); assert.equal(uploads.getState().buffered, 0);
      assert.equal(outstanding, 0); assert.equal(reservations.size, 0); assert.deepEqual(fs.readdirSync(root), []);
    },
    async close() { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); assert.ok(path.resolve(root).startsWith(path.resolve(os.tmpdir()) + path.sep)); fs.rmSync(root, { recursive: true, force: true }); },
  };
}
const small = (extra = {}) => ({ fileBytes: 1024, files: 1, totalBytes: 1024, mode: 'buffer', fields: 2, fieldBytes: 64, ...extra });

test('all 42 production upload policies preserve ingestion bytes, names, MIME, fields and native-path mode', async () => {
  const profiles = buildUploadPolicies({ maxFileSize: 1_000_000_000, mergeFileCount: 10 });
  assert.equal(Object.keys(profiles).length, 42);
  const f = await fixture(profiles);
  try {
    for (const [route, p] of Object.entries(profiles)) {
      const bytes = Buffer.from('upload fixture\0with exact bytes'), payload = multipart([{ field: p.files > 1 ? 'files' : 'file', bytes, name: 'original.zip', type: 'application/zip' }], [['options', '{}']]);
      const result = await send(f.port, route, payload);
      assert.equal(result.status, 200, route); const file = JSON.parse(result.body).files[0];
      assert.equal(file.hash, digest(bytes)); assert.equal(file.name, 'original.zip'); assert.equal(file.type, 'application/zip'); assert.equal(file.buffer, p.mode === 'buffer');
      await f.clean();
    }
  } finally { await f.close(); }
});

test('exact byte ceiling accepted; +1, chunked and misleading lengths reject with 413', async () => {
  const f = await fixture({ '/test': small() });
  try {
    assert.equal((await send(f.port, '/test', multipart([{ bytes: Buffer.alloc(1024) }]))).status, 200); await f.clean();
    for (const headers of [{}, { 'x-test-length': '1' }]) {
      assert.equal((await send(f.port, '/test', multipart([{ bytes: Buffer.alloc(1025) }]), headers)).status, 413); await f.clean();
    }
    const response = await send(f.port, '/test', multipart([]), { 'content-length': '9999999' });
    assert.equal(response.status, 413); await f.clean();
  } finally { await f.close(); }
});

test('reject an oversized file before the sender finishes the request body', async () => {
  const f = await fixture({ '/test': small() });
  try {
    const status = await new Promise((resolve, reject) => {
      const req = http.request({ hostname: '127.0.0.1', port: f.port, path: '/test', method: 'POST', headers: { 'content-type': 'multipart/form-data; boundary=early' } }, res => { res.resume(); res.on('end', () => { req.destroy(); resolve(res.statusCode); }); });
      req.on('error', e => { if (e.code !== 'ECONNRESET') reject(e); });
      req.write('--early\r\nContent-Disposition: form-data; name="file"; filename="large.bin"\r\n\r\n'); req.write(Buffer.alloc(2048));
      // Deliberately do not send the terminating boundary or end the request.
    });
    assert.equal(status, 413); await f.clean();
  } finally { await f.close(); }
});

test('aggregate bytes, file count, multipart fields and malformed bodies are bounded and cleaned', async () => {
  const f = await fixture({ '/test': small({ files: 2, totalBytes: 1500 }) });
  try {
    const ordered = [{ field: 'files', name: 'first.pdf', bytes: Buffer.alloc(600, 1) }, { field: 'files', name: 'second.pdf', bytes: Buffer.alloc(700, 2) }];
    const valid = await send(f.port, '/test', multipart(ordered)); assert.equal(valid.status, 200);
    assert.deepEqual(JSON.parse(valid.body).files.map(file => [file.name, file.hash]), ordered.map(file => [file.name, digest(file.bytes)])); await f.clean();
    const files = n => Array.from({ length: n }, () => ({ field: 'files', bytes: Buffer.alloc(800) }));
    assert.equal((await send(f.port, '/test', multipart(files(2)))).status, 413); await f.clean();
    assert.equal((await send(f.port, '/test', multipart(files(3)))).status, 413); await f.clean();
    assert.equal((await send(f.port, '/test', multipart([], [['option', 'x'.repeat(65)]]))).status, 413); await f.clean();
    assert.equal((await send(f.port, '/test', multipart([], [['a', '1'], ['b', '2'], ['c', '3']]))).status, 413); await f.clean();
    assert.equal((await send(f.port, '/test', { type: 'multipart/form-data; boundary=missing', body: Buffer.from('broken') })).status, 400); await f.clean();
  } finally { await f.close(); }
});

test('timeout, interrupted uploads, quota failure and handler failure release temp files and slots', async () => {
  const f = await fixture({ '/test': small() }, { timeoutMs: 50 });
  try {
    const status = await new Promise(resolve => {
      const req = http.request({ hostname: '127.0.0.1', port: f.port, path: '/test', method: 'POST', headers: { 'content-type': 'multipart/form-data; boundary=slow' } }, res => { res.resume(); res.on('end', () => resolve(res.statusCode)); });
      req.on('error', () => {}); req.write('--slow\r\nContent-Disposition: form-data; name="file"; filename="slow"\r\n\r\n123');
    });
    assert.equal(status, 408); await f.clean();
    await new Promise(resolve => {
      const req = http.request({ hostname: '127.0.0.1', port: f.port, path: '/test', method: 'POST', headers: { 'content-type': 'multipart/form-data; boundary=abort' } });
      req.on('error', () => {}); req.write('--abort\r\nContent-Disposition: form-data; name="file"; filename="abort"\r\n\r\n123'); setTimeout(() => { req.destroy(); resolve(); }, 15);
    }); await sleep(30); await f.clean();
  } finally { await f.close(); }
  const q = await fixture({ '/test': small() }, { quotaFail: true });
  try { assert.equal((await send(q.port, '/test', multipart([{ bytes: Buffer.alloc(10) }]))).status, 507); await q.clean(); } finally { await q.close(); }
  const e = await fixture({ '/test': small() }, {}, async () => { throw new Error('processor failed'); });
  try { assert.equal((await send(e.port, '/test', multipart([{ bytes: Buffer.alloc(10) }]))).status, 500); await e.clean(); } finally { await e.close(); }
});

test('simultaneous uploads and materialized inputs cannot exceed admission budgets', async () => {
  let release; const gate = new Promise(resolve => release = resolve); let started; const begun = new Promise(resolve => started = resolve);
  const f = await fixture({ '/test': small() }, { maxConcurrent: 1 }, async (_req, res) => { started(); await gate; if (!res.destroyed) res.end('ok'); });
  try {
    const first = send(f.port, '/test', multipart([{ bytes: Buffer.alloc(100) }])); await begun;
    assert.equal((await send(f.port, '/test', multipart([{ bytes: Buffer.alloc(100) }]))).status, 503);
    assert.equal(f.uploads.getState().active, 1); release(); assert.equal((await first).status, 200); await f.clean();
  } finally { release(); await f.close(); }
  const m = await fixture({ '/test': small() }, { maxBufferedBytes: 100 });
  try { assert.equal((await send(m.port, '/test', multipart([{ bytes: Buffer.alloc(101) }]))).status, 503); await m.clean(); } finally { await m.close(); }
});

test('streamed resend format remains readable by the established decrypt function, with backpressure', async () => {
  const previous = process.env.ENCRYPTION_MASTER_KEY; process.env.ENCRYPTION_MASTER_KEY = crypto.randomBytes(32).toString('base64');
  try {
    const { encryptStream, decrypt } = require('./encryption');
    for (const original of [Buffer.alloc(0), Buffer.alloc(256 * 1024, 71)]) {
      const chunks = []; let peakQueued = 0;
      const output = new Writable({ highWaterMark: 1, write(chunk, _encoding, cb) { peakQueued = Math.max(peakQueued, this.writableLength); chunks.push(Buffer.from(chunk)); setImmediate(cb); } });
      const input = Readable.from((async function* () { for (let i = 0; i < original.length; i += 4096) yield original.subarray(i, i + 4096); })());
      await encryptStream(input, output, 'resend-fixture', original.length); output.end();
      assert.deepEqual(await decrypt(Buffer.concat(chunks), 'resend-fixture'), original);
      assert.ok(peakQueued <= 4096);
    }
  } finally { if (previous === undefined) delete process.env.ENCRYPTION_MASTER_KEY; else process.env.ENCRYPTION_MASTER_KEY = previous; }
});

test('disconnect during processing holds the upload lease until the handler settles', async () => {
  let release, started;
  const gate = new Promise(resolve => release = resolve), begun = new Promise(resolve => started = resolve);
  const f = await fixture({ '/test': small() }, { maxConcurrent: 1 }, async (req, _res) => { started(); await gate; assert.equal(req.uploadSignal.aborted, true); });
  try {
    const payload = multipart([{ bytes: Buffer.alloc(300) }]);
    const req = http.request({ hostname: '127.0.0.1', port: f.port, path: '/test', method: 'POST', headers: { 'content-type': payload.type } });
    req.on('error', () => {}); req.end(payload.body); await begun; req.destroy(); await sleep(20);
    assert.equal(f.uploads.getState().active, 1); assert.equal(f.uploads.getState().buffered, 300);
    assert.equal((await send(f.port, '/test', multipart([{ bytes: Buffer.alloc(10) }]))).status, 503);
    release(); await f.clean();
  } finally { release(); await f.close(); }
});

test('all memory upload routes are covered and wrapped; sharing routes and constants are untouched', () => {
  const server = fs.readFileSync(path.join(__dirname, '../server.js'), 'utf8');
  const policies = buildUploadPolicies({ maxFileSize: 1_000_000_000, mergeFileCount: 10 });
  for (const match of server.matchAll(/app.post\("([^"]+)", upload\.(single|array)\([^\n]+/g)) { assert.ok(policies[match[1]], match[1]); assert.ok(match[0].includes('upload.wrap(')); }
  assert.ok(!server.includes('multer.memoryStorage'));
  assert.ok(server.includes('maxTotalSize: MAX_SHARE_BYTES')); assert.ok(!policies['/upload']); assert.ok(!policies['/share-text']); assert.ok(!policies['/p2p/session']);
  const share = require('./sharePolicy'); assert.equal(share.MAX_SHARE_BYTES, 1_000_000_000);
  for (let i = 0; i < 100; i++) assert.match(share.randomShareCode(), /^[A-Z0-9]{4}$/);
  assert.ok(server.includes('process.env.SHARE_EXPIRY_MS || "900000"'));
});

test('pending response delivery cannot recycle an input-buffer lease prematurely', async () => {
  let finishResponse = () => {};
  const f = await fixture({ '/test': small() }, { maxConcurrent: 1 }, async (_req, res) => {
    res.write(Buffer.alloc(300));
    finishResponse = () => res.end();
  });
  try {
    const payload = multipart([{ bytes: Buffer.alloc(300) }]);
    const response = await new Promise((resolve, reject) => {
      const req = http.request({ hostname: '127.0.0.1', port: f.port, path: '/test', method: 'POST', headers: { 'content-type': payload.type } }, resolve);
      req.on('error', reject); req.end(payload.body);
    });
    await sleep(25); assert.equal(f.uploads.getState().active, 1); assert.equal(f.uploads.getState().buffered, 300);
    assert.equal((await send(f.port, '/test', multipart([{ bytes: Buffer.alloc(10) }]))).status, 503);
    finishResponse();
    await new Promise(resolve => { response.on('end', resolve); response.resume(); }); await f.clean();
  } finally { finishResponse(); await f.close(); }
});
