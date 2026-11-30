# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: tests\browser-flow.spec.js >> Console Error Capture >> No console errors during upload flow
- Location: tests\browser-flow.spec.js:351:3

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
  307 |     const editorPage = await editorPagePromise;
  308 |     await expect(editorPage).toHaveURL(/\/editor/, { timeout: 15000 });
  309 |     await editorPage.close();
  310 |     
  311 |     // Check Forward functionality (reshare)
  312 |     await receiverPage.goto(BASE_URL);
  313 |     for (let i = 0; i < 4; i++) {
  314 |       await digitInputs.nth(i).fill(code[i]);
  315 |     }
  316 |     await receiverPage.getByRole("button", { name: /Receive/ }).click();
  317 |     await expect(receiverPage.locator("button:has-text('Forward')")).toBeVisible({ timeout: 5000 });
  318 | 
  319 |     await receiverContext.close();
  320 |   });
  321 | });
  322 | 
  323 | test.describe("Console Error Capture", () => {
  324 |   test("No console errors on homepage", async ({ page }) => {
  325 |     const errors = [];
  326 |     page.on("console", msg => {
  327 |       if (msg.type() === "error") {
  328 |         errors.push(msg.text());
  329 |       }
  330 |     });
  331 |     page.on("pageerror", error => {
  332 |       errors.push(error.message);
  333 |     });
  334 | 
  335 |     await page.goto(BASE_URL);
  336 |     await page.waitForLoadState("networkidle");
  337 |     await page.waitForTimeout(2000);
  338 | 
  339 |     console.log("Console errors:", errors);
  340 |     // Filter out known non-critical errors (Google Tag Manager 404s, etc.)
  341 |     const criticalErrors = errors.filter(e => 
  342 |       !e.includes("googletagmanager") && 
  343 |       !e.includes("gtag") &&
  344 |       !e.includes("favicon") && 
  345 |       !e.includes("manifest") &&
  346 |       !e.includes("net::ERR")
  347 |     );
  348 |     expect(criticalErrors.length).toBe(0);
  349 |   });
  350 | 
  351 |   test("No console errors during upload flow", async ({ page }) => {
  352 |     const errors = [];
  353 |     page.on("console", msg => {
  354 |       if (msg.type() === "error") {
  355 |         errors.push(msg.text());
  356 |       }
  357 |     });
  358 |     page.on("pageerror", error => {
  359 |       errors.push(error.message);
  360 |     });
  361 | 
  362 |     const pdfBuffer = generateTestPdf();
  363 |     await page.goto(BASE_URL);
  364 |     // Use evaluate to set files on hidden input and trigger React change handler
  365 |     await page.evaluate(async (pdfBuffer) => {
  366 |       const input = document.querySelector('input[type=file]');
  367 |       if (!input) throw new Error('File input not found');
  368 |       
  369 |       const blob = new Blob([new Uint8Array(pdfBuffer)], { type: 'application/pdf' });
  370 |       const file = new File([blob], 'test.pdf', { type: 'application/pdf' });
  371 |       
  372 |       const dataTransfer = new DataTransfer();
  373 |       dataTransfer.items.add(file);
  374 |       input.files = dataTransfer.files;
  375 |       input.dispatchEvent(new Event('change', { bubbles: true }));
  376 |     }, Array.from(pdfBuffer));
  377 |     await page.waitForTimeout(1000);
> 378 |     await expect(page.getByRole("button", { name: /Upload & Share/ })).toBeEnabled({ timeout: 10000 });
      |                                                                        ^ Error: expect(locator).toBeEnabled() failed
  379 |     await page.getByRole("button", { name: /Upload & Share/ }).click();
  380 |     await expect(page.locator(".code-digit")).toHaveCount(4, { timeout: 30000 });
  381 |     await page.waitForTimeout(1000);
  382 | 
  383 |     console.log("Console errors during upload:", errors);
  384 |     // Filter out known non-critical errors
  385 |     const criticalErrors = errors.filter(e => 
  386 |       !e.includes("googletagmanager") && 
  387 |       !e.includes("gtag") &&
  388 |       !e.includes("favicon") && 
  389 |       !e.includes("manifest") &&
  390 |       !e.includes("net::ERR")
  391 |     );
  392 |     expect(criticalErrors.length).toBe(0);
  393 |   });
  394 | });
```