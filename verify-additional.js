const { requireApiBase, assert, report } = require("./scripts/verify-lib");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function uploadWithRetry(apiBase, form, maxRetries = 3) {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const response = await fetch(`${apiBase}/upload`, { method: "POST", body: form });
    if (response.status === 429) {
      const body = await response.json().catch(() => ({}));
      const retryAfter = body.retryAfter || 1;
      console.log(`Rate limited, waiting ${retryAfter}s...`);
      await sleep(retryAfter * 1000);
      continue;
    }
    const body = await response.json().catch(() => ({}));
    return { response, body };
  }
  throw new Error("Max retries exceeded for upload");
}

async function downloadWithRetry(apiBase, url, maxRetries = 3) {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const response = await fetch(`${apiBase}${url}`);
    if (response.status === 429) {
      const body = await response.json().catch(() => ({}));
      const retryAfter = body.retryAfter || 1;
      console.log(`Rate limited on download, waiting ${retryAfter}s...`);
      await sleep(retryAfter * 1000);
      continue;
    }
    return response;
  }
  throw new Error("Max retries exceeded for download");
}

async function receiveWithRetry(apiBase, code, maxRetries = 3) {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const response = await fetch(`${apiBase}/receive/${code}`);
    if (response.status === 429) {
      const body = await response.json().catch(() => ({}));
      const retryAfter = body.retryAfter || 1;
      console.log(`Rate limited on receive, waiting ${retryAfter}s...`);
      await sleep(retryAfter * 1000);
      continue;
    }
    return response;
  }
  throw new Error("Max retries exceeded for receive");
}

async function shareTextWithRetry(apiBase, text, maxRetries = 3) {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const response = await fetch(`${apiBase}/share-text`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
    if (response.status === 429) {
      const body = await response.json().catch(() => ({}));
      const retryAfter = body.retryAfter || 1;
      console.log(`Rate limited on share-text, waiting ${retryAfter}s...`);
      await sleep(retryAfter * 1000);
      continue;
    }
    const body = await response.json().catch(() => ({}));
    return { response, body };
  }
  throw new Error("Max retries exceeded for share-text");
}

async function resendWithRetry(apiBase, form, maxRetries = 3) {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const response = await fetch(`${apiBase}/resend`, { method: "POST", body: form });
    if (response.status === 429) {
      const body = await response.json().catch(() => ({}));
      const retryAfter = body.retryAfter || 1;
      console.log(`Rate limited on resend, waiting ${retryAfter}s...`);
      await sleep(retryAfter * 1000);
      continue;
    }
    const body = await response.json().catch(() => ({}));
    return { response, body };
  }
  throw new Error("Max retries exceeded for resend");
}

async function testForwardFunctionality(apiBase) {
  console.log("\n=== Test: Forward functionality ===");
  
  // Upload a file first
  const content = Buffer.from("forward-test-" + "x".repeat(1000));
  const form = new FormData();
  form.append("files", new Blob([content], { type: "text/plain" }), "forward.txt");
  
  const { response, body } = await uploadWithRetry(apiBase, form);
  assert(response.ok, `Upload failed: ${response.status}`);
  const code = body.code;
  console.log(`Original code: ${code}`);
  
  await sleep(2000);
  
  // Receive the file
  const receiveResponse = await receiveWithRetry(apiBase, code);
  assert(receiveResponse.ok, `Receive failed: ${receiveResponse.status}`);
  const receiveBody = await receiveResponse.json().catch(() => ({}));
  assert(receiveBody.files && receiveBody.files.length > 0, "No files in receive response");
  
  const file = receiveBody.files[0];
  console.log(`Received file: ${file.file_name}, URL: ${file.file_url}`);
  
  // Forward the file by uploading it again via the resend endpoint
  // (simulating the Forward button in the UI which calls /resend with recipientCode)
  const forwardForm = new FormData();
  // We need to fetch the file content to forward it
  const fileUrl = file.file_url.startsWith("http") ? file.file_url : `${apiBase}${file.file_url.startsWith("/") ? "" : "/"}${file.file_url}`;
  const fileResponse = await fetch(fileUrl);
  assert(fileResponse.ok, `Failed to fetch file for forwarding: ${fileResponse.status}`);
  const fileBlob = await fileResponse.blob();
  
  forwardForm.append("file", fileBlob, file.file_name);
  forwardForm.append("recipientCode", code);
  
  const { response: forwardResponse, body: forwardBody } = await resendWithRetry(apiBase, forwardForm);
  assert(forwardResponse.ok, `Forward failed: ${forwardResponse.status}`);
  const forwardCode = forwardBody.code;
  console.log(`Forward code: ${forwardCode}`);
  assert(forwardCode !== code, "Forward should generate a new code");
  
  await sleep(2000);
  
  // Verify original still works
  const originalDownload = await downloadWithRetry(apiBase, `/download/${code}/0`);
  assert(originalDownload.ok, `Original download failed: ${originalDownload.status}`);
  const originalContent = Buffer.from(await originalDownload.arrayBuffer());
  assert(originalContent.equals(content), "Original content mismatch after forward");
  
  // Verify forward works
  const forwardDownload = await downloadWithRetry(apiBase, `/download/${forwardCode}/0`);
  assert(forwardDownload.ok, `Forward download failed: ${forwardDownload.status}`);
  const forwardContent = Buffer.from(await forwardDownload.arrayBuffer());
  assert(forwardContent.equals(content), "Forward content mismatch");
  
  // Verify both can be received
  const originalReceive = await receiveWithRetry(apiBase, code);
  assert(originalReceive.ok, `Original receive failed: ${originalReceive.status}`);
  
  const forwardReceive = await receiveWithRetry(apiBase, forwardCode);
  assert(forwardReceive.ok, `Forward receive failed: ${forwardReceive.status}`);
  
  report("forward functionality works end-to-end", true, `${code} -> ${forwardCode}`);
}

async function testForcedCollision(apiBase) {
  console.log("\n=== Test: Forced MongoDB duplicate-key collision ===");
  console.log("Note: Full test requires TEST_FORCED_CODES env var and server restart.");
  console.log("Testing collision handling via resend with existing code...");
  
  // Test that the code generation logic handles collisions properly
  // by making many rapid uploads and verifying all codes are unique
  const codes = new Set();
  const testUploads = 20;
  
  for (let i = 0; i < testUploads; i++) {
    const content = Buffer.from(`collision-test-${i}-${Math.random().toString(36).slice(2)}`);
    const form = new FormData();
    form.append("files", new Blob([content], { type: "text/plain" }), `collision-${i}.txt`);
    
    const { response, body } = await uploadWithRetry(apiBase, form);
    assert(response.ok, `Upload ${i} failed: ${response.status}`);
    const code = body.code;
    
    if (codes.has(code)) {
      throw new Error(`COLLISION DETECTED: ${code} (attempt ${i})`);
    }
    codes.add(code);
    console.log(`Upload ${i}: ${code}`);
    
    await sleep(2000);
  }
  
  assert(codes.size === testUploads, `Expected ${testUploads} unique codes, got ${codes.size}`);
  report("no natural collisions in 20 rapid uploads", true, `${codes.size} unique codes`);
  
  // Test explicit collision via resend
  const content1 = Buffer.from("collision-original");
  const form1 = new FormData();
  form1.append("files", new Blob([content1], { type: "text/plain" }), "collision1.txt");
  
  const { response: colResponse1, body: colBody1 } = await uploadWithRetry(apiBase, form1);
  assert(colResponse1.ok, `First collision upload failed: ${colResponse1.status}`);
  const colCode1 = colBody1.code;
  console.log(`Original collision code: ${colCode1}`);
  
  await sleep(2000);
  
  // Try to resend with the same code - should get a NEW code
  const content2 = Buffer.from("collision-different");
  const form2 = new FormData();
  form2.append("file", new Blob([content2], { type: "text/plain" }), "collision2.txt");
  form2.append("recipientCode", colCode1);
  
  const { response: colResponse2, body: colBody2 } = await resendWithRetry(apiBase, form2);
  assert(colResponse2.ok, `Resend with existing code failed: ${colResponse2.status}`);
  const colCode2 = colBody2.code;
  console.log(`New collision code: ${colCode2}`);
  
  assert(colCode2 !== colCode1, "Resend with existing code must generate new code");
  
  // Verify both files are downloadable and correct
  const colDownload1 = await downloadWithRetry(apiBase, `/download/${colCode1}/0`);
  assert(colDownload1.ok, `Download original collision failed: ${colDownload1.status}`);
  const colDownloaded1 = Buffer.from(await colDownload1.arrayBuffer());
  assert(colDownloaded1.equals(content1), "Original collision content mismatch");
  
  await sleep(2000);
  
  const colDownload2 = await downloadWithRetry(apiBase, `/download/${colCode2}/0`);
  assert(colDownload2.ok, `Download new collision failed: ${colDownload2.status}`);
  const colDownloaded2 = Buffer.from(await colDownload2.arrayBuffer());
  assert(colDownloaded2.equals(content2), "New collision content mismatch");
  
  report("collision handling: resend with existing code generates new code, both files intact", true, `${colCode1} vs ${colCode2}`);
}

async function main() {
  const apiBase = requireApiBase();
  
  await testForcedCollision(apiBase);
  await testForwardFunctionality(apiBase);
  
  console.log("\n=== All additional tests passed ===");
}

main().catch((error) => {
  report("additional tests", false, error.message);
  process.exit(1);
});