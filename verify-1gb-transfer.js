const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");
const {
  TAG_SIZE,
  NONCE_SIZE,
  requireApiBase,
  getArg,
  assert,
  base64UrlEncode,
  buildHeader,
  parseHeader,
  importRawKey,
  encryptChunk,
  decryptChunk,
  createUploadSession,
  uploadChunk,
  finalizeUpload,
  abortUpload,
  report,
} = require("./scripts/verify-lib");

const MAX_FILE_SIZE = 1000000000;

function fillPattern(buffer, seed) {
  for (let i = 0; i < buffer.length; i++) {
    buffer[i] = (i + seed * 31) & 0xff;
  }
}

function hashBuffer(hash, buffer) {
  hash.update(buffer);
}

async function writeAll(stream, buffer) {
  if (stream.write(buffer)) return;
  await new Promise((resolve, reject) => {
    const cleanup = () => {
      stream.off("drain", onDrain);
      stream.off("error", onError);
    };
    const onDrain = () => {
      cleanup();
      resolve();
    };
    const onError = (error) => {
      cleanup();
      reject(error);
    };
    stream.once("drain", onDrain);
    stream.once("error", onError);
  });
}

async function main() {
  const apiBase = requireApiBase();
  const size = parseInt(getArg("size", String(MAX_FILE_SIZE)), 10);
  const chunkSize = parseInt(getArg("chunk-size", String(2 * 1024 * 1024)), 10);
  assert(Number.isInteger(size) && size > 0 && size <= MAX_FILE_SIZE, `--size must be 1..${MAX_FILE_SIZE}`);
  assert(chunkSize >= 1024 * 1024 && chunkSize <= 4 * 1024 * 1024, "chunk size must be 1-4 MB");

  const fileName = `exact-${size}-bytes.bin`;
  const keyRaw = crypto.randomBytes(32);
  const nonce = crypto.randomBytes(NONCE_SIZE);
  const key = await importRawKey(keyRaw);
  const { header, chunkCount, chunkSizes } = buildHeader({ fileName, fileSize: size, chunkSize, nonce });
  const ciphertextSizes = chunkSizes.map((plain) => plain + TAG_SIZE);
  const uploadHash = crypto.createHash("sha256");

  const session = await createUploadSession(apiBase, {
    fileName,
    fileSize: size,
    mimeType: "application/octet-stream",
    chunkCount,
    chunkSize,
    header: base64UrlEncode(header),
    ciphertextSizes,
  });

  let tempPath = null;
  let output = null;

  try {
    report("session created", true, `${chunkCount} chunks of ${chunkSize} bytes`);

    for (let index = 0; index < chunkCount; index++) {
      const plain = Buffer.allocUnsafe(chunkSizes[index]);
      fillPattern(plain, index);
      hashBuffer(uploadHash, plain);
      const cipher = await encryptChunk(key, plain, nonce, {
        version: 2,
        index,
        count: chunkCount,
        fileSize: size,
        fileName,
        plainLength: plain.length,
        cipherLength: plain.length + TAG_SIZE,
      });
      await uploadChunk(apiBase, session.sessionId, index, cipher, session.uploadToken);
      if ((index + 1) % 50 === 0 || index === chunkCount - 1) {
        report("upload progress", true, `${index + 1}/${chunkCount}`);
      }
    }

    const finalized = await finalizeUpload(apiBase, session.sessionId, chunkCount, session.uploadToken);
    report("1GB finalize completed", true, finalized.code);

    const health = await fetch(`${apiBase}/health`).then((response) => response.json()).catch(() => ({}));
    report("backend heap after upload", true, health.memory ? `${Math.round(health.memory.heapUsed / 1024 / 1024)} MB heap` : "unavailable");

    const download = await fetch(`${apiBase}/download-e2ee/${finalized.code}/0`);
    assert(download.ok, `1GB E2EE download failed: ${download.status}`);
    const reader = download.body.getReader();
    let pending = Buffer.alloc(0);
    let parsed = null;
    let chunkIndex = 0;
    let decryptedBytes = 0;
    const downloadHash = crypto.createHash("sha256");

    tempPath = path.join(os.tmpdir(), `zipdrop-1gb-${Date.now()}.bin`);
    output = fs.createWriteStream(tempPath, { mode: 0o600 });

    const append = (chunk) => {
      if (chunk.length === 0) return;
      pending = pending.length === 0 ? Buffer.from(chunk) : Buffer.concat([pending, Buffer.from(chunk)]);
    };

    while (!parsed) {
      const { done, value } = await reader.read();
      if (done || !value) throw new Error("download ended before header was complete");
      append(value);
      if (pending.length < 19) continue;
      const sizesOffset = 19 + pending.readUInt16BE(17) + pending.readUInt32BE(1);
      if (pending.length < sizesOffset + 4) continue;
      const count = pending.readUInt32BE(sizesOffset);
      const minimum = sizesOffset + 4 + count * 8;
      if (pending.length < minimum) continue;
      parsed = parseHeader(pending.subarray(0, minimum));
      pending = pending.subarray(parsed.headerSize);
    }

    const meta = {
      version: parsed.version,
      index: 0,
      count: parsed.chunkCount,
      fileSize: parsed.fileSize,
      fileName: parsed.fileName,
    };

    const consume = async () => {
      while (chunkIndex < parsed.chunkCount && pending.length >= parsed.chunkSizes[chunkIndex] + TAG_SIZE) {
        const cipherLength = parsed.chunkSizes[chunkIndex] + TAG_SIZE;
        const cipher = pending.subarray(0, cipherLength);
        pending = pending.subarray(cipherLength);
        const plain = await decryptChunk(key, cipher, parsed.nonce, { ...meta, index: chunkIndex, plainLength: parsed.chunkSizes[chunkIndex], cipherLength });
        assert(plain.length === parsed.chunkSizes[chunkIndex], "decrypted chunk length mismatch");
        hashBuffer(downloadHash, plain);
        await writeAll(output, plain);
        decryptedBytes += plain.length;
        chunkIndex++;
        if (chunkIndex % 50 === 0 || chunkIndex === parsed.chunkCount) {
          report("download progress", true, `${chunkIndex}/${parsed.chunkCount}`);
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

    await new Promise((resolve, reject) => {
      output.end(resolve);
      output.once("error", reject);
    });
    output = null;

    assert(pending.length === 0, `${pending.length} trailing bytes after final chunk`);
    assert(chunkIndex === parsed.chunkCount, "missing chunks");
    assert(decryptedBytes === size, `decrypted ${decryptedBytes} bytes, expected ${size}`);
    assert(uploadHash.digest("hex") === downloadHash.digest("hex"), "uploaded and downloaded SHA-256 differ");
    report("1GB streamed upload/download verified", true, `${decryptedBytes} bytes, SHA-256 match`);
  } finally {
    if (output) output.destroy();
    if (tempPath) await fs.promises.rm(tempPath, { force: true }).catch(() => {});
    await abortUpload(apiBase, session.sessionId, session.uploadToken);
  }
}

main().catch((error) => {
  report("1GB transfer test", false, error.message);
  process.exit(1);
});
