const { test, expect } = require("playwright/test");

const baseUrl = process.env.BASE_URL;
if (!baseUrl) {
  throw new Error("Set BASE_URL to a staging frontend URL before running browser tests.");
}
if (/^https:\/\/(www\.)?getzipdrop\.com\/?$/i.test(baseUrl)) {
  throw new Error("Refusing to run browser tests against production.");
}

test("E2EE file flow through the UI", async ({ page }) => {
  const upload = Buffer.from(`browser-flow-${Date.now()}-${"b".repeat(4096)}`, "utf8");

  await page.goto(baseUrl.replace(/\/$/, ""));
  await page.setInputFiles("input[type=file]", {
    name: "browser-flow.txt",
    mimeType: "text/plain",
    buffer: upload,
  });
  await page.getByRole("button", { name: /Share Securely \(E2EE\)/ }).click();
  await expect(page.getByText("4-character case-sensitive code")).toBeVisible({ timeout: 60000 });

  const digits = await page.locator(".code-digit").allTextContents();
  expect(digits.join("")).toMatch(/^[A-Za-z0-9]{4}$/);

  const shareUrl = await page.getByText(/https?:\/\/.*#/).first().textContent();
  expect(shareUrl).toContain("#");

  await page.goto(shareUrl.trim());
  await page.getByRole("button", { name: "Receive" }).click();
  await page.getByRole("button", { name: "Decrypt" }).click();
  await expect(page.getByText("browser-flow.txt")).toBeVisible({ timeout: 60000 });
});

test("E2EE text flow through the UI", async ({ page }) => {
  const text = `browser text ${Date.now()}`;

  await page.goto(baseUrl.replace(/\/$/, ""));
  await page.getByRole("button", { name: /Text \(E2EE\)/ }).click();
  await page.locator("textarea.neon-textarea").first().fill(text);
  await page.getByRole("button", { name: /Share Securely \(E2EE\)/ }).click();
  await expect(page.getByText("4-character case-sensitive code")).toBeVisible({ timeout: 60000 });

  const shareUrl = await page.getByText(/https?:\/\/.*#/).first().textContent();
  await page.goto(shareUrl.trim());
  await page.getByRole("button", { name: "Receive" }).click();
  await page.getByRole("button", { name: "Decrypt" }).click();
  await expect(page.getByText(text, { exact: true })).toBeVisible({ timeout: 60000 });
});
