const { requireApiBase, assert, report } = require("./scripts/verify-lib");

async function multipart(apiBase, route, fieldName, fileName, bytes, mimeType) {
  const form = new FormData();
  form.append(fieldName, new Blob([bytes], { type: mimeType }), fileName);
  const response = await fetch(`${apiBase}${route}`, { method: "POST", body: form });
  const contentType = response.headers.get("content-type") || "";
  const body = contentType.includes("application/json") ? await response.json() : Buffer.from(await response.arrayBuffer());
  return { response, body, contentType };
}

async function main() {
  const apiBase = requireApiBase();

  const health = await fetch(`${apiBase}/health/concurrency`);
  assert(health.ok, `health/concurrency failed: ${health.status}`);
  report("concurrency status endpoint available", true);

  const text = Buffer.from(`ZipDrop tool smoke test ${Date.now()}\nSecond line for extraction.\n`, "utf8");
  const toPdf = await multipart(apiBase, "/convert/text-to-pdf", "file", "tool.txt", text, "text/plain");
  assert(toPdf.response.ok, `text-to-pdf failed: ${toPdf.response.status} ${JSON.stringify(toPdf.body)}`);
  assert(toPdf.body.subarray(0, 4).toString() === "%PDF", "text-to-pdf did not return a PDF");
  report("text-to-pdf produced a PDF", true, `${toPdf.body.length} bytes`);

  const toText = await multipart(apiBase, "/convert/pdf-to-text", "file", "tool.pdf", toPdf.body, "application/pdf");
  assert(toText.response.ok, `pdf-to-text failed: ${toText.response.status}`);
  const extracted = typeof toText.body === "string" ? toText.body : toText.body.toString("utf8");
  assert(extracted.includes("ZipDrop tool smoke test"), "pdf-to-text output missing source text");
  report("pdf-to-text round-trip passed", true);

  const compressed = await multipart(apiBase, "/compress/pdf", "file", "tool.pdf", toPdf.body, "application/pdf");
  assert(compressed.response.ok, `compress/pdf failed: ${compressed.response.status}`);
  report("compress/pdf endpoint responded", true);
}

main().catch((error) => {
  report("tool smoke test", false, error.message);
  process.exit(1);
});
