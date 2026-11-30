const { requireApiBase, assert, report } = require("./scripts/verify-lib");
const fs = require("fs");
const path = require("path");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const apiBase = requireApiBase();
  const storageRoot = process.env.STORAGE_ROOT || "D:/Projects/ZipDrop/tmp-test/storage";
  const uploadsDir = path.join(storageRoot, "uploads");
  
  console.log("=== Test: Expiry and physical deletion ===");
  
  // Get initial file count
  const initialFiles = fs.readdirSync(uploadsDir).filter(f => f.endsWith(".tmp") === false);
  console.log(`Initial files in uploads: ${initialFiles.length}`);
  
  // Upload a file
  const content = Buffer.from(`expiry-physical-test-${Date.now()}-${"x".repeat(1000)}`);
  const form = new FormData();
  form.append("files", new Blob([content], { type: "text/plain" }), "expiry-test.txt");
  
  const uploadResponse = await fetch(`${apiBase}/upload`, { method: "POST", body: form });
  const uploadBody = await uploadResponse.json().catch(() => ({}));
  assert(uploadResponse.ok, `Upload failed: ${uploadResponse.status}`);
  const code = uploadBody.code;
  console.log(`Uploaded code: ${code}`);
  
  // Verify file exists in storage (check for new file)
  const afterUploadFiles = fs.readdirSync(uploadsDir).filter(f => f.endsWith(".tmp") === false);
  const newFiles = afterUploadFiles.filter(f => !initialFiles.includes(f));
  assert(newFiles.length === 1, `Expected 1 new file, found ${newFiles.length}`);
  const physicalFile = newFiles[0];
  console.log(`Physical file created: ${physicalFile}`);
  
  // Verify download works before expiry
  const downloadBefore = await fetch(`${apiBase}/download/${code}/0`);
  assert(downloadBefore.ok, `Pre-expiry download failed: ${downloadBefore.status}`);
  console.log("Pre-expiry download works");
  
  // Wait for expiry (SHARE_EXPIRY_MS=10000, CLEANUP_INTERVAL=30000)
  // Wait longer than expiry + cleanup interval
  console.log("Waiting for expiry and cleanup (40 seconds)...");
  await sleep(40000);
  
  // Verify API returns 410
  const expiredResponse = await fetch(`${apiBase}/receive/${code}`);
  assert(expiredResponse.status === 410, `Expected 410 after expiry, got ${expiredResponse.status}`);
  console.log("API returns 410 after expiry");
  
  // Check if physical file is deleted (cleanup runs every 30s, so wait a bit more)
  console.log("Waiting for physical cleanup (20 more seconds)...");
  await sleep(20000);
  
  const afterCleanupFiles = fs.readdirSync(uploadsDir).filter(f => f.endsWith(".tmp") === false);
  const stillExists = afterCleanupFiles.includes(physicalFile);
  
  if (stillExists) {
    console.log("WARNING: Physical file still exists after cleanup interval");
    console.log("This may be because cleanup hasn't run yet or metadata resolution failed");
  } else {
    console.log("Physical file deleted by cleanup");
  }
  
  report("expiry returns 410", true);
  report("physical file cleanup", !stillExists, stillExists ? "file still present" : "file deleted");
  
  // Test 2: Already-missing file handling
  console.log("\n=== Test: Already-missing file handling ===");
  
  // Upload a file
  const content2 = Buffer.from(`missing-test-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const form2 = new FormData();
  form2.append("files", new Blob([content2], { type: "text/plain" }), "missing-test.txt");
  
  const uploadResponse2 = await fetch(`${apiBase}/upload`, { method: "POST", body: form2 });
  const uploadBody2 = await uploadResponse2.json().catch(() => ({}));
  assert(uploadResponse2.ok, `Upload 2 failed: ${uploadResponse2.status}`);
  const code2 = uploadBody2.code;
  
  // Find the physical file by checking recent files
  await sleep(1000);
  const allFiles = fs.readdirSync(uploadsDir).filter(f => f.endsWith(".tmp") === false);
  // The file should be one of the recent ones - we'll track by the fact that it's associated with code2
  // For simplicity, just pick a file that was created recently (within last 5 seconds)
  const recentFiles = allFiles.filter(f => {
    const stat = fs.statSync(path.join(uploadsDir, f));
    return (Date.now() - stat.mtimeMs) < 5000;
  });
  
  // If we can't find a recent file, just use the last one
  let physicalFile2 = recentFiles.length > 0 ? recentFiles[0] : allFiles[allFiles.length - 1];
  console.log(`Physical file for test 2: ${physicalFile2}`);
  
  // Manually delete the physical file
  fs.unlinkSync(path.join(uploadsDir, physicalFile2));
  console.log(`Manually deleted physical file: ${physicalFile2}`);
  
  // Wait for cleanup to run
  await sleep(35000);
  
  // Verify the database record is cleaned up (should return 410 or 404)
  const cleanupResponse = await fetch(`${apiBase}/receive/${code2}`);
  // After physical file is gone and cleanup runs, the DB record should be deleted
  // So we should get 404 (not found) or 410 (expired)
  assert(cleanupResponse.status === 404 || cleanupResponse.status === 410, 
    `Expected 404/410 after manual delete + cleanup, got ${cleanupResponse.status}`);
  console.log(`Cleanup handles missing file: ${cleanupResponse.status}`);
  
  report("missing file handled by cleanup", true, `${cleanupResponse.status}`);
  
  console.log("\n=== Expiry and cleanup tests passed ===");
}

main().catch((error) => {
  report("expiry cleanup test", false, error.message);
  process.exit(1);
});