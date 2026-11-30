# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: tests\browser-flow.spec.js >> Code-Only Browser Experience >> File upload -> 4-char code -> download with SHA-256 verification
- Location: tests\browser-flow.spec.js:57:3

# Error details

```
Error: expect(locator).toBeEnabled() failed

Locator:  getByRole('button', { name: /Upload & Share/ })
Expected: enabled
Received: disabled
Timeout:  10000ms

Call log:
  - Expect "toBeEnabled" getByRole('button', { name: /Upload & Share/ }) with timeout 10000ms
  - waiting for getByRole('button', { name: /Upload & Share/ })
    23 × locator resolved to <button disabled class="btn-cyan">…</button>
       - unexpected value "disabled"

```

```yaml
- button "Upload & Share" [disabled]:
  - img
  - text: Upload & Share
```

# Test source

```ts
  1   | const { test, expect } = require("@playwright/test");
  2   | const fs = require("fs");
  3   | const path = require("path");
  4   | const crypto = require("crypto");
  5   | const AdmZip = require("adm-zip");
  6   | 
  7   | const BASE_URL = process.env.BASE_URL || "http://localhost:3000";
  8   | const API_URL = process.env.API_URL || "http://localhost:5001";
  9   | 
  10  | function generateTestPdf() {
  11  |   const chunks = [];
  12  |   const offsets = [];
  13  |   let offset = 0;
  14  |   const push = (text) => {
  15  |     const buffer = Buffer.from(text, "latin1");
  16  |     offsets.push(offset);
  17  |     chunks.push(buffer);
  18  |     offset += buffer.length;
  19  |   };
  20  |   const pageCount = 3;
  21  |   const fontRef = 3 + pageCount * 2;
  22  |   push("%PDF-1.4\n");
  23  |   push("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  24  |   const kids = Array.from({ length: pageCount }, (_, index) => `${3 + index} 0 R`).join(" ");
  25  |   push(`2 0 obj\n<< /Type /Pages /Kids [${kids}] /Count ${pageCount} >>\nendobj\n`);
  26  |   for (let i = 0; i < pageCount; i++) {
  27  |     push(`${3 + i} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontRef} 0 R >> >> /Contents ${3 + pageCount + i} 0 R >>\nendobj\n`);
  28  |   }
  29  |   for (let i = 0; i < pageCount; i++) {
  30  |     const stream = `BT /F1 18 Tf 72 720 Td (Test page ${i + 1}) Tj ET`;
  31  |     push(`${3 + pageCount + i} 0 obj\n<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream\nendobj\n`);
  32  |   }
  33  |   push(`${fontRef} 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n`);
  34  |   const xrefOffset = offset;
  35  |   let xref = `xref\n0 ${fontRef + 1}\n0000000000 65535 f \n`;
  36  |   for (let ref = 1; ref <= fontRef; ref++) {
  37  |     xref += `${String(offsets[ref]).padStart(10, "0")} 00000 n \n`;
  38  |   }
  39  |   push(xref);
  40  |   push(`trailer\n<< /Size ${fontRef + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);
  41  |   return Buffer.concat(chunks);
  42  | }
  43  | 
  44  | function sha256(buffer) {
  45  |   return crypto.createHash("sha256").update(buffer).digest("hex");
  46  | }
  47  | 
  48  | test.describe("Code-Only Browser Experience", () => {
  49  |   let pdfBuffer;
  50  |   let pdfHash;
  51  | 
  52  |   test.beforeAll(() => {
  53  |     pdfBuffer = generateTestPdf();
  54  |     pdfHash = sha256(pdfBuffer);
  55  |   });
  56  | 
  57  |   test("File upload -> 4-char code -> download with SHA-256 verification", async ({ page, context }) => {
  58  |     // Step 1: Open homepage
  59  |     await page.goto(BASE_URL);
  60  |     await expect(page.locator("h1")).toContainText("File Sharing");
  61  | 
  62  |     // Step 2: Select a small PDF file
  63  |     // Use evaluate to set files on hidden input and trigger React change handler
  64  |     await page.evaluate(async (pdfBuffer) => {
  65  |       const input = document.querySelector('input[type=file]');
  66  |       if (!input) throw new Error('File input not found');
  67  |       
  68  |       // Create a File object from the buffer
  69  |       const blob = new Blob([new Uint8Array(pdfBuffer)], { type: 'application/pdf' });
  70  |       const file = new File([blob], 'test.pdf', { type: 'application/pdf' });
  71  |       
  72  |       // Create a DataTransfer to set files
  73  |       const dataTransfer = new DataTransfer();
  74  |       dataTransfer.items.add(file);
  75  |       input.files = dataTransfer.files;
  76  |       
  77  |       // Trigger the change event
  78  |       input.dispatchEvent(new Event('change', { bubbles: true }));
  79  |     }, Array.from(pdfBuffer));
  80  |     
  81  |     // Wait for the file to be processed and button to be enabled
  82  |     await page.waitForTimeout(1000);
> 83  |     await expect(page.getByRole("button", { name: /Upload & Share/ })).toBeEnabled({ timeout: 10000 });
      |                                                                        ^ Error: expect(locator).toBeEnabled() failed
  84  | 
  85  |     // Step 3: Click Upload & Share
  86  |     await page.getByRole("button", { name: /Upload & Share/ }).click();
  87  | 
  88  |     // Step 4: Verify exactly four case-sensitive alphanumeric characters are generated
  89  |     await expect(page.locator(".code-digit")).toHaveCount(4, { timeout: 30000 });
  90  |     const codeDigits = await page.locator(".code-digit").allTextContents();
  91  |     const code = codeDigits.join("");
  92  |     expect(code).toMatch(/^[A-Za-z0-9]{4}$/);
  93  |     console.log(`Generated code: ${code}`);
  94  | 
  95  |     // Step 5: Verify expiry countdown is displayed
  96  |     await expect(page.locator("text=/Expires in/")).toBeVisible({ timeout: 5000 });
  97  | 
  98  |     // Step 6: Verify no decryption secret, secure link, QR code, E2EE badge, For Tools tab, manual decryption control
  99  |     await expect(page.locator("text=/secret/i")).not.toBeVisible();
  100 |     await expect(page.locator("text=/secure.*link/i")).not.toBeVisible();
  101 |     await expect(page.locator("text=/QR.*code/i")).not.toBeVisible();
  102 |     await expect(page.locator("text=/E2EE/i")).not.toBeVisible();
  103 |     await expect(page.locator("text=/For Tools/i")).not.toBeVisible();
  104 |     await expect(page.locator("text=/manual.*decrypt/i")).not.toBeVisible();
  105 | 
  106 |     // Step 7: Close sender browser context (simulate by navigating away)
  107 |     // We'll use a new context for the receiver
  108 | 
  109 |     // Step 8: Open completely separate browser context
  110 |     const receiverContext = await page.context().browser().newContext();
  111 |     const receiverPage = await receiverContext.newPage();
  112 | 
  113 |     // Step 9: Enter only the four-character code
  114 |     await receiverPage.goto(BASE_URL);
  115 |     const digitInputs = receiverPage.locator('input[id^="receive-digit-"]');
  116 |     for (let i = 0; i < 4; i++) {
  117 |       await digitInputs.nth(i).fill(code[i]);
  118 |     }
  119 | 
  120 |     // Step 10: Click Receive
  121 |     await receiverPage.getByRole("button", { name: /Receive/ }).click();
  122 | 
  123 |     // Step 11: Verify file is displayed and download
  124 |     await expect(receiverPage.locator("text=test.pdf")).toBeVisible({ timeout: 30000 });
  125 |     
  126 |     // Download the file - the Download link is an <a> tag with download attribute
  127 |     const downloadPromise = receiverPage.waitForEvent("download");
  128 |     // Click the Download link in the file card
  129 |     await receiverPage.locator('a:has-text("Download")').first().click();
  130 |     const download = await downloadPromise;
  131 |     
  132 |     const downloadedPath = await download.path();
  133 |     const downloadedBuffer = fs.readFileSync(downloadedPath);
  134 |     const downloadedHash = sha256(downloadedBuffer);
  135 |     
  136 |     // Step 12: Verify SHA-256 hash against original
  137 |     expect(downloadedHash).toBe(pdfHash);
  138 |     console.log(`SHA-256 verified: ${downloadedHash}`);
  139 | 
  140 |     await receiverContext.close();
  141 |   });
  142 | 
  143 |   test("Text sharing flow", async ({ page, context }) => {
  144 |     const testText = `Test text ${Date.now()} ${"x".repeat(1000)}`;
  145 |     
  146 |     // Sender: Share text
  147 |     await page.goto(BASE_URL);
  148 |     // Click the "Share Text" tab (not the button)
  149 |     await page.getByRole("button", { name: /Share Text/ }).first().click();
  150 |     await page.locator("textarea.neon-textarea").fill(testText);
  151 |     // Click the actual "Share Text" submit button
  152 |     await page.getByRole("button", { name: /Share Text/ }).last().click();
  153 |     
  154 |     await expect(page.locator(".code-digit")).toHaveCount(4, { timeout: 30000 });
  155 |     const codeDigits = await page.locator(".code-digit").allTextContents();
  156 |     const code = codeDigits.join("");
  157 |     expect(code).toMatch(/^[A-Za-z0-9]{4}$/);
  158 |     console.log(`Text share code: ${code}`);
  159 | 
  160 |     await expect(page.locator("text=/Expires in/")).toBeVisible();
  161 | 
  162 |     // Receiver: Enter code and receive
  163 |     const receiverContext = await page.context().browser().newContext();
  164 |     const receiverPage = await receiverContext.newPage();
  165 |     await receiverPage.goto(BASE_URL);
  166 |     
  167 |     const digitInputs = receiverPage.locator('input[id^="receive-digit-"]');
  168 |     for (let i = 0; i < 4; i++) {
  169 |       await digitInputs.nth(i).fill(code[i]);
  170 |     }
  171 |     await receiverPage.getByRole("button", { name: /Receive/ }).click();
  172 | 
  173 |     await expect(receiverPage.locator("text=RECEIVED TEXT")).toBeVisible({ timeout: 30000 });
  174 |     await expect(receiverPage.locator(`text=${testText}`)).toBeVisible({ timeout: 5000 });
  175 | 
  176 |     await receiverContext.close();
  177 |   });
  178 | 
  179 |   test("Multiple-file sharing with ZIP integrity", async ({ page, context }) => {
  180 |     const files = [
  181 |       { name: "alpha.txt", content: Buffer.from("alpha content\n".repeat(1000)) },
  182 |       { name: "beta.txt", content: Buffer.from("beta content\n".repeat(2000)) },
  183 |       { name: "gamma.txt", content: Buffer.from("gamma content\n".repeat(3000)) },
```