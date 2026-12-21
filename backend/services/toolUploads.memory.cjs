// Isolated parser benchmark. Never loads server.js or production environment files.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const http = require('node:http'), { fork } = require('node:child_process'), { once } = require('node:events');
const express = require('express'), multer = require('multer');
const { createToolUploads } = require('./toolUploads');
const size = 32 * 1024 * 1024, concurrency = 3;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

if (process.argv[2] === '--worker') {
  (async () => {
    const mode = process.argv[3], root = fs.mkdtempSync(path.join(os.tmpdir(), 'zipdrop-memory-'));
    const app = express(); let peak = { rss: 0, arrayBuffers: 0 }, baseline;
    const sample = () => { const m = process.memoryUsage(); peak.rss = Math.max(peak.rss, m.rss); peak.arrayBuffers = Math.max(peak.arrayBuffers, m.arrayBuffers); };
    const uploads = createToolUploads({
      profiles: { '/test': { fileBytes: size, totalBytes: size, files: 1, fields: 2, fieldBytes: 1024, mode: mode === 'disk' ? 'path' : 'buffer' } },
      maxConcurrent: concurrency, maxBufferedBytes: size * concurrency, timeoutMs: 30000,
      tempManager: { baseDir: root, generateTempWorkDir: () => fs.mkdtempSync(path.join(root, 'work-')) },
      quota: { reserveQuota: async () => 'test', settleUploadReservation: async () => {} },
    });
    const handler = async (_req, res) => { sample(); await sleep(150); res.end('ok'); };
    app.post('/test', mode === 'legacy' ? multer({ storage: multer.memoryStorage(), limits: { fileSize: 1_000_000_000 } }).single('file') : uploads.single('file'), mode === 'legacy' ? handler : uploads.wrap(handler));
    const server = http.createServer(app); await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    baseline = process.memoryUsage(); sample(); const timer = setInterval(sample, 2);
    process.send({ port: server.address().port });
    process.once('message', async () => {
      for (let n = 0; n < 200 && uploads.getState().active; n++) await sleep(10);
      sample(); clearInterval(timer); server.closeAllConnections(); await new Promise(resolve => server.close(resolve));
      const remaining = fs.readdirSync(root); if (remaining.length) throw new Error('Benchmark left temporary files');
      if (!path.resolve(root).startsWith(path.resolve(os.tmpdir()) + path.sep)) throw new Error('Unexpected temp path');
      fs.rmSync(root, { recursive: true, force: true });
      process.send({ mode, bytes: size * concurrency, baseline: { rss: baseline.rss, arrayBuffers: baseline.arrayBuffers }, peak, increase: { rss: peak.rss - baseline.rss, arrayBuffers: peak.arrayBuffers - baseline.arrayBuffers } });
      process.disconnect();
    });
  })().catch(error => { console.error(error); process.exitCode = 1; });
} else {
  const upload = async port => {
    const prefix = Buffer.from('--bench\r\nContent-Disposition: form-data; name="file"; filename="fixture.bin"\r\n\r\n'), suffix = Buffer.from('\r\n--bench--\r\n');
    const req = http.request({ hostname: '127.0.0.1', port, path: '/test', method: 'POST', headers: { 'content-type': 'multipart/form-data; boundary=bench', 'content-length': size + prefix.length + suffix.length } });
    const result = new Promise((resolve, reject) => { req.once('response', res => { res.resume(); res.once('end', () => res.statusCode === 200 ? resolve() : reject(new Error('Upload status ' + res.statusCode))); }); req.once('error', reject); });
    req.write(prefix); const chunk = Buffer.alloc(64 * 1024, 65);
    for (let left = size; left > 0; left -= chunk.length) if (!req.write(chunk.subarray(0, Math.min(left, chunk.length)))) await once(req, 'drain');
    req.end(suffix); await result;
  };
  (async () => {
    const results = [];
    for (const mode of ['legacy', 'disk', 'bounded-buffer']) {
      const child = fork(__filename, ['--worker', mode], { windowsHide: true, stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
      const [ready] = await once(child, 'message'); await Promise.all(Array.from({ length: concurrency }, () => upload(ready.port)));
      const done = once(child, 'message'); child.send('done'); const [metrics] = await done; const exit = await once(child, 'exit'); if (exit[0] !== 0) throw new Error('Benchmark worker failed');
      results.push(metrics);
    }
    console.log(JSON.stringify({ concurrency, perUploadBytes: size, results }, null, 2));
  })().catch(error => { console.error(error); process.exitCode = 1; });
}
