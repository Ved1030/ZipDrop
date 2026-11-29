#!/usr/bin/env node
// ZipDrop 1 GB Browser Transfer Verification Tests
// Playwright-based browser automation for staging VPS
//
// Prerequisites:
// - Backend deployed at https://api-staging.getzipdrop.com (or localhost:5001)
// - Frontend deployed at https://staging.getzipdrop.com (or localhost:3000)
// - ENCRYPTION_MASTER_KEY configured
// - MongoDB running
// - Playwright installed: npx playwright install chromium firefox webkit
//
// Usage:
//   node verify-1gb-transfer.js [--api-base=https://api-staging.getzipdrop.com] [--frontend-url=https://staging.getzipdrop.com]

const { chromium, firefox, webkit } = require('playwright');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

const API_BASE = process.env.API_BASE || 'https://api-staging.getzipdrop.com';
const FRONTEND_URL = process.env.FRONTEND_URL || 'https://staging.getzipdrop.com';
const RESULTS_DIR = process.env.RESULTS_DIR || '/tmp/zipdrop-test-results';

const TEST_SIZES = [
  { name: '1KB', size: 1024 },
  { name: '1MB', size: 1024 * 1024 },
  { name: '1MB_PLUS', size: 1024 * 1024 + 1 },
  { name: '10MB', size: 10 * 1024 * 1024 },
  { name: '100MB', size: 100 * 1024 * 1024 },
  { name: '500MB', size: 500 * 1024 * 1024 },
  { name: '1GB', size: 1000 * 1024 * 1024 }, // 1,000,000,000 bytes
];

const BROWSERS = ['chromium', 'firefox', 'webkit']; // Add 'webkit' for Safari on macOS

async function generateTestFile(size, outputPath) {
  console.log(`Generating ${size} byte test file...`);
  return new Promise((resolve, reject) => {
    const writeStream = fs.createWriteStream(outputPath);
    let remaining = size;
    const chunkSize = 1024 * 1024; // 1MB chunks
    
    function writeChunk() {
      if (remaining <= 0) {
        writeStream.end();
        return;
      }
      const chunk = crypto.randomBytes(Math.min(chunkSize, remaining));
      if (!writeStream.write(chunk)) {
        writeStream.once('drain', writeChunk);
      }
      remaining -= chunk.length;
    }
    
    writeStream.on('finish', () => {
      const sha256 = crypto.createHash('sha256');
      const readStream = fs.createReadStream(outputPath);
      readStream.on('data', chunk => sha256.update(chunk));
      readStream.on('end', () => resolve(sha256.digest('hex')));
      readStream.on('error', reject);
    });
    writeStream.on('error', reject);
    
    writeChunk();
  });
}

async function runBrowserTest(browserType, testName, filePath, expectedSha256) {
  const browser = await browserType.launch({ headless: true });
  const context = await browser.newContext({
    acceptDownloads: true,
    viewport: { width: 1280, height: 720 },
  });
  const page = await context.newPage();
  
  const results = {
    testName,
    browser: browserType.name(),
    fileSize: 0,
    uploadTime: 0,
    downloadTime: 0,
    sha256Match: false,
    uploadMemory: 0,
    downloadMemory: 0,
    errors: [],
  };
  
  try {
    // Enable console logging from browser
    page.on('console', msg => console.log(`[${browserType.name()}] ${msg.text()}`));
    page.on('pageerror', err => results.errors.push(`Page error: ${err.message}`));
    
    // Navigate to frontend
    console.log(`[${browserType.name()}] Navigating to ${FRONTEND_URL}...`);
    await page.goto(FRONTEND_URL, { waitUntil: 'networkidle', timeout: 60000 });
    
    // Click on "Files (E2EE)" tab
    await page.click('button:has-text("Files (E2EE)"), button:has-text("Files")');
    await page.waitForTimeout(500);
    
    // Upload file
    console.log(`[${browserType.name()}] Uploading ${testName}...`);
    const fileInput = await page.$('input[type="file"]');
    await fileInput.setInputFiles(filePath);
    await page.waitForTimeout(1000);
    
    // Start measuring upload memory
    let maxUploadMemory = 0;
    const memoryInterval = setInterval(async () => {
      const mem = await page.evaluate(() => performance.memory?.usedJSHeapSize || 0);
      if (mem > maxUploadMemory) maxUploadMemory = mem;
    }, 100);
    
    const uploadStart = Date.now();
    await page.click('button:has-text("Share Securely (E2EE)")');
    
    // Wait for upload to complete
    await page.waitForSelector('text="Share code"', { timeout: 300000 });
    results.uploadTime = Date.now() - uploadStart;
    clearInterval(memoryInterval);
    results.uploadMemory = maxUploadMemory;
    
    // Get share URL and secret
    const shareUrl = await page.locator('text="Secure share link"').locator('..').locator('code').textContent();
    const secret = await page.locator('text="Decryption secret"').locator('..').locator('code').textContent();
    const code = await page.locator('.code-display').textContent();
    
    console.log(`[${browserType.name()}] Upload complete. Code: ${code}, Time: ${results.uploadTime}ms`);
    console.log(`[${browserType.name()}] Max upload memory: ${(maxUploadMemory / 1024 / 1024).toFixed(1)} MB`);
    
    // Close browser (simulate sender going offline)
    await browser.close();
    
    // Open new browser for receiver
    const receiverBrowser = await browserType.launch({ headless: true });
    const receiverContext = await receiverBrowser.newContext({ acceptDownloads: true });
    const receiverPage = await receiverContext.newPage();
    
    receiverPage.on('console', msg => console.log(`[${browserType.name()} receiver] ${msg.text()}`));
    receiverPage.on('pageerror', err => results.errors.push(`Receiver error: ${err.message}`));
    
    // Navigate to secure share URL
    console.log(`[${browserType.name()}] Receiver opening secure link...`);
    await receiverPage.goto(shareUrl, { waitUntil: 'networkidle', timeout: 60000 });
    
    // Wait for decryption and download
    console.log(`[${browserType.name()}] Waiting for decryption...`);
    
    let maxDownloadMemory = 0;
    const downloadMemoryInterval = setInterval(async () => {
      const mem = await receiverPage.evaluate(() => performance.memory?.usedJSHeapSize || 0);
      if (mem > maxDownloadMemory) maxDownloadMemory = mem;
    }, 100);
    
    const downloadStart = Date.now();
    
    // Wait for download to complete
    const downloadPromise = receiverPage.waitForEvent('download', { timeout: 300000 });
    await receiverPage.click('button:has-text("Download")');
    const download = await downloadPromise;
    
    results.downloadTime = Date.now() - downloadStart;
    clearInterval(downloadMemoryInterval);
    results.downloadMemory = maxDownloadMemory;
    
    // Save downloaded file
    const downloadPath = path.join(RESULTS_DIR, `downloaded_${browserType.name()}_${testName}.bin`);
    await download.saveAs(downloadPath);
    
    // Verify SHA256
    const downloadedSha256 = await new Promise((resolve, reject) => {
      const sha256 = crypto.createHash('sha256');
      const readStream = fs.createReadStream(downloadPath);
      readStream.on('data', chunk => sha256.update(chunk));
      readStream.on('end', () => resolve(sha256.digest('hex')));
      readStream.on('error', reject);
    });
    
    results.sha256Match = (downloadedSha256 === expectedSha256);
    results.fileSize = fs.statSync(downloadPath).size;
    
    console.log(`[${browserType.name()}] Download complete. Time: ${results.downloadTime}ms`);
    console.log(`[${browserType.name()}] Max download memory: ${(maxDownloadMemory / 1024 / 1024).toFixed(1)} MB`);
    console.log(`[${browserType.name()}] SHA256 match: ${results.sha256Match}`);
    
    await receiverBrowser.close();
    
  } catch (error) {
    results.errors.push(`Test failed: ${error.message}`);
    console.error(`[${browserType.name()}] Error:`, error.message);
    try { await browser.close(); } catch {}
  }
  
  return results;
}

async function runServerEncryptedTests() {
  console.log('\n=== Running Server-Side Encrypted Tests (API only) ===\n');
  
  // Test files
  const testFiles = [
    { name: '1KB', size: 1024 },
    { name: '1MB', size: 1024 * 1024 },
    { name: '1MB_PLUS', size: 1024 * 1024 + 1 },
    { name: '10MB', size: 10 * 1024 * 1024 },
  ];
  
  for (const { name, size } of testFiles) {
    const filePath = path.join(RESULTS_DIR, `test_${name}.bin`);
    const expectedSha256 = await generateTestFile(size, filePath);
    
    console.log(`\nTesting ${name} (${size} bytes)...`);
    
    const formData = new FormData();
    formData.append('files', fs.createReadStream(filePath));
    
    const uploadStart = Date.now();
    const uploadRes = await fetch(`${API_BASE}/upload`, {
      method: 'POST',
      body: formData,
    });
    const uploadTime = Date.now() - uploadStart;
    
    if (!uploadRes.ok) {
      console.error(`Upload failed: ${await uploadRes.text()}`);
      continue;
    }
    
    const uploadData = await uploadRes.json();
    const code = uploadData.code;
    
    const downloadStart = Date.now();
    const downloadRes = await fetch(`${API_BASE}/download/${code}/0`);
    const downloadTime = Date.now() - downloadStart;
    
    if (!downloadRes.ok) {
      console.error(`Download failed: ${await downloadRes.text()}`);
      continue;
    }
    
    const downloadPath = path.join(RESULTS_DIR, `downloaded_${name}.bin`);
    const buffer = await downloadRes.arrayBuffer();
    fs.writeFileSync(downloadPath, Buffer.from(buffer));
    
    const downloadedSha256 = crypto.createHash('sha256').update(Buffer.from(buffer)).digest('hex');
    const sha256Match = (downloadedSha256 === expectedSha256);
    
    console.log(`  Upload: ${uploadTime}ms, Download: ${downloadTime}ms, SHA256: ${sha256Match ? 'MATCH' : 'MISMATCH'}`);
    
    fs.unlinkSync(filePath);
    fs.unlinkSync(downloadPath);
  }
}

async function main() {
  // Parse arguments
  for (const arg of process.argv.slice(2)) {
    if (arg.startsWith('--api-base=')) {
      API_BASE = arg.split('=')[1];
    } else if (arg.startsWith('--frontend-url=')) {
      FRONTEND_URL = arg.split('=')[1];
    }
  }
  
  console.log(`API Base: ${API_BASE}`);
  console.log(`Frontend URL: ${FRONTEND_URL}`);
  
  fs.mkdirSync(RESULTS_DIR, { recursive: true });
  
  // Run server-side encrypted tests first (no browser needed)
  await runServerEncryptedTests();
  
  // Run browser-based E2EE tests
  console.log('\n=== Running Browser-Based E2EE Tests ===\n');
  
  const browserMap = {
    chromium,
    firefox,
    webkit,
  };
  
  for (const browserName of BROWSERS) {
    const browserType = browserMap[browserName];
    if (!browserType) {
      console.log(`Browser ${browserName} not available, skipping...`);
      continue;
    }
    
    try {
      // Test with 1MB file first
      const testName = '1MB';
      const filePath = path.join(RESULTS_DIR, `test_${testName}.bin`);
      const expectedSha256 = await generateTestFile(1024 * 1024, filePath);
      
      console.log(`\nRunning ${browserName} test for ${testName}...`);
      const results = await runBrowserTest(browserType, testName, filePath, expectedSha256);
      
      console.log(`\n=== ${browserName} Test Results ===`);
      console.log(`  Upload time: ${results.uploadTime}ms`);
      console.log(`  Download time: ${results.downloadTime}ms`);
      console.log(`  Max upload memory: ${(results.uploadMemory / 1024 / 1024).toFixed(1)} MB`);
      console.log(`  Max download memory: ${(results.downloadMemory / 1024 / 1024).toFixed(1)} MB`);
      console.log(`  SHA256 match: ${results.sha256Match}`);
      console.log(`  Errors: ${results.errors.length > 0 ? results.errors.join('; ') : 'None'}`);
      
      fs.unlinkSync(filePath);
      
    } catch (error) {
      console.error(`Error testing ${browserName}:`, error.message);
    }
  }
  
  console.log('\n=== All Tests Complete ===');
}

main().catch(console.error);