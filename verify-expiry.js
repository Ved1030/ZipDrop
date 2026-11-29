const { requireApiBase, getArg, assert, report } = require("./scripts/verify-lib");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const apiBase = requireApiBase();
  const waitMs = parseInt(getArg("wait-ms", String(15 * 60 * 1000 + 45 * 1000)), 10);
  assert(Number.isInteger(waitMs) && waitMs > 0, "invalid wait-ms");
  const text = `expiry-test-${Date.now()}`;

  const shareResponse = await fetch(`${apiBase}/share-text`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
  const shareBody = await shareResponse.json().catch(() => ({}));
  assert(shareResponse.ok, `share failed: ${shareResponse.status}`);
  assert(/^[A-Za-z0-9]{4}$/.test(shareBody.code || ""), "invalid code");

  const initial = await fetch(`${apiBase}/receive/${shareBody.code}`);
  assert(initial.ok, `initial receive failed: ${initial.status}`);
  report("share is receivable before expiry", true, shareBody.code);

  console.log(`Waiting ${waitMs} ms for expiry...`);
  await sleep(waitMs);

  const expired = await fetch(`${apiBase}/receive/${shareBody.code}`);
  const expiredBody = await expired.json().catch(() => ({}));
  assert(expired.status === 410, `expected 410 after expiry, got ${expired.status}: ${JSON.stringify(expiredBody)}`);
  report("expired share is rejected with 410", true);
}

main().catch((error) => {
  report("expiry test", false, error.message);
  process.exit(1);
});
