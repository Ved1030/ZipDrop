const { test, expect } = require("@playwright/test");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const AdmZip = require("adm-zip");

const BASE_URL = process.env.BASE_URL || "http://localhost:3000";
const API_URL = process.env.API_URL || "http://localhost:5001";

function generateTestPdf() {
  const chunks = [];
  const offsets = [];
  let offset = 0;
  const push = (text) => {
    const buffer = Buffer.from(text, "latin1");
    offsets.push(offset);
    chunks.push(buffer);
    offset += buffer.length;
  };
  const pageCount = 3;
  const fontRef = 3 + pageCount * 2;
  push("%PDF-1.4\n");
  push("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  const kids = Array.from({ length: pageCount }, (_, index) => `${3 + index} 0 R`).join(" ");
  push(`2 0 obj\n<< /Type /Pages /Kids [${kids}] /Count ${pageCount} >>\nendobj\n`);
  for (let i = 0; i < pageCount; i++) {
    push(`${3 + i} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontRef} 0 R >> >> /Contents ${3 + pageCount + i} 0 R >>\nendobj\n`);
  }
  for (let i = 0; i < pageCount; i++) {
    const stream = `BT /F1 18 Tf 72 720 Td (Test page ${i + 1}) Tj ET`;
    push(`${3 + pageCount + i} 0 obj\n<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream\nendobj\n`);
  }
  push(`${fontRef} 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n`);
  const xrefOffset = offset;
  let xref = `xref\n0 ${fontRef + 1}\n0000000000 65535 f \n`;
  for (let ref = 1; ref <= fontRef; ref++) {
    xref += `${String(offsets[ref]).padStart(10, "0")} 00000 n \n`;
  }
  push(xref);
  push(`trailer\n<< /Size ${fontRef + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);
  return Buffer.concat(chunks);
}

function sha256(buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

test.describe("Code-Only Browser Experience", () => {
  let pdfBuffer;
  let pdfHash;

  test.beforeAll(() => {
    pdfBuffer = generateTestPdf();
    pdfHash = sha256(pdfBuffer);
  });

  test("File upload -> 4-char code -> download with SHA-256 verification", async ({ page, context }) => {
    // Step 1: Open homepage
    await page.goto(BASE_URL);
    await expect(page.locator("h1")).toContainText("File Sharing");

    // Step 2: Select a small PDF file
    // Use evaluate to set files on hidden input and trigger React change handler
    await page.evaluate(async (pdfBuffer) => {
      const input = document.querySelector('input[type=file]');
      if (!input) throw new Error('File input not found');
      
      // Create a File object from the buffer
      const blob = new Blob([new Uint8Array(pdfBuffer)], { type: 'application/pdf' });
      const file = new File([blob], 'test.pdf', { type: 'application/pdf' });
      
      // Create a DataTransfer to set files
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(file);
      input.files = dataTransfer.files;
      
      // Trigger the change event
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }, Array.from(pdfBuffer));
    
    // Wait for the file to be processed and button to be enabled
    await page.waitForTimeout(1000);
    await expect(page.getByRole("button", { name: /Upload & Share/ })).toBeEnabled({ timeout: 10000 });

    // Step 3: Click Upload & Share
    await page.getByRole("button", { name: /Upload & Share/ }).click();

    // Step 4: Verify exactly four case-sensitive alphanumeric characters are generated
    await expect(page.locator(".code-digit")).toHaveCount(4, { timeout: 30000 });
    const codeDigits = await page.locator(".code-digit").allTextContents();
    const code = codeDigits.join("");
    expect(code).toMatch(/^[A-Za-z0-9]{4}$/);
    console.log(`Generated code: ${code}`);

    // Step 5: Verify expiry countdown is displayed
    await expect(page.locator("text=/Expires in/")).toBeVisible({ timeout: 5000 });

    // Step 6: Verify no decryption secret, secure link, QR code, E2EE badge, For Tools tab, manual decryption control
    await expect(page.locator("text=/secret/i")).not.toBeVisible();
    await expect(page.locator("text=/secure.*link/i")).not.toBeVisible();
    await expect(page.locator("text=/QR.*code/i")).not.toBeVisible();
    await expect(page.locator("text=/E2EE/i")).not.toBeVisible();
    await expect(page.locator("text=/For Tools/i")).not.toBeVisible();
    await expect(page.locator("text=/manual.*decrypt/i")).not.toBeVisible();

    // Step 7: Close sender browser context (simulate by navigating away)
    // We'll use a new context for the receiver

    // Step 8: Open completely separate browser context
    const receiverContext = await page.context().browser().newContext();
    const receiverPage = await receiverContext.newPage();

    // Step 9: Enter only the four-character code
    await receiverPage.goto(BASE_URL);
    const digitInputs = receiverPage.locator('input[id^="receive-digit-"]');
    for (let i = 0; i < 4; i++) {
      await digitInputs.nth(i).fill(code[i]);
    }

    // Step 10: Click Receive
    await receiverPage.getByRole("button", { name: /Receive/ }).click();

    // Step 11: Verify file is displayed and download
    await expect(receiverPage.locator("text=test.pdf")).toBeVisible({ timeout: 30000 });
    
    // Download the file - the Download link is an <a> tag with download attribute
    const downloadPromise = receiverPage.waitForEvent("download");
    // Click the Download link in the file card
    await receiverPage.locator('a:has-text("Download")').first().click();
    const download = await downloadPromise;
    
    const downloadedPath = await download.path();
    const downloadedBuffer = fs.readFileSync(downloadedPath);
    const downloadedHash = sha256(downloadedBuffer);
    
    // Step 12: Verify SHA-256 hash against original
    expect(downloadedHash).toBe(pdfHash);
    console.log(`SHA-256 verified: ${downloadedHash}`);

    await receiverContext.close();
  });

  test("Text sharing flow", async ({ page, context }) => {
    const testText = `Test text ${Date.now()} ${"x".repeat(1000)}`;
    
    // Sender: Share text
    await page.goto(BASE_URL);
    // Click the "Share Text" tab (not the button)
    await page.getByRole("button", { name: /Share Text/ }).first().click();
    await page.locator("textarea.neon-textarea").fill(testText);
    // Click the actual "Share Text" submit button
    await page.getByRole("button", { name: /Share Text/ }).last().click();
    
    await expect(page.locator(".code-digit")).toHaveCount(4, { timeout: 30000 });
    const codeDigits = await page.locator(".code-digit").allTextContents();
    const code = codeDigits.join("");
    expect(code).toMatch(/^[A-Za-z0-9]{4}$/);
    console.log(`Text share code: ${code}`);

    await expect(page.locator("text=/Expires in/")).toBeVisible();

    // Receiver: Enter code and receive
    const receiverContext = await page.context().browser().newContext();
    const receiverPage = await receiverContext.newPage();
    await receiverPage.goto(BASE_URL);
    
    const digitInputs = receiverPage.locator('input[id^="receive-digit-"]');
    for (let i = 0; i < 4; i++) {
      await digitInputs.nth(i).fill(code[i]);
    }
    await receiverPage.getByRole("button", { name: /Receive/ }).click();

    await expect(receiverPage.locator("text=RECEIVED TEXT")).toBeVisible({ timeout: 30000 });
    await expect(receiverPage.locator(`text=${testText}`)).toBeVisible({ timeout: 5000 });

    await receiverContext.close();
  });

  test("Multiple-file sharing with ZIP integrity", async ({ page, context }) => {
    const files = [
      { name: "alpha.txt", content: Buffer.from("alpha content\n".repeat(1000)) },
      { name: "beta.txt", content: Buffer.from("beta content\n".repeat(2000)) },
      { name: "gamma.txt", content: Buffer.from("gamma content\n".repeat(3000)) },
    ];
    
    const fileHashes = files.map(f => ({ name: f.name, hash: sha256(f.content) }));

    // Sender: Upload multiple files
    await page.goto(BASE_URL);
    // Use evaluate to set files on hidden input and trigger React change handler
    await page.evaluate(async (files) => {
      const input = document.querySelector('input[type=file]');
      if (!input) throw new Error('File input not found');
      
      const dataTransfer = new DataTransfer();
      for (const f of files) {
        const blob = new Blob([new Uint8Array(f.content)], { type: f.mimeType });
        const file = new File([blob], f.name, { type: f.mimeType });
        dataTransfer.items.add(file);
      }
      input.files = dataTransfer.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }, files.map(f => ({ name: f.name, mimeType: f.mimeType, content: Array.from(f.content) })));
    
    await page.waitForTimeout(1000);
    await expect(page.getByRole("button", { name: /Upload & Share/ })).toBeEnabled({ timeout: 10000 });
    
    await page.getByRole("button", { name: /Upload & Share/ }).click();
    await expect(page.locator(".code-digit")).toHaveCount(4, { timeout: 30000 });
    const codeDigits = await page.locator(".code-digit").allTextContents();
    const code = codeDigits.join("");
    console.log(`Multi-file code: ${code}`);

    // Receiver: Download ZIP and verify
    const receiverContext = await page.context().browser().newContext();
    const receiverPage = await receiverContext.newPage();
    await receiverPage.goto(BASE_URL);
    
    const digitInputs = receiverPage.locator('input[id^="receive-digit-"]');
    for (let i = 0; i < 4; i++) {
      await digitInputs.nth(i).fill(code[i]);
    }
    await receiverPage.getByRole("button", { name: /Receive/ }).click();

    await expect(receiverPage.locator("text=3 files received")).toBeVisible({ timeout: 30000 });
    
    // Download ZIP
    const downloadPromise = receiverPage.waitForEvent("download");
    await receiverPage.getByRole("button", { name: /Download All \(ZIP\)/ }).first().click();
    const download = await downloadPromise;
    
    const downloadedPath = await download.path();
    const zip = new AdmZip(downloadedPath);
    const zipEntries = zip.getEntries();
    
    expect(zipEntries.length).toBe(files.length);
    
    for (const entry of zipEntries) {
      const extracted = entry.getData();
      const original = files.find(f => f.name === entry.entryName);
      expect(original).toBeDefined();
      const extractedHash = sha256(extracted);
      expect(extractedHash).toBe(sha256(original.content));
      console.log(`ZIP entry ${entry.entryName} SHA-256 verified: ${extractedHash}`);
    }

    // Also test individual file downloads
    for (let i = 0; i < files.length; i++) {
      const individualDownloadPromise = receiverPage.waitForEvent("download");
      // Click the Download link for this specific file
      await receiverPage.locator(`a:has-text("Download")`).nth(i).click();
      const individualDownload = await individualDownloadPromise;
      const individualPath = await individualDownload.path();
      const individualBuffer = fs.readFileSync(individualPath);
      const individualHash = sha256(individualBuffer);
      expect(individualHash).toBe(fileHashes[i].hash);
      console.log(`Individual ${files[i].name} SHA-256 verified: ${individualHash}`);
    }

    await receiverContext.close();
  });

  test("Open & Edit and Forward functionality", async ({ page, context }) => {
    // This test requires a PDF that can be converted
    const pdfBuffer = generateTestPdf();
    
    await page.goto(BASE_URL);
    // Use evaluate to set files on hidden input and trigger React change handler
    await page.evaluate(async (pdfBuffer) => {
      const input = document.querySelector('input[type=file]');
      if (!input) throw new Error('File input not found');
      
      const blob = new Blob([new Uint8Array(pdfBuffer)], { type: 'application/pdf' });
      const file = new File([blob], 'editable.pdf', { type: 'application/pdf' });
      
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(file);
      input.files = dataTransfer.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }, Array.from(pdfBuffer));
    
    await page.waitForTimeout(1000);
    await expect(page.getByRole("button", { name: /Upload & Share/ })).toBeEnabled({ timeout: 10000 });
    
    await page.getByRole("button", { name: /Upload & Share/ }).click();
    await expect(page.locator(".code-digit")).toHaveCount(4, { timeout: 30000 });
    const codeDigits = await page.locator(".code-digit").allTextContents();
    const code = codeDigits.join("");

    // Receiver: Test Open & Edit
    const receiverContext = await page.context().browser().newContext();
    const receiverPage = await receiverContext.newPage();
    await receiverPage.goto(BASE_URL);
    
    const digitInputs = receiverPage.locator('input[id^="receive-digit-"]');
    for (let i = 0; i < 4; i++) {
      await digitInputs.nth(i).fill(code[i]);
    }
    await receiverPage.getByRole("button", { name: /Receive/ }).click();

    // Check for Open & Edit button
    await expect(receiverPage.locator("button:has-text('Open & Edit')")).toBeVisible({ timeout: 10000 });
    
    // Click Open & Edit - should open editor in new tab
    const editorPagePromise = receiverContext.waitForEvent("page");
    await receiverPage.locator("button:has-text('Open & Edit')").first().click();
    const editorPage = await editorPagePromise;
    await expect(editorPage).toHaveURL(/\/editor/, { timeout: 15000 });
    await editorPage.close();
    
    // Check Forward functionality (reshare)
    await receiverPage.goto(BASE_URL);
    for (let i = 0; i < 4; i++) {
      await digitInputs.nth(i).fill(code[i]);
    }
    await receiverPage.getByRole("button", { name: /Receive/ }).click();
    await expect(receiverPage.locator("button:has-text('Forward')")).toBeVisible({ timeout: 5000 });

    await receiverContext.close();
  });
});

test.describe("Console Error Capture", () => {
  test("No console errors on homepage", async ({ page }) => {
    const errors = [];
    page.on("console", msg => {
      if (msg.type() === "error") {
        errors.push(msg.text());
      }
    });
    page.on("pageerror", error => {
      errors.push(error.message);
    });

    await page.goto(BASE_URL);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(2000);

    console.log("Console errors:", errors);
    // Filter out known non-critical errors (Google Tag Manager 404s, etc.)
    const criticalErrors = errors.filter(e => 
      !e.includes("googletagmanager") && 
      !e.includes("gtag") &&
      !e.includes("favicon") && 
      !e.includes("manifest") &&
      !e.includes("net::ERR")
    );
    expect(criticalErrors.length).toBe(0);
  });

  test("No console errors during upload flow", async ({ page }) => {
    const errors = [];
    page.on("console", msg => {
      if (msg.type() === "error") {
        errors.push(msg.text());
      }
    });
    page.on("pageerror", error => {
      errors.push(error.message);
    });

    const pdfBuffer = generateTestPdf();
    await page.goto(BASE_URL);
    // Use evaluate to set files on hidden input and trigger React change handler
    await page.evaluate(async (pdfBuffer) => {
      const input = document.querySelector('input[type=file]');
      if (!input) throw new Error('File input not found');
      
      const blob = new Blob([new Uint8Array(pdfBuffer)], { type: 'application/pdf' });
      const file = new File([blob], 'test.pdf', { type: 'application/pdf' });
      
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(file);
      input.files = dataTransfer.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }, Array.from(pdfBuffer));
    await page.waitForTimeout(1000);
    await expect(page.getByRole("button", { name: /Upload & Share/ })).toBeEnabled({ timeout: 10000 });
    await page.getByRole("button", { name: /Upload & Share/ }).click();
    await expect(page.locator(".code-digit")).toHaveCount(4, { timeout: 30000 });
    await page.waitForTimeout(1000);

    console.log("Console errors during upload:", errors);
    // Filter out known non-critical errors
    const criticalErrors = errors.filter(e => 
      !e.includes("googletagmanager") && 
      !e.includes("gtag") &&
      !e.includes("favicon") && 
      !e.includes("manifest") &&
      !e.includes("net::ERR")
    );
    expect(criticalErrors.length).toBe(0);
  });
});