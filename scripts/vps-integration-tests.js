const crypto = require("crypto");
const fs = require("fs");
const http = require("http");
const path = require("path");
const {
  E2EE_VERSION,
  TAG_SIZE,
  assert,
  sleep,
  randomHex,
  joinUrl,
  request,
  base64UrlEncode,
  buildClientHeader,
  parseClientHeader,
  importRawKey,
  encryptChunk,
  decryptChunk,
  createUploadSession,
  uploadChunk,
  finalizeSession,
  abortSession,
  uploadPlainFiles,
  openSlowUpload,
  openPartialChunkUpload,
  fillPattern,
  readZip,
  listFilesRecursive,
  fileNames,
  difference,
  mutateByte,
  restoreBytes,
  parseServerEncryptedFile,
} = require("./vps-integration-lib");

function sha256(buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

async function makeE2eeUpload(ctx, { fileName, content, chunkSize = ctx.config.chunkSize }) {
  const keyRaw = crypto.randomBytes(32);
  const nonce = crypto.randomBytes(12);
  const key = await importRawKey(keyRaw);
  const { header, chunkCount, chunkSizes } = buildClientHeader({ fileName, fileSize: content.length, chunkSize, nonce });
  const session = await createUploadSession(
    ctx.api,
    {
      fileName,
      fileSize: content.length,
      mimeType: "application/octet-stream",
      chunkCount,
      chunkSize,
      header: base64UrlEncode(header),
      ciphertextSizes: chunkSizes.map((size) => size + TAG_SIZE),
    },
    ctx.config.timeoutMs
  );
  let uploaded = 0;
  try {
    for (let index = 0; index < chunkCount; index++) {
      const start = index * chunkSize;
      const plain = content.subarray(start, start + chunkSizes[index]);
      const cipher = await encryptChunk(key, plain, nonce, {
        version: E2EE_VERSION,
        index,
        count: chunkCount,
        fileSize: content.length,
        fileName,
        plainLength: plain.length,
        cipherLength: plain.length + TAG_SIZE,
      });
      await uploadChunk(ctx.api, session.sessionId, index, cipher, session.uploadToken, ctx.config.timeoutMs);
      uploaded++;
    }
    const finalized = await finalizeSession(
      ctx.api,
      session.sessionId,
      chunkCount,
      session.uploadToken,
      ctx.config.timeoutMs
    );
    assert(finalized.code === session.fileId, "finalize returned an unexpected code");
    return { key, nonce, chunkCount, chunkSizes, fileName, session, code: finalized.code, uploaded };
  } catch (error) {
    await abortSession(ctx.api, session.sessionId, session.uploadToken);
    throw error;
  }
}

async function openSlowDownload(apiBase, route, timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Slow download did not produce response headers")), timeoutMs);
    const req = http.get(new URL(joinUrl(apiBase, route)), (res) => {
      clearTimeout(timer);
      resolve({
        res,
        close() {
          res.destroy();
          req.destroy();
        },
      });
    });
    req.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

async function expectDecryptFailure(key, cipher, nonce, meta, label) {
  let plaintext;
  try {
    plaintext = await decryptChunk(key, cipher, nonce, meta);
  } catch {
    return;
  }
  assert(!plaintext.includes(Buffer.from("ZIPDROP_SYNTHETIC_SENTINEL")), `${label} leaked plaintext`);
  throw new Error(`${label} decryption unexpectedly succeeded`);
}

function buildSyntheticPdf(pageCount = 24) {
  const chunks = [];
  const offsets = [];
  let offset = 0;
  const push = (text) => {
    const buffer = Buffer.from(text, "latin1");
    offsets.push(offset);
    chunks.push(buffer);
    offset += buffer.length;
  };
  const fontRef = 3 + pageCount * 2;
  push("%PDF-1.4\n");
  push("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  const kids = Array.from({ length: pageCount }, (_, index) => `${3 + index} 0 R`).join(" ");
  push(`2 0 obj\n<< /Type /Pages /Kids [${kids}] /Count ${pageCount} >>\nendobj\n`);
  for (let i = 0; i < pageCount; i++) {
    push(
      `${3 + i} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontRef} 0 R >> >> /Contents ${3 + pageCount + i} 0 R >>\nendobj\n`
    );
  }
  for (let i = 0; i < pageCount; i++) {
    const stream = `BT /F1 18 Tf 72 720 Td (Synthetic page ${i + 1}) Tj ET`;
    push(
      `${3 + pageCount + i} 0 obj\n<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream\nendobj\n`
    );
  }
  push(`${fontRef} 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n`);
  const xrefOffset = offset;
  let xref = `xref\n0 ${fontRef + 1}\n0000000000 65535 f \n`;
  for (let ref = 1; ref <= fontRef; ref++) {
    xref += `${String(offsets[ref]).padStart(10, "0")} 00000 n \n`;
  }
  push(xref);
  push(`trailer\n<< /Size ${fontRef + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);
  return Buffer.concat(chunks);
}

async function runExact1Gb(ctx) {
  const size = 1000000000;
  const chunkSize = ctx.config.chunkSize;
  const fileName = `exact-${size}-bytes.bin`;
  const nonce = crypto.randomBytes(12);
  const key = await importRawKey(crypto.randomBytes(32));
  const { header, chunkCount, chunkSizes } = buildClientHeader({ fileName, fileSize: size, chunkSize, nonce });
  const session = await createUploadSession(
    ctx.api,
    {
      fileName,
      fileSize: size,
      mimeType: "application/octet-stream",
      chunkCount,
      chunkSize,
      header: base64UrlEncode(header),
      ciphertextSizes: chunkSizes.map((value) => value + TAG_SIZE),
    },
    ctx.config.timeoutMs
  );
  const uploadHash = crypto.createHash("sha256");
  try {
    for (let index = 0; index < chunkCount; index++) {
      const plain = fillPattern(Buffer.allocUnsafe(chunkSizes[index]), index);
      uploadHash.update(plain);
      const cipher = await encryptChunk(key, plain, nonce, {
        version: E2EE_VERSION,
        index,
        count: chunkCount,
        fileSize: size,
        fileName,
        plainLength: plain.length,
        cipherLength: plain.length + TAG_SIZE,
      });
      await uploadChunk(ctx.api, session.sessionId, index, cipher, session.uploadToken, ctx.config.timeoutMs);
      if ((index + 1) % 100 === 0 || index === chunkCount - 1) {
        ctx.progress(`exact-1gb upload ${index + 1}/${chunkCount}`);
      }
    }
    const finalized = await finalizeSession(
      ctx.api,
      session.sessionId,
      chunkCount,
      session.uploadToken,
      ctx.config.timeoutMs
    );

    const response = await fetch(joinUrl(ctx.api, `/download-e2ee/${finalized.code}/0`), {
      signal: AbortSignal.timeout(ctx.config.timeoutMs),
    });
    assert(response.ok, `1GB download failed: ${response.status}`);
    const reader = response.body.getReader();
    let pending = Buffer.alloc(0);
    let parsed = null;
    const append = (value) => {
      const chunk = Buffer.from(value);
      pending = pending.length === 0 ? chunk : Buffer.concat([pending, chunk]);
    };
    while (!parsed) {
      const { done, value } = await reader.read();
      assert(!done && value, "Download ended before header was complete");
      append(value);
      if (pending.length < 19) continue;
      const sizesOffset = 19 + pending.readUInt16BE(17) + pending.readUInt32BE(1);
      if (pending.length < sizesOffset + 4) continue;
      const count = pending.readUInt32BE(sizesOffset);
      const minimum = sizesOffset + 4 + count * 8;
      if (pending.length < minimum) continue;
      parsed = parseClientHeader(pending.subarray(0, minimum));
      pending = pending.subarray(minimum);
    }

    const downloadHash = crypto.createHash("sha256");
    let index = 0;
    let byteCount = 0;
    const consume = async () => {
      while (index < parsed.chunkCount && pending.length >= parsed.chunkSizes[index] + TAG_SIZE) {
        const cipherLength = parsed.chunkSizes[index] + TAG_SIZE;
        const cipher = pending.subarray(0, cipherLength);
        pending = pending.subarray(cipherLength);
        const plain = await decryptChunk(key, cipher, parsed.nonce, {
          version: parsed.version,
          index,
          count: parsed.chunkCount,
          fileSize: parsed.fileSize,
          fileName: parsed.fileName,
          plainLength: parsed.chunkSizes[index],
          cipherLength,
        });
        assert(plain.length === parsed.chunkSizes[index], `Decrypted chunk ${index} length mismatch`);
        downloadHash.update(plain);
        byteCount += plain.length;
        index++;
        if (index % 100 === 0 || index === parsed.chunkCount) {
          ctx.progress(`exact-1gb download ${index}/${parsed.chunkCount}`);
        }
      }
    };
    await consume();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      append(value);
      await consume();
    }
    assert(pending.length === 0, `${pending.length} trailing ciphertext bytes`);
    assert(index === parsed.chunkCount, `Missing chunks: ${index}/${parsed.chunkCount}`);
    assert(byteCount === size, `Decrypted ${byteCount} bytes, expected ${size}`);
    assert(parsed.fileSize === size, `Header file size ${parsed.fileSize} != ${size}`);
    const uploadDigest = uploadHash.digest("hex");
    const downloadDigest = downloadHash.digest("hex");
    assert(uploadDigest === downloadDigest, "Upload and download SHA-256 digests differ");
    return `1000000000 bytes, SHA-256 ${downloadDigest}`;
  } finally {
    await abortSession(ctx.api, session.sessionId, session.uploadToken);
  }
}

async function runZipIntegrity(ctx) {
  const files = [
    { name: "alpha.bin", buffer: Buffer.from("zipdrop synthetic alpha\n".repeat(2048), "utf8") },
    { name: "beta.bin", buffer: fillPattern(Buffer.allocUnsafe(65537), 7) },
    { name: "gamma.bin", buffer: fillPattern(Buffer.allocUnsafe(131072), 19) },
  ];
  const uploaded = await uploadPlainFiles(ctx.api, files, ctx.config.timeoutMs);
  const code = uploaded.code;
  ctx.zipCode = code;
  assert(Array.isArray(uploaded.files) && uploaded.files.length === files.length, "Upload response file count mismatch");
  const response = await request(ctx.api, `/download-zip/${code}`, { timeoutMs: ctx.config.timeoutMs, maxBodyBytes: 32 * 1024 * 1024 });
  assert(response.ok, `ZIP download failed: ${response.status} ${response.text}`);
  const entries = readZip(response.buffer);
  assert(entries.size === files.length, `ZIP entry count ${entries.size} != ${files.length}`);
  for (const file of files) {
    const extracted = entries.get(file.name);
    assert(extracted, `ZIP entry ${file.name} missing`);
    assert(extracted.length === file.buffer.length, `ZIP entry ${file.name} size mismatch`);
    assert(sha256(extracted) === sha256(file.buffer), `ZIP entry ${file.name} SHA-256 mismatch`);
  }
  return `${files.length} entries verified, code ${code}`;
}

async function runUploadConcurrency(ctx) {
  const holders = [];
  try {
    for (let i = 0; i < ctx.config.maxUploads; i++) {
      holders.push(openSlowUpload(ctx.api, { name: `holder-${i}.bin`, bytes: 65536 }));
    }
    await sleep(800);
    const form = new FormData();
    form.append("files", new Blob([Buffer.alloc(1024, 0x11)], { type: "application/octet-stream" }), "probe.bin");
    const probe = await request(ctx.api, "/upload", { method: "POST", body: form, timeoutMs: 15000 });
    assert(probe.status === 429, `Expected HTTP 429 for concurrent upload, got ${probe.status}`);
    const body = probe.json();
    assert(body.code === "UPLOAD_CONCURRENCY_LIMIT", `Unexpected 429 code: ${body.code || "missing"}`);
    const retryAfter = probe.headers.get("retry-after");
    assert(retryAfter && Number(retryAfter) > 0, "Missing or invalid Retry-After header");
    return `${ctx.config.maxUploads} held slots, 429 ${body.code}, Retry-After ${retryAfter}`;
  } finally {
    for (const holder of holders) holder.close();
    await sleep(300);
  }
}

async function runDownloadConcurrency(ctx) {
  const payload = fillPattern(Buffer.allocUnsafe(8 * 1024 * 1024), 3);
  const uploaded = await uploadPlainFiles(ctx.api, [{ name: "download-holder.bin", buffer: payload }], ctx.config.timeoutMs);
  const code = uploaded.code;
  const holders = [];
  try {
    for (let i = 0; i < ctx.config.maxDownloads; i++) {
      holders.push(await openSlowDownload(ctx.api, `/download-zip/${code}`));
    }
    const probe = await request(ctx.api, `/download-zip/${code}`, {
      timeoutMs: 15000,
      maxBodyBytes: 32 * 1024 * 1024,
    });
    assert(probe.status === 429, `Expected HTTP 429 for concurrent download, got ${probe.status}`);
    const body = probe.json();
    assert(body.code === "DOWNLOAD_CONCURRENCY_LIMIT", `Unexpected 429 code: ${body.code || "missing"}`);
    const retryAfter = probe.headers.get("retry-after");
    assert(retryAfter && Number(retryAfter) > 0, "Missing or invalid Retry-After header");
    return `${ctx.config.maxDownloads} held slots, 429 ${body.code}, Retry-After ${retryAfter}`;
  } finally {
    for (const holder of holders) holder.close();
    await sleep(300);
  }
}

async function runProcessingConcurrency(ctx) {
  const total = ctx.config.processingLimit + 1;
  const pdf = buildSyntheticPdf(32);
  const controllers = [];
  const tasks = [];
  for (let i = 0; i < total; i++) {
    const controller = new AbortController();
    controllers.push(controller);
    const form = new FormData();
    form.append("file", new Blob([pdf], { type: "application/pdf" }), `synthetic-${i}.pdf`);
    tasks.push(
      fetch(joinUrl(ctx.api, "/convert-pdf-to-docx"), {
        method: "POST",
        body: form,
        signal: controller.signal,
      })
        .then(async (response) => {
          await response.arrayBuffer().catch(() => undefined);
          return response.status;
        })
        .catch(() => 0)
    );
  }
  let timer = null;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => resolve(null), 30000);
  });
  let statuses;
  try {
    statuses = await Promise.race([Promise.all(tasks), timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
  if (!statuses) {
    controllers.forEach((controller) => controller.abort());
    throw new Error(`Processing jobs did not settle within 30s (limit ${ctx.config.processingLimit})`);
  }
  const rejected = statuses.filter((status) => status === 429).length;
  assert(rejected > 0, `Expected HTTP 429 when ${total} jobs exceed limit ${ctx.config.processingLimit}; got [${statuses.join(",")}]`);
  return `${total} jobs sent, ${rejected} rejected with HTTP 429`;
}

async function runQuota(ctx) {
  const fileName = `quota-${randomHex(4)}.bin`;
  const nonce = crypto.randomBytes(12);
  const chunkSize = ctx.config.chunkSize;
  const { header, chunkCount, chunkSizes } = buildClientHeader({
    fileName,
    fileSize: ctx.config.quotaProbeBytes,
    chunkSize,
    nonce,
  });
  let session = null;
  try {
    session = await createUploadSession(ctx.quotaApi, {
      fileName,
      fileSize: ctx.config.quotaProbeBytes,
      mimeType: "application/octet-stream",
      chunkCount,
      chunkSize,
      header: base64UrlEncode(header),
      ciphertextSizes: chunkSizes.map((size) => size + TAG_SIZE),
    });
  } catch (error) {
    assert(error.status === 507, `Expected HTTP 507 for quota rejection, got ${error.status || error.message}`);
    assert(error.body && error.body.code === "QUOTA_EXCEEDED", `Unexpected quota error code: ${error.body?.code || "missing"}`);
    return `HTTP 507 ${error.body.code} for ${ctx.config.quotaProbeBytes}-byte reservation`;
  }
  await abortSession(ctx.quotaApi, session.sessionId, session.uploadToken);
  throw new Error(`Quota accepted a ${ctx.config.quotaProbeBytes}-byte reservation`);
}

async function runMinFreeDisk(ctx) {
  const fileName = `disk-${randomHex(4)}.bin`;
  const nonce = crypto.randomBytes(12);
  const chunkSize = Math.min(ctx.config.chunkSize, ctx.config.minDiskProbeBytes);
  const { header, chunkCount, chunkSizes } = buildClientHeader({
    fileName,
    fileSize: ctx.config.minDiskProbeBytes,
    chunkSize,
    nonce,
  });
  let session = null;
  try {
    session = await createUploadSession(ctx.diskApi, {
      fileName,
      fileSize: ctx.config.minDiskProbeBytes,
      mimeType: "application/octet-stream",
      chunkCount,
      chunkSize,
      header: base64UrlEncode(header),
      ciphertextSizes: chunkSizes.map((size) => size + TAG_SIZE),
    });
  } catch (error) {
    assert(error.status === 507, `Expected HTTP 507 for minimum free disk rejection, got ${error.status || error.message}: ${error.message}`);
    return `HTTP 507 for ${ctx.config.minDiskProbeBytes}-byte reservation`;
  }
  await abortSession(ctx.diskApi, session.sessionId, session.uploadToken);
  throw new Error("Minimum free disk guard accepted an upload");
}

async function runExpiryDeletion(ctx) {
  assert(ctx.storageDir, "expiry-deletion requires --storage-dir or --launch");
  const uploadsDir = path.join(ctx.storageDir, "uploads");
  const before = fileNames(await listFilesRecursive(uploadsDir));
  const content = Buffer.from(`expiry synthetic ${randomHex(8)}`, "utf8");
  const uploaded = await uploadPlainFiles(ctx.expiryApi, [{ name: "expiry.bin", buffer: content }], ctx.config.timeoutMs);
  const code = uploaded.code;
  const active = await request(ctx.expiryApi, `/download/${code}/0`, { timeoutMs: ctx.config.timeoutMs });
  assert(active.ok, `Pre-expiry download failed: ${active.status}`);
  assert(sha256(active.buffer) === sha256(content), "Pre-expiry content mismatch");
  const created = difference(fileNames(await listFilesRecursive(uploadsDir)), before);
  assert(created.length === 1, `Expected one new physical file, found ${created.length}`);
  const physicalPath = path.join(uploadsDir, created[0]);
  await sleep(ctx.config.expiryWaitMs);
  const expired = await request(ctx.expiryApi, `/download/${code}/0`, { timeoutMs: 15000 });
  assert(expired.status === 410, `Expected HTTP 410 after expiry, got ${expired.status}`);
  let removed = false;
  for (let attempt = 0; attempt < 30; attempt++) {
    if (!fs.existsSync(physicalPath)) {
      removed = true;
      break;
    }
    await sleep(500);
  }
  assert(removed, `Expired physical file still present: ${physicalPath}`);
  return `410 EXPIRED and physical file ${created[0]} deleted`;
}

async function runRestartRecovery(ctx) {
  assert(ctx.restart, "restart-recovery requires --restart-container or --launch");
  const content = fillPattern(Buffer.allocUnsafe(262144), 11);
  const uploaded = await uploadPlainFiles(ctx.api, [{ name: "restart.bin", buffer: content }], ctx.config.timeoutMs);
  const code = uploaded.code;
  await ctx.restart();
  let healthy = false;
  for (let attempt = 0; attempt < 60; attempt++) {
    const response = await request(ctx.api, "/health", { timeoutMs: 3000 }).catch(() => null);
    if (response && response.ok) {
      healthy = true;
      break;
    }
    await sleep(500);
  }
  assert(healthy, "Backend did not become healthy after restart");
  const downloaded = await request(ctx.api, `/download/${code}/0`, { timeoutMs: ctx.config.timeoutMs, maxBodyBytes: 4 * 1024 * 1024 });
  assert(downloaded.ok, `Download after restart failed: ${downloaded.status}`);
  assert(sha256(downloaded.buffer) === sha256(content), "Content changed across restart");
  return `code ${code} survived restart with SHA-256 ${sha256(content)}`;
}

async function runInterruptedUpload(ctx) {
  assert(ctx.storageDir, "interrupted-upload requires --storage-dir or --launch");
  const partialDir = path.join(ctx.storageDir, "partial");
  const before = fileNames(await listFilesRecursive(partialDir));
  const fileName = `interrupted-${randomHex(4)}.bin`;
  const content = fillPattern(Buffer.allocUnsafe(512 * 1024), 23);
  const nonce = crypto.randomBytes(12);
  const chunkSize = ctx.config.chunkSize;
  const { header, chunkCount, chunkSizes } = buildClientHeader({ fileName, fileSize: content.length, chunkSize, nonce });
  const session = await createUploadSession(ctx.api, {
    fileName,
    fileSize: content.length,
    mimeType: "application/octet-stream",
    chunkCount,
    chunkSize,
    header: base64UrlEncode(header),
    ciphertextSizes: chunkSizes.map((size) => size + TAG_SIZE),
  });
  let req = null;
  try {
    const cipher = await encryptChunk(await importRawKey(crypto.randomBytes(32)), content, nonce, {
      version: E2EE_VERSION,
      index: 0,
      count: chunkCount,
      fileSize: content.length,
      fileName,
      plainLength: content.length,
      cipherLength: content.length + TAG_SIZE,
    });
    req = openPartialChunkUpload(ctx.api, session.sessionId, 0, session.uploadToken, cipher, 0.4);
    await sleep(600);
    const during = difference(fileNames(await listFilesRecursive(partialDir)), before);
    assert(during.length === 1, `Expected one partial file during interrupted upload, found ${during.length}`);
  } finally {
    if (req) req.destroy();
    await abortSession(ctx.api, session.sessionId, session.uploadToken);
  }
  await sleep(500);
  const after = difference(fileNames(await listFilesRecursive(partialDir)), before);
  assert(after.length === 0, `Partial files remained after abort: ${after.join(",")}`);
  return "interrupted partial removed after session abort";
}

async function runRateLimit(ctx) {
  let code = ctx.zipCode;
  if (!code) {
    const uploaded = await uploadPlainFiles(ctx.api, [
      { name: "rate.bin", buffer: Buffer.from("rate limit synthetic payload", "utf8") },
    ], ctx.config.timeoutMs);
    code = uploaded.code;
  }
  for (let attempt = 1; attempt <= ctx.config.rateBurst; attempt++) {
    const response = await request(ctx.api, `/download-zip/${code}`, {
      timeoutMs: 30000,
      maxBodyBytes: 32 * 1024 * 1024,
    });
    if (response.status === 429) {
      const retryAfter = response.headers.get("retry-after");
      assert(retryAfter && Number(retryAfter) > 0, "429 rate-limit response missing positive Retry-After header");
      return `HTTP 429 after ${attempt} requests, Retry-After ${retryAfter}`;
    }
    assert(response.ok, `Unexpected HTTP ${response.status} during rate-limit burst`);
  }
  throw new Error(`No HTTP 429 after ${ctx.config.rateBurst} download requests`);
}

async function runEncryptionTamper(ctx) {
  assert(ctx.storageDir, "encryption-tamper server-side checks require --storage-dir or --launch");
  const sentinel = "ZIPDROP_SYNTHETIC_SENTINEL_DO_NOT_LEAK";
  const content = Buffer.from(`${sentinel}-${randomHex(8)}`, "utf8");
  const e2ee = await makeE2eeUpload(ctx, { fileName: "tamper-e2ee.bin", content });
  try {
    const response = await request(ctx.api, `/download-e2ee/${e2ee.code}/0`, {
      timeoutMs: ctx.config.timeoutMs,
      maxBodyBytes: 4 * 1024 * 1024,
    });
    assert(response.ok, `E2EE download failed: ${response.status}`);
    const parsed = parseClientHeader(response.buffer);
    const cipherLength = parsed.chunkSizes[0] + TAG_SIZE;
    const meta = {
      version: parsed.version,
      index: 0,
      count: parsed.chunkCount,
      fileSize: parsed.fileSize,
      fileName: parsed.fileName,
      plainLength: parsed.chunkSizes[0],
      cipherLength,
    };
    const ciphertextTampered = Buffer.from(response.buffer);
    ciphertextTampered[parsed.headerSize] ^= 0x01;
    await expectDecryptFailure(
      e2ee.key,
      ciphertextTampered.subarray(parsed.headerSize, parsed.headerSize + cipherLength),
      parsed.nonce,
      meta,
      "ciphertext mutation"
    );
    const tagTampered = Buffer.from(response.buffer);
    tagTampered[parsed.headerSize + cipherLength - 1] ^= 0x01;
    await expectDecryptFailure(
      e2ee.key,
      tagTampered.subarray(parsed.headerSize, parsed.headerSize + cipherLength),
      parsed.nonce,
      meta,
      "auth tag mutation"
    );
  } finally {
    await abortSession(ctx.api, e2ee.session.sessionId, e2ee.session.uploadToken);
  }

  const uploadsDir = path.join(ctx.storageDir, "uploads");
  const before = fileNames(await listFilesRecursive(uploadsDir));
  const uploaded = await uploadPlainFiles(ctx.api, [{ name: "tamper-server.bin", buffer: content }], ctx.config.timeoutMs);
  const code = uploaded.code;
  const created = difference(fileNames(await listFilesRecursive(uploadsDir)), before);
  assert(created.length === 1, `Expected one new physical file for tamper test, found ${created.length}`);
  const physicalPath = path.join(uploadsDir, created[0]);
  const original = await fs.promises.readFile(physicalPath);
  const layout = parseServerEncryptedFile(original);
  try {
    await mutateByte(physicalPath, layout.ciphertextStart);
    const first = await request(ctx.api, `/download/${code}/0`, { timeoutMs: 15000 });
    assert(first.status >= 400, `Ciphertext mutation still returned HTTP ${first.status}`);
    assert(!first.text.includes(sentinel), "Ciphertext mutation leaked plaintext");

    await restoreBytes(physicalPath, original);
    await mutateByte(physicalPath, layout.authTagOffset);
    const second = await request(ctx.api, `/download/${code}/0`, { timeoutMs: 15000 });
    assert(second.status >= 400, `Auth tag mutation still returned HTTP ${second.status}`);
    assert(!second.text.includes(sentinel), "Auth tag mutation leaked plaintext");
  } finally {
    await restoreBytes(physicalPath, original);
  }
  return "E2EE and server-side ciphertext/auth-tag mutations rejected without plaintext";
}

const TESTS = [
  { name: "exact-1gb", requires: "Docker/Linux recommended for loopback throughput", run: runExact1Gb },
  { name: "zip-integrity", requires: "API only", run: runZipIntegrity },
  { name: "upload-concurrency", requires: "API only", run: runUploadConcurrency },
  { name: "download-concurrency", requires: "API only", run: runDownloadConcurrency },
  { name: "processing-concurrency", requires: "Docker image with conversion tooling", run: runProcessingConcurrency },
  { name: "quota", requires: "Isolated backend with small STORAGE_QUOTA", run: runQuota },
  { name: "min-free-disk", requires: "Isolated backend with raised MIN_FREE_DISK_BYTES", run: runMinFreeDisk },
  { name: "expiry-deletion", requires: "Linux/Docker plus mounted storage dir", run: runExpiryDeletion },
  { name: "restart-recovery", requires: "Linux/Docker plus persistent Mongo/storage", run: runRestartRecovery },
  { name: "interrupted-upload", requires: "Linux/Docker plus mounted storage dir", run: runInterruptedUpload },
  { name: "encryption-tamper", requires: "Linux/Docker plus mounted storage dir for server-side mutation", run: runEncryptionTamper },
  { name: "rate-limit", requires: "API only; run last (15-minute block)", run: runRateLimit },
];

module.exports = { TESTS };
