# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: tests\browser-flow.spec.js >> Code-Only Browser Experience >> Multiple-file sharing with ZIP integrity
- Location: tests\browser-flow.spec.js:179:3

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
  184 |     ];
  185 |     
  186 |     const fileHashes = files.map(f => ({ name: f.name, hash: sha256(f.content) }));
  187 | 
  188 |     // Sender: Upload multiple files
  189 |     await page.goto(BASE_URL);
  190 |     // Use evaluate to set files on hidden input and trigger React change handler
  191 |     await page.evaluate(async (files) => {
  192 |       const input = document.querySelector('input[type=file]');
  193 |       if (!input) throw new Error('File input not found');
  194 |       
  195 |       const dataTransfer = new DataTransfer();
  196 |       for (const f of files) {
  197 |         const blob = new Blob([new Uint8Array(f.content)], { type: f.mimeType });
  198 |         const file = new File([blob], f.name, { type: f.mimeType });
  199 |         dataTransfer.items.add(file);
  200 |       }
  201 |       input.files = dataTransfer.files;
  202 |       input.dispatchEvent(new Event('change', { bubbles: true }));
  203 |     }, files.map(f => ({ name: f.name, mimeType: f.mimeType, content: Array.from(f.content) })));
  204 |     
  205 |     await page.waitForTimeout(1000);
> 206 |     await expect(page.getByRole("button", { name: /Upload & Share/ })).toBeEnabled({ timeout: 10000 });
      |                                                                        ^ Error: expect(locator).toBeEnabled() failed
  207 |     
  208 |     await page.getByRole("button", { name: /Upload & Share/ }).click();
  209 |     await expect(page.locator(".code-digit")).toHaveCount(4, { timeout: 30000 });
  210 |     const codeDigits = await page.locator(".code-digit").allTextContents();
  211 |     const code = codeDigits.join("");
  212 |     console.log(`Multi-file code: ${code}`);
  213 | 
  214 |     // Receiver: Download ZIP and verify
  215 |     const receiverContext = await page.context().browser().newContext();
  216 |     const receiverPage = await receiverContext.newPage();
  217 |     await receiverPage.goto(BASE_URL);
  218 |     
  219 |     const digitInputs = receiverPage.locator('input[id^="receive-digit-"]');
  220 |     for (let i = 0; i < 4; i++) {
  221 |       await digitInputs.nth(i).fill(code[i]);
  222 |     }
  223 |     await receiverPage.getByRole("button", { name: /Receive/ }).click();
  224 | 
  225 |     await expect(receiverPage.locator("text=3 files received")).toBeVisible({ timeout: 30000 });
  226 |     
  227 |     // Download ZIP
  228 |     const downloadPromise = receiverPage.waitForEvent("download");
  229 |     await receiverPage.getByRole("button", { name: /Download All \(ZIP\)/ }).first().click();
  230 |     const download = await downloadPromise;
  231 |     
  232 |     const downloadedPath = await download.path();
  233 |     const zip = new AdmZip(downloadedPath);
  234 |     const zipEntries = zip.getEntries();
  235 |     
  236 |     expect(zipEntries.length).toBe(files.length);
  237 |     
  238 |     for (const entry of zipEntries) {
  239 |       const extracted = entry.getData();
  240 |       const original = files.find(f => f.name === entry.entryName);
  241 |       expect(original).toBeDefined();
  242 |       const extractedHash = sha256(extracted);
  243 |       expect(extractedHash).toBe(sha256(original.content));
  244 |       console.log(`ZIP entry ${entry.entryName} SHA-256 verified: ${extractedHash}`);
  245 |     }
  246 | 
  247 |     // Also test individual file downloads
  248 |     for (let i = 0; i < files.length; i++) {
  249 |       const individualDownloadPromise = receiverPage.waitForEvent("download");
  250 |       // Click the Download link for this specific file
  251 |       await receiverPage.locator(`a:has-text("Download")`).nth(i).click();
  252 |       const individualDownload = await individualDownloadPromise;
  253 |       const individualPath = await individualDownload.path();
  254 |       const individualBuffer = fs.readFileSync(individualPath);
  255 |       const individualHash = sha256(individualBuffer);
  256 |       expect(individualHash).toBe(fileHashes[i].hash);
  257 |       console.log(`Individual ${files[i].name} SHA-256 verified: ${individualHash}`);
  258 |     }
  259 | 
  260 |     await receiverContext.close();
  261 |   });
  262 | 
  263 |   test("Open & Edit and Forward functionality", async ({ page, context }) => {
  264 |     // This test requires a PDF that can be converted
  265 |     const pdfBuffer = generateTestPdf();
  266 |     
  267 |     await page.goto(BASE_URL);
  268 |     // Use evaluate to set files on hidden input and trigger React change handler
  269 |     await page.evaluate(async (pdfBuffer) => {
  270 |       const input = document.querySelector('input[type=file]');
  271 |       if (!input) throw new Error('File input not found');
  272 |       
  273 |       const blob = new Blob([new Uint8Array(pdfBuffer)], { type: 'application/pdf' });
  274 |       const file = new File([blob], 'editable.pdf', { type: 'application/pdf' });
  275 |       
  276 |       const dataTransfer = new DataTransfer();
  277 |       dataTransfer.items.add(file);
  278 |       input.files = dataTransfer.files;
  279 |       input.dispatchEvent(new Event('change', { bubbles: true }));
  280 |     }, Array.from(pdfBuffer));
  281 |     
  282 |     await page.waitForTimeout(1000);
  283 |     await expect(page.getByRole("button", { name: /Upload & Share/ })).toBeEnabled({ timeout: 10000 });
  284 |     
  285 |     await page.getByRole("button", { name: /Upload & Share/ }).click();
  286 |     await expect(page.locator(".code-digit")).toHaveCount(4, { timeout: 30000 });
  287 |     const codeDigits = await page.locator(".code-digit").allTextContents();
  288 |     const code = codeDigits.join("");
  289 | 
  290 |     // Receiver: Test Open & Edit
  291 |     const receiverContext = await page.context().browser().newContext();
  292 |     const receiverPage = await receiverContext.newPage();
  293 |     await receiverPage.goto(BASE_URL);
  294 |     
  295 |     const digitInputs = receiverPage.locator('input[id^="receive-digit-"]');
  296 |     for (let i = 0; i < 4; i++) {
  297 |       await digitInputs.nth(i).fill(code[i]);
  298 |     }
  299 |     await receiverPage.getByRole("button", { name: /Receive/ }).click();
  300 | 
  301 |     // Check for Open & Edit button
  302 |     await expect(receiverPage.locator("button:has-text('Open & Edit')")).toBeVisible({ timeout: 10000 });
  303 |     
  304 |     // Click Open & Edit - should open editor in new tab
  305 |     const editorPagePromise = receiverContext.waitForEvent("page");
  306 |     await receiverPage.locator("button:has-text('Open & Edit')").first().click();
```