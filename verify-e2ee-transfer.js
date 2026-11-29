const crypto = require("crypto");
const {
  E2EE_VERSION,
  TAG_SIZE,
  NONCE_SIZE,
  requireApiBase,
  assert,
  base64UrlEncode,
  base64UrlDecode,
  buildHeader,
  parseHeader,
  textAad,
  importRawKey,
  encryptChunk,
  decryptChunk,
  createUploadSession,
  uploadChunk,
  finalizeUpload,
  abortUpload,
  report,
} = require("./scripts/verify-lib");

async function readAll(response) {
  const reader = response.body.getReader();
  const parts = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(Buffer.from(value));
    total += value.length;
  }
  return Buffer.concat(parts, total);
}

async function main() {
  const apiBase = requireApiBase();
  const fileName = `e2ee-${Date.now()}.txt`;
  const content = Buffer.from(`client encrypted payload ${Date.now()} ${"x".repeat(20000)}`, "utf8");
  const chunkSize = 1024 * 1024;
  const keyRaw = crypto.randomBytes(32);
  const nonce = crypto.randomBytes(NONCE_SIZE);
  const key = await importRawKey(keyRaw);
  const { header, chunkCount, chunkSizes } = buildHeader({ fileName, fileSize: content.length, chunkSize, nonce });
  const ciphertextSizes = chunkSizes.map((size) => size + TAG_SIZE);

  const session = await createUploadSession(apiBase, {
    fileName,
    fileSize: content.length,
    mimeType: "text/plain",
    chunkCount,
    chunkSize,
    header: base64UrlEncode(header),
    ciphertextSizes,
  });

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
      await uploadChunk(apiBase, session.sessionId, index, cipher, session.uploadToken);
    }

    const finalized = await finalizeUpload(apiBase, session.sessionId, chunkCount, session.uploadToken);
    assert(finalized.code === session.fileId, "finalize returned unexpected code");
    report("E2EE session upload completed", true, finalized.code);

    const receiveResponse = await fetch(`${apiBase}/receive/${finalized.code}`);
    const receiveBody = await receiveResponse.json().catch(() => ({}));
    assert(receiveResponse.ok, `receive failed: ${receiveResponse.status}`);
    assert(receiveBody.type === "files" && receiveBody.e2ee === true, "receive did not identify E2EE files");
    assert(receiveBody.files[0].file_name === fileName, "file name metadata mismatch");
    report("receive exposes only encrypted file descriptors", true);

    const downloadResponse = await fetch(`${apiBase}/download-e2ee/${finalized.code}/0`);
    assert(downloadResponse.ok, `E2EE download failed: ${downloadResponse.status}`);
    const ciphertext = await readAll(downloadResponse);
    const parsed = parseHeader(ciphertext);
    assert(parsed.fileName === fileName && parsed.fileSize === content.length, "downloaded header mismatch");

    const decryptedParts = [];
    let offset = parsed.headerSize;
    for (let index = 0; index < parsed.chunkCount; index++) {
      const cipherLength = parsed.chunkSizes[index] + TAG_SIZE;
      const chunk = ciphertext.subarray(offset, offset + cipherLength);
      offset += cipherLength;
      const plain = await decryptChunk(key, chunk, parsed.nonce, {
        version: parsed.version,
        index,
        count: parsed.chunkCount,
        fileSize: parsed.fileSize,
        fileName: parsed.fileName,
        plainLength: parsed.chunkSizes[index],
        cipherLength,
      });
      decryptedParts.push(plain);
    }
    assert(offset === ciphertext.length, "trailing ciphertext after final chunk");
    assert(Buffer.concat(decryptedParts).equals(content), "decrypted file differs from original");
    report("streamed E2EE file decrypts to original bytes", true);

    const text = `secret text ${Date.now()}`;
    const textBytes = Buffer.from(text, "utf8");
    const textNonce = crypto.randomBytes(NONCE_SIZE);
    const textNonceB64 = base64UrlEncode(textNonce);
    const encryptedText = Buffer.from(await crypto.webcrypto.subtle.encrypt({
      name: "AES-GCM",
      iv: textNonce,
      tagLength: TAG_SIZE * 8,
      additionalData: textAad(E2EE_VERSION, textNonceB64, textBytes.length),
    }, key, textBytes));
    const encrypted = {
      version: E2EE_VERSION,
      nonce: textNonceB64,
      ciphertext: base64UrlEncode(encryptedText.subarray(0, encryptedText.length - TAG_SIZE)),
      authTag: base64UrlEncode(encryptedText.subarray(encryptedText.length - TAG_SIZE)),
      originalLength: textBytes.length,
    };

    const shareResponse = await fetch(`${apiBase}/share-text-e2ee`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ encrypted }),
    });
    const shareBody = await shareResponse.json().catch(() => ({}));
    assert(shareResponse.ok, `E2EE text share failed: ${shareResponse.status}`);
    assert(!("key" in shareBody) && !("text" in shareBody), "server response exposed key or plaintext");

    const receiveTextResponse = await fetch(`${apiBase}/receive-text-e2ee/${shareBody.code}`);
    const envelope = await receiveTextResponse.json().catch(() => ({}));
    assert(receiveTextResponse.ok && envelope.type === "encrypted-text", "E2EE text envelope missing");
    assert(!("text" in envelope), "server returned plaintext text");
    report("E2EE text share returns ciphertext only", true, shareBody.code);

    const combined = Buffer.concat([base64UrlDecode(envelope.encrypted.ciphertext), base64UrlDecode(envelope.encrypted.authTag)]);
    const decryptedText = Buffer.from(await crypto.webcrypto.subtle.decrypt({
      name: "AES-GCM",
      iv: base64UrlDecode(envelope.encrypted.nonce),
      tagLength: TAG_SIZE * 8,
      additionalData: textAad(envelope.encrypted.version, envelope.encrypted.nonce, envelope.encrypted.originalLength),
    }, key, combined)).toString("utf8");
    assert(decryptedText === text, "decrypted text differs from original");
    report("E2EE text decrypts with browser-held key only", true);
  } finally {
    await abortUpload(apiBase, session.sessionId, session.uploadToken);
  }
}

main().catch((error) => {
  report("E2EE transfer flow", false, error.message);
  process.exit(1);
});
