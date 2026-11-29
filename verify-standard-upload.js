const { requireApiBase, assert, report } = require("./scripts/verify-lib");

async function main() {
  const apiBase = requireApiBase();
  const content = Buffer.from(`standard-upload-${Date.now()}-${Math.random().toString(36).slice(2)}`.repeat(2048));

  const form = new FormData();
  form.append("files", new Blob([content], { type: "text/plain" }), "standard.txt");

  const uploadResponse = await fetch(`${apiBase}/upload`, { method: "POST", body: form });
  const uploadBody = await uploadResponse.json().catch(() => ({}));
  assert(uploadResponse.ok, `upload failed: ${uploadResponse.status} ${JSON.stringify(uploadBody)}`);
  assert(/^[A-Za-z0-9]{4}$/.test(uploadBody.code || ""), "invalid share code");
  report("standard upload returns a 4-character code", true, uploadBody.code);

  const receiveResponse = await fetch(`${apiBase}/receive/${uploadBody.code}`);
  const receiveBody = await receiveResponse.json().catch(() => ({}));
  assert(receiveResponse.ok, `receive failed: ${receiveResponse.status}`);
  assert(receiveBody.type === "files" && receiveBody.files.length === 1, "receive metadata mismatch");
  report("standard receive returns file metadata", true);

  const downloadResponse = await fetch(`${apiBase}/download/${uploadBody.code}/0`);
  assert(downloadResponse.ok, `download failed: ${downloadResponse.status}`);
  const downloaded = Buffer.from(await downloadResponse.arrayBuffer());
  assert(downloaded.equals(content), "downloaded bytes differ from uploaded bytes");
  report("standard download bytes match", true, `${downloaded.length} bytes`);
}

main().catch((error) => {
  report("standard upload/download flow", false, error.message);
  process.exit(1);
});
