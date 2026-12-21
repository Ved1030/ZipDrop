// This test process uses only an isolated temporary storage root and test key.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const crypto = require('node:crypto'), http = require('node:http');
const { spawnSync } = require('node:child_process');
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zipdrop-upload-integration-'));
process.env.STORAGE_ROOT = root; process.env.MIN_FREE_DISK_BYTES = '0'; process.env.STORAGE_QUOTA = String(128 * 1024 * 1024);
process.env.ENCRYPTION_MASTER_KEY = crypto.randomBytes(32).toString('base64');
const express = require('express');
const storage = require('./localStorage');
const { createToolUploads } = require('./toolUploads');
const { secureTempManager } = require('./secureTemp');
const { encrypt, decrypt } = require('./encryption');
const python = path.join(__dirname, '../.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
const modules = fs.existsSync(python) ? spawnSync(python, ['-c', 'import PIL,pypdf,pikepdf'], { windowsHide: true }).status === 0 : false;
let server, port, uploads;
const start = async () => {
  if (server) return;
  // Prepare the real storage layout without starting its production cleanup timer.
  for (const name of ['uploads', 'partial', 'metadata', 'temp']) fs.mkdirSync(path.join(root, name), { recursive: true, mode: 0o700 });
  uploads = createToolUploads({ mergeFileCount: 10 });
  const app = express();
  app.post('/convert/png-to-jpg', uploads.single('file'), uploads.wrap(async (req, res) => {
    const { ImageToImageConverter } = require('../converters/image-to-image');
    res.type('image/jpeg').send(await new ImageToImageConverter().convert({ inputBuffer: req.file.buffer, inputFormat: 'png', outputFormat: 'jpg' }));
  }));
  app.post('/compress/png', uploads.single('file'), uploads.wrap(async (req, res) => {
    const { PNGCompressor } = require('../compression/PNGCompressor');
    const result = await new PNGCompressor().compress({ inputBuffer: req.file.buffer, inputFormat: 'png', options: { mode: 'lossless' } }); res.type('image/png').send(result.buffer);
  }));
  require('../pdf-security')(app, () => python, uploads);
  app.use('/editor/import', require('../routes/editorImport')(uploads));
  const { StreamingUploadHandler } = require('./streamingUpload');
  const shares = new StreamingUploadHandler({ maxFileSize: 1024, maxTotalSize: 16384 });
  app.post('/share-fixture', async (req, res) => {
    const result = await shares.handle(req, res, 'phase01-share');
    for (const file of result.files) {
      const plain = await decrypt(await fs.promises.readFile(storage.getStoragePath(file.storageKey)), file.associatedData);
      assert.equal(plain.toString(), file.originalName.startsWith('folder/') ? 'nested-content' : 'zip-content');
      await storage.deleteFile(file.storageKey);
    }
    res.json({ count: result.files.length, names: result.files.map(f => f.originalName) });
  });
  app.use((error, _req, res, _next) => res.status(500).json({ error: error.message }));
  server = http.createServer(app); await new Promise(resolve => server.listen(0, '127.0.0.1', resolve)); port = server.address().port;
};
const send = (route, files, fields = []) => new Promise((resolve, reject) => {
  const body = [];
  for (const [name, value] of fields) body.push(Buffer.from(`--integration\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`));
  for (const f of files) body.push(Buffer.from(`--integration\r\nContent-Disposition: form-data; name="${f.field || 'file'}"; filename="${f.name}"\r\nContent-Type: ${f.mime}\r\n\r\n`), f.bytes, Buffer.from('\r\n'));
  body.push(Buffer.from('--integration--\r\n'));
  const req = http.request({ hostname: '127.0.0.1', port, path: route, method: 'POST', headers: { 'content-type': 'multipart/form-data; boundary=integration' } }, res => {
    const chunks = []; res.on('data', c => chunks.push(c)); res.on('end', () => resolve({ status: res.statusCode, bytes: Buffer.concat(chunks), headers: res.headers }));
  }); req.on('error', reject); req.end(Buffer.concat(body));
});
const makeFixtures = () => {
  const result = spawnSync(python, ['-c', 'from PIL import Image;from pypdf import PdfWriter;import sys;Image.new("RGB",(32,24),(20,150,140)).save(sys.argv[1]);p=PdfWriter();p.add_blank_page(72,72);p.write(sys.argv[2])', path.join(root, 'image.png'), path.join(root, 'input.pdf')], { windowsHide: true });
  assert.equal(result.status, 0);
};
test('actual image conversion and compression accept the bounded Buffer adapter', { skip: !modules }, async () => {
  await start(); makeFixtures();
  const bytes = fs.readFileSync(path.join(root, 'image.png'));
  for (const [route, signature] of [['/convert/png-to-jpg', [255, 216, 255]], ['/compress/png', [137, 80, 78, 71]]]) {
    const result = await send(route, [{ name: 'image.png', mime: 'image/png', bytes }]); assert.equal(result.status, 200, result.bytes.toString()); assert.deepEqual([...result.bytes.subarray(0, signature.length)], signature);
  }
});
test('actual Protect/Unlock workers accept disk files and preserve password compatibility', { skip: !modules }, async () => {
  await start(); makeFixtures(); const bytes = fs.readFileSync(path.join(root, 'input.pdf'));
  const protectedPdf = await send('/pdf/protect', [{ name: 'input.pdf', mime: 'application/pdf', bytes }], [['options', JSON.stringify({ mode: 'open', password: 'test-only-password', confirmation: 'test-only-password', revision: 6, blocks: [] })]]);
  assert.equal(protectedPdf.status, 200, protectedPdf.bytes.toString()); assert.equal(protectedPdf.headers['cache-control'], 'no-store');
  const unlocked = await send('/pdf/unlock', [{ name: 'protected.pdf', mime: 'application/pdf', bytes: protectedPdf.bytes }], [['options', JSON.stringify({ mode: 'unlock', password: 'test-only-password' })]]);
  assert.equal(unlocked.status, 200, unlocked.bytes.toString()); assert.equal(unlocked.bytes.subarray(0, 5).toString(), '%PDF-');
});
test('actual editor import/export adapters use disk paths with LibreOffice when installed', async t => {
  await start();
  const lo = require('../converters/libreoffice'); if (!lo.detectLibreOffice().executable) return t.skip('LibreOffice unavailable');
  const imported = await send('/editor/import/docx', [{ name: 'sample.rtf', mime: 'application/rtf', bytes: Buffer.from('{\\rtf1\\ansi Upload protection fixture}') }]);
  assert.equal(imported.status, 200, imported.bytes.toString()); assert.equal(imported.bytes.subarray(0, 2).toString(), 'PK');
  const exported = await send('/editor/import/export', [{ name: 'sample.docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', bytes: imported.bytes }], [['format', 'pdf']]);
  assert.equal(exported.status, 200, exported.bytes.toString()); assert.equal(exported.bytes.subarray(0, 5).toString(), '%PDF-');
});
test('existing streaming sharing supports more than ten files, folders and opaque ZIP bytes; text round trips', async () => {
  await start();
  const files = Array.from({ length: 12 }, (_, i) => ({ field: 'files', name: i ? `folder/file-${i}.txt` : 'original.zip', mime: i ? 'text/plain' : 'application/zip', bytes: Buffer.from(i ? 'nested-content' : 'zip-content') }));
  const result = await send('/share-fixture', files); assert.equal(result.status, 200); const parsed = JSON.parse(result.bytes); assert.equal(parsed.count, 12); assert.equal(parsed.names[1], 'folder/file-1.txt');
  const text = Buffer.from('Two characters and Unicode: नमस्ते'); assert.deepEqual(await decrypt(await encrypt(text, 'text-fixture'), 'text-fixture'), text);
});
after(async () => {
  if (server) { for (let n = 0; n < 100 && uploads.getState().active; n++) await new Promise(resolve => setTimeout(resolve, 10)); assert.equal(uploads.getState().active, 0); server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
  assert.deepEqual(fs.readdirSync(secureTempManager.baseDir), []);
  if (!path.resolve(root).startsWith(path.resolve(os.tmpdir()) + path.sep)) throw new Error('Invalid test root'); fs.rmSync(root, { recursive: true, force: true });
});
