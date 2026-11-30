const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { chromium } = require(path.join(process.cwd(), 'frontend', 'node_modules', 'playwright'));
const JSZip = require(path.join(process.cwd(), 'frontend', 'node_modules', 'jszip'));
const { MongoMemoryServer } = require(path.join(process.cwd(), 'backend', 'node_modules', 'mongodb-memory-server'));

const root = process.cwd();
const outDir = path.join(root, 'tmp-test', 'browser-artifacts');
fs.mkdirSync(outDir, { recursive: true });
const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForUrl(url, timeoutMs = 90000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.status < 500) return res.status;
    } catch {}
    await sleep(500);
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function minimalPdf(size = 512) {
  const head = Buffer.from('%PDF-1.4\nZipDrop browser test\n');
  const body = Buffer.alloc(size - head.length - 12, 0x41);
  return Buffer.concat([head, body, Buffer.from('\n%%EOF\n')]);
}

async function fillCode(page, code) {
  assert.match(code, /^[A-Za-z0-9]{4}$/, `invalid generated code: ${code}`);
  for (let i = 0; i < 4; i++) await page.locator(`#receive-digit-${i}`).fill(code[i]);
}

async function getCode(page) {
  const text = (await page.locator('.code-display').first().innerText()).replace(/\s/g, '');
  assert.match(text, /^[A-Za-z0-9]{4}$/, `invalid displayed code: ${text}`);
  return text;
}

async function assertNoForbiddenUi(page, label) {
  const body = (await page.locator('body').innerText()).toLowerCase();
  const forbidden = [
    'decryption secret', 'secure sharing link', 'secure link', 'qr code',
    'e2ee', 'end-to-end', 'for tools', 'decrypt manually', '4-digit', '48-hour',
  ];
  for (const term of forbidden) {
    assert.ok(!body.includes(term), `${label}: forbidden UI text "${term}"`);
  }
}

async function receiveCode(browser, apiBase, code, label) {
  const context = await browser.newContext({ acceptDownloads: true });
  const page = await context.newPage();
  const consoleErrors = [];
  page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(`${label}: ${msg.text()}`); });
  page.on('pageerror', (err) => consoleErrors.push(`${label} pageerror: ${err.message}`));
  await page.goto('http://127.0.0.1:3010/', { waitUntil: 'networkidle' });
  await assertNoForbiddenUi(page, label);
  await fillCode(page, code);
  await page.locator('#btn-receive').click();
  await page.locator('body').getByText(/file|text/i).first().waitFor({ timeout: 20000 });
  return { context, page, consoleErrors };
}

async function main() {
  const mongo = await MongoMemoryServer.create();
  const storage = path.join(outDir, 'storage');
  fs.rmSync(storage, { recursive: true, force: true });
  fs.mkdirSync(storage, { recursive: true });
  const env = {
    ...process.env,
    PORT: '5056',
    MONGO_URI: mongo.getUri('zipdrop-browser-test'),
    NODE_ENV: 'test',
    REQUIRE_DURABLE_STORE: 'true',
    STORAGE_ROOT: storage,
    ENCRYPTION_MASTER_KEY: crypto.randomBytes(32).toString('base64'),
    MAX_FILE_SIZE: '1000000000',
    STORAGE_QUOTA: '100000000000',
    MIN_FREE_DISK_BYTES: '1000000',
    SHARE_EXPIRY_MS: '900000',
    CLEANUP_INTERVAL: '30000',
    MAX_CONCURRENT_UPLOADS: '3',
    MAX_CONCURRENT_DOWNLOADS: '5',
  };
  const backend = spawn(process.execPath, ['server.js'], { cwd: path.join(root, 'backend'), env, stdio: ['ignore', 'pipe', 'pipe'] });
  const backendLog = [];
  backend.stdout.on('data', (d) => backendLog.push(`[backend] ${d}`));
  backend.stderr.on('data', (d) => backendLog.push(`[backend-err] ${d}`));

  const frontend = spawn(process.execPath, [path.join(root, 'frontend', 'node_modules', 'next', 'dist', 'bin', 'next'), 'dev', '-p', '3010'], {
    cwd: path.join(root, 'frontend'),
    env: { ...process.env, NEXT_PUBLIC_API_URL: 'http://127.0.0.1:5056' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const frontendLog = [];
  frontend.stdout.on('data', (d) => frontendLog.push(`[frontend] ${d}`));
  frontend.stderr.on('data', (d) => frontendLog.push(`[frontend-err] ${d}`));

  const results = [];
  let browser;
  try {
    await waitForUrl('http://127.0.0.1:5056/health');
    await waitForUrl('http://127.0.0.1:3010/');
    browser = await chromium.launch({ headless: true });

    const pdf = minimalPdf();
    const pdfPath = path.join(outDir, 'sample.pdf');
    fs.writeFileSync(pdfPath, pdf);
    const expectedPdfHash = sha256(pdf);

    const sender = await browser.newContext({ acceptDownloads: true });
    const senderPage = await sender.newPage();
    const consoleErrors = [];
    senderPage.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(`sender: ${msg.text()}`); });
    senderPage.on('pageerror', (err) => consoleErrors.push(`sender pageerror: ${err.message}`));
    await senderPage.goto('http://127.0.0.1:3010/', { waitUntil: 'networkidle' });
    await assertNoForbiddenUi(senderPage, 'homepage');

    await senderPage.locator('input[type=file]').first().setInputFiles(pdfPath);
    await senderPage.getByRole('button', { name: /upload & share/i }).click();
    const fileCode = await getCode(senderPage);
    assert.match(await senderPage.locator('body').innerText(), /Expires in \d{2}:\d{2}/);
    results.push(['PDF upload code + countdown', 'PASS', fileCode]);
    await assertNoForbiddenUi(senderPage, 'sender after upload');
    await sender.close();

    const receiver = await receiveCode(browser, 'http://127.0.0.1:5056', fileCode, 'PDF receiver');
    const dlPromise = receiver.page.waitForEvent('download');
    await receiver.page.locator('a[download]').first().click();
    const dl = await dlPromise;
    const downloadedPath = path.join(outDir, 'downloaded.pdf');
    await dl.saveAs(downloadedPath);
    assert.equal(sha256(fs.readFileSync(downloadedPath)), expectedPdfHash);
    assert.match(dl.suggestedFilename(), /sample\.pdf/);
    await assertNoForbiddenUi(receiver.page, 'receiver after download');
    results.push(['PDF separate-context download SHA-256', 'PASS', `code=${fileCode} sha256=${expectedPdfHash}`]);

    const popupPromise = receiver.page.waitForEvent('popup');
    await receiver.page.getByRole('button', { name: /open & edit/i }).first().click();
    const popup = await popupPromise;
    await popup.waitForLoadState('domcontentloaded');
    assert.match(popup.url(), /\/editor\?/);
    results.push(['Open & Edit', 'PASS', popup.url()]);
    await popup.close();

    await receiver.page.locator('#btn-forward').first().click();
    await receiver.page.locator('#forward-code').waitFor({ timeout: 30000 });
    const forwardCode = (await receiver.page.locator('#forward-code').innerText()).trim();
    assert.match(forwardCode, /^[A-Za-z0-9]{4}$/);
    const forwarded = await receiveCode(browser, 'http://127.0.0.1:5056', forwardCode, 'forward receiver');
    const fwdDlPromise = forwarded.page.waitForEvent('download');
    await forwarded.page.locator('a[download]').first().click();
    const fwdDl = await fwdDlPromise;
    const fwdPath = path.join(outDir, 'forwarded.pdf');
    await fwdDl.saveAs(fwdPath);
    assert.equal(sha256(fs.readFileSync(fwdPath)), expectedPdfHash);
    results.push(['Forward creates new decryptable code', 'PASS', `forwardCode=${forwardCode} sha256=${expectedPdfHash}`]);
    await forwarded.context.close();
    await receiver.context.close();

    const textSender = await browser.newContext();
    const textPage = await textSender.newPage();
    textPage.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(`text sender: ${msg.text()}`); });
    textPage.on('pageerror', (err) => consoleErrors.push(`text sender pageerror: ${err.message}`));
    await textPage.goto('http://127.0.0.1:3010/', { waitUntil: 'networkidle' });
    await textPage.locator('#tab-share-text').click();
    const textContent = 'browser e2e secret text 123';
    await textPage.locator('textarea').fill(textContent);
    await textPage.locator('button.btn-cyan').filter({ hasText: /^Share Text$/ }).click();
    const textCode = await getCode(textPage);
    assert.match(await textPage.locator('body').innerText(), /Expires in \d{2}:\d{2}/);
    await textSender.close();
    const textReceiver = await receiveCode(browser, 'http://127.0.0.1:5056', textCode, 'text receiver');
    assert.equal((await textReceiver.page.locator('pre').innerText()).trim(), textContent);
    await assertNoForbiddenUi(textReceiver.page, 'text receiver');
    results.push(['Text share separate context', 'PASS', `code=${textCode}`]);
    await textReceiver.context.close();

    const fileA = Buffer.from('alpha-content');
    const fileB = Buffer.from('beta-content-longer');
    const aPath = path.join(outDir, 'alpha.txt');
    const bPath = path.join(outDir, 'beta.bin');
    fs.writeFileSync(aPath, fileA);
    fs.writeFileSync(bPath, fileB);
    const multiSender = await browser.newContext();
    const multiPage = await multiSender.newPage();
    multiPage.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(`multi sender: ${msg.text()}`); });
    multiPage.on('pageerror', (err) => consoleErrors.push(`multi sender pageerror: ${err.message}`));
    await multiPage.goto('http://127.0.0.1:3010/', { waitUntil: 'networkidle' });
    await multiPage.locator('input[type=file]').first().setInputFiles([aPath, bPath]);
    await multiPage.getByRole('button', { name: /upload & share/i }).click();
    const multiCode = await getCode(multiPage);
    await multiSender.close();
    const multiReceiver = await receiveCode(browser, 'http://127.0.0.1:5056', multiCode, 'multi receiver');
    const zipPromise = multiReceiver.page.waitForEvent('download');
    await multiReceiver.page.locator('#btn-download-zip-top').click();
    const zipDownload = await zipPromise;
    const zipPath = path.join(outDir, 'files.zip');
    await zipDownload.saveAs(zipPath);
    const zip = await JSZip.loadAsync(fs.readFileSync(zipPath));
    const zipNames = Object.keys(zip.files).filter((n) => !zip.files[n].dir);
    assert.deepEqual(zipNames.sort(), ['alpha.txt', 'beta.bin']);
    assert.equal(sha256(await zip.file('alpha.txt').async('nodebuffer')), sha256(fileA));
    assert.equal(sha256(await zip.file('beta.bin').async('nodebuffer')), sha256(fileB));
    const individualPromise = multiReceiver.page.waitForEvent('download');
    await multiReceiver.page.locator('a[download]').first().click();
    const individual = await individualPromise;
    const indivPath = path.join(outDir, 'individual.txt');
    await individual.saveAs(indivPath);
    assert.equal(sha256(fs.readFileSync(indivPath)), sha256(fileA));
    results.push(['Multiple-file ZIP contents + hashes', 'PASS', `code=${multiCode} files=${zipNames.join(',')}`]);
    await multiReceiver.context.close();

    const manifest = await fetch('http://127.0.0.1:3010/manifest.webmanifest');
    const manifestJson = await manifest.json();
    assert.equal(manifest.status, 200);
    assert.equal(manifestJson.name, 'ZipDrop');
    results.push(['Manifest endpoint', 'PASS', 'HTTP 200 valid JSON']);

    for (const width of [320, 375, 390, 768, 1024, 1440]) {
      const ctx = await browser.newContext({ viewport: { width, height: 800 } });
      const p = await ctx.newPage();
      await p.goto('http://127.0.0.1:3010/', { waitUntil: 'networkidle' });
      const overflow = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.ok(overflow <= 2, `horizontal overflow ${overflow}px at ${width}px`);
      await ctx.close();
    }
    results.push(['Responsive layout 320/375/390/768/1024/1440', 'PASS', 'no horizontal overflow']);

    const significantConsoleErrors = consoleErrors.filter((e) => !/favicon|Download the React DevTools/i.test(e));
    assert.equal(significantConsoleErrors.length, 0, `console errors:\n${significantConsoleErrors.join('\n')}`);
    results.push(['Browser console errors', 'PASS', 'no significant console errors']);

    console.log('\nBROWSER_E2E_RESULTS');
    for (const [name, status, detail] of results) console.log(`${status}\t${name}\t${detail}`);
  } catch (error) {
    console.error('BROWSER_E2E_FAILED', error);
    console.error(frontendLog.join(''));
    console.error(backendLog.slice(-40).join(''));
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close();
    frontend.kill();
    backend.kill();
    await mongo.stop();
  }
}

main();
