const { requireApiBase, getArg, assert, report } = require("./scripts/verify-lib");

async function main() {
  const apiBase = requireApiBase();
  const count = parseInt(getArg("count", "5"), 10);
  assert(count > 1 && count <= 20, "count must be 2..20");
  const contents = Array.from({ length: count }, (_, i) => Buffer.from(`concurrent-${Date.now()}-${i}-${"z".repeat(8192)}`));

  const results = await Promise.all(contents.map(async (content, index) => {
    const form = new FormData();
    form.append("files", new Blob([content], { type: "text/plain" }), `concurrent-${index}.txt`);
    const response = await fetch(`${apiBase}/upload`, { method: "POST", body: form });
    const body = await response.json().catch(() => ({}));
    assert(response.ok, `upload ${index} failed: ${response.status}`);
    return { code: body.code, content };
  }));

  const codes = results.map((item) => item.code);
  assert(new Set(codes).size === codes.length, "duplicate codes under concurrency");
  report("concurrent uploads received unique codes", true, codes.join(", "));

  for (const [index, item] of results.entries()) {
    const response = await fetch(`${apiBase}/download/${item.code}/0`);
    assert(response.ok, `download ${index} failed: ${response.status}`);
    const downloaded = Buffer.from(await response.arrayBuffer());
    assert(downloaded.equals(item.content), `download ${index} bytes differ`);
  }
  report("all concurrent downloads match", true, `${count} files`);
}

main().catch((error) => {
  report("concurrency test", false, error.message);
  process.exit(1);
});
