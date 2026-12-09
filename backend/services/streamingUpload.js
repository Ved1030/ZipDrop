const Busboy = require("busboy");
const crypto = require("crypto");
const fs = require("fs");
const { Transform } = require("stream");
const { pipeline } = require("stream/promises");

const {
  generateStorageKey,
  finalizeUpload,
  abortUpload,
  reserveQuota,
  getPartialPath,
  MAX_FILE_SIZE,
  deleteFile,
  settleUploadReservation,
} = require("./localStorage");

const { getMasterKey, wrapDataKey, generateSecureRandomBytes } = require("./encryption");
const { fileContentAad, FILE_AAD_VERSION } = require("./aad");
const { MAX_SHARE_BYTES } = require("./sharePolicy");

const UPLOAD_FIELD_NAME = "files";
const UPLOAD_TIMEOUT = parseInt(process.env.UPLOAD_TIMEOUT || "3600000", 10);
const KEY_SIZE = 32;
const NONCE_SIZE = 12;
const TAG_SIZE = 16;

class StreamingUploadError extends Error {
  constructor(message, code = "STREAMING_UPLOAD_ERROR", statusCode = 400) {
    super(message);
    this.name = "StreamingUploadError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

function sanitizeFilename(filename) {
  const raw = String(filename || "file").replace(/\\/g, "/");
  const parts = raw.split("/").filter(Boolean);
  if (!parts.length || parts.some((part) => part === "." || part === ".." || part.includes("\0"))) {
    throw new StreamingUploadError("Invalid relative file path", "INVALID_FILE_PATH", 400);
  }
  const safe = parts.map((part) => part.replace(/[^a-zA-Z0-9._ -]/g, "_").trim()).filter(Boolean);
  if (!safe.length) throw new StreamingUploadError("Invalid relative file path", "INVALID_FILE_PATH", 400);
  return safe.join("/").slice(0, 1024);
}

class StreamingUploadHandler {
  constructor(options = {}) {
    this.maxFileSize = options.maxFileSize || MAX_FILE_SIZE;
    this.maxTotalSize = options.maxTotalSize || MAX_SHARE_BYTES;
    this.fieldName = options.fieldName || UPLOAD_FIELD_NAME;
    this.timeout = options.timeout || UPLOAD_TIMEOUT;
  }

  async handle(req, res, aadId) {
    const limit = this.maxTotalSize;
    const overhead = 1024 * 1024;
    const length = Number(req.headers["content-length"] || 0);
    const rejectEarly = (error) => { req.resume(); throw error; };
    if (!/^multipart\/form-data(?:;|$)/i.test(req.headers["content-type"] || "")) {
      return rejectEarly(new StreamingUploadError("Expected multipart/form-data", "INVALID_CONTENT_TYPE", 400));
    }
    let parser;
    try {
      parser = Busboy({ headers: req.headers, preservePath: true, limits: {
        fileSize: this.maxFileSize + 1,
        fields: 5, fieldSize: 65536,
      }});
    } catch (error) {
      return rejectEarly(new StreamingUploadError(error.message, "MULTIPART_ERROR", 400));
    }
    const keys = [];
    let pending = Promise.resolve();
    const files = [];
    const controller = new AbortController();
    const budget = { used: 0 };
    let reservation;
    let firstError;
    let finished = false;
    let timer;
    let startup;
    return new Promise((resolve, reject) => {
      const detach = () => {
        clearTimeout(timer);
        req.off("aborted", onAbort);
        req.off("error", fail);
        res.off("close", onClose);
      };
      const fail = (error) => {
        if (firstError || finished) return;
        firstError = error;
        // Never destroy Busboy synchronously inside its own file/limit event.
        queueMicrotask(async () => {
          clearTimeout(timer);
          req.unpipe(parser);
          controller.abort();
          if (!parser.destroyed) parser.destroy();
          if (!req.destroyed) req.resume();
          await Promise.allSettled([startup, pending]);
          const failures = [];
          for (const key of keys) {
            try { if (!(await deleteFile(key))) throw new Error("Deletion incomplete: " + key); } catch (e) { failures.push(e); }
          }
          if (!failures.length && reservation) {
            try { await settleUploadReservation(reservation); }
            catch (e) { failures.push(e); }
          }
          if (failures.length) console.error("[Upload cleanup]", failures);
          error.uploadCleanupHandled = true;
          error.allStorageKeys = keys;
          detach();
          reject(error);
        });
      };
      const onAbort = () => fail(new StreamingUploadError("Upload aborted", "UPLOAD_ABORTED", 408));
      const onClose = () => { if (!res.writableFinished) onAbort(); };
      req.on("aborted", onAbort);
      req.on("error", fail);
      res.on("close", onClose);
      timer = setTimeout(() => fail(new StreamingUploadError("Upload timeout", "UPLOAD_TIMEOUT", 408)), this.timeout);
      parser.on("error", e => fail(new StreamingUploadError(e.message, "MULTIPART_ERROR", 400)));
      parser.on("fieldsLimit", () => fail(new StreamingUploadError("Too many fields", "MULTIPART_ERROR", 400)));
      parser.on("file", (field, stream, info) => {
        stream.on("error", fail);
        stream.on("limit", () => fail(new StreamingUploadError("File too large", "FILE_TOO_LARGE", 413)));
        if (firstError) { stream.resume(); return; }
        if (field !== this.fieldName) {
          fail(new StreamingUploadError("Unexpected file field", "MULTIPART_ERROR", 400));
          return;
        }
        const key = generateStorageKey();
        const index = keys.push(key) - 1;
        // Busboy applies backpressure while each file waits for its streaming writer.
        pending = pending.then(async () => {
          if (firstError) return;
          files[index] = await this.processFile(stream, info, budget, aadId, key, controller.signal);
        }).catch(fail);
      });
      parser.on("finish", async () => {
        await pending;
        if (firstError || finished) return;
        try {
          await settleUploadReservation(reservation);
          if (firstError) return;
          finished = true;
          detach();
          resolve({ files, allStorageKeys: keys, allReservations: [] });
        } catch (e) { fail(e); }
      });
      // One reservation for the entire request, including chunked requests.
      startup = (async () => {
        reservation = await reserveQuota((length > 0 ? Math.min(length, limit) : limit) + overhead,
          { purpose: "upload-batch" });
        if (firstError) return;
        if (req.aborted || req.destroyed) return onAbort();
        req.pipe(parser);
      })().catch(fail);
    });
  }

  async processFile(fileStream, info, budget, aadId, storageKey, signal) {
    const originalName = sanitizeFilename(info.filename);
    const mimeType = info.mimeType || "application/octet-stream";
    const associatedData = fileContentAad(aadId, FILE_AAD_VERSION);
    const dataKey = await generateSecureRandomBytes(KEY_SIZE);
    const nonce = await generateSecureRandomBytes(NONCE_SIZE);
    const keyId = crypto.randomBytes(16).toString("hex");
    const wrappedKey = await wrapDataKey(dataKey, getMasterKey(), keyId);
    const cipher = crypto.createCipheriv("aes-256-gcm", dataKey, nonce);
    cipher.setAAD(Buffer.from(associatedData));
    const keyIdBuffer = Buffer.from(keyId, "utf8");
    const keyIdLengthBuffer = Buffer.alloc(2);
    keyIdLengthBuffer.writeUInt16BE(keyIdBuffer.length, 0);
    const header = Buffer.alloc(13);
    header[0] = 1;
    header.writeUInt32BE(nonce.length, 1);
    header.writeUInt32BE(wrappedKey.length, 9);
    const prefix = Buffer.concat([header, keyIdLengthBuffer, keyIdBuffer, nonce]);
    const partialPath = getPartialPath(storageKey);
    let fileSize = 0, ciphertextLength = 0;
    const maxFile = this.maxFileSize, maxTotal = this.maxTotalSize;
    const transform = new Transform({ transform(chunk, encoding, cb) {
      if (fileSize + chunk.length > maxFile) return cb(new StreamingUploadError("File too large", "FILE_TOO_LARGE", 413));
      if (budget.used + chunk.length > maxTotal) return cb(new StreamingUploadError("Total upload size exceeded", "UPLOAD_TOO_LARGE", 413));
      fileSize += chunk.length;
      budget.used += chunk.length;
      try { const encrypted = cipher.update(chunk); ciphertextLength += encrypted.length; cb(null, encrypted); }
      catch (e) { cb(e); }
    }});
    signal.throwIfAborted();
    await fs.promises.writeFile(partialPath, prefix, { flag: "wx", mode: 0o600 });
    signal.throwIfAborted();
    await pipeline(fileStream, transform, fs.createWriteStream(partialPath, { flags: "a", mode: 0o600 }), { signal });
    signal.throwIfAborted();
    if (fileStream.truncated) throw new StreamingUploadError("File too large", "FILE_TOO_LARGE", 413);
    const finalChunk = cipher.final();
    ciphertextLength += finalChunk.length;
    await fs.promises.appendFile(partialPath, Buffer.concat([finalChunk, cipher.getAuthTag(), wrappedKey]));
    await this.updateHeaderCiphertextLength(storageKey, ciphertextLength);
    signal.throwIfAborted();
    await finalizeUpload(storageKey, prefix.length + ciphertextLength + TAG_SIZE + wrappedKey.length);
    signal.throwIfAborted();
    return { storageKey, originalName, mimeType, fileSize, ciphertextLength, keyId, associatedData, aadVersion: FILE_AAD_VERSION, reservations: [] };
  }

  async updateHeaderCiphertextLength(storageKey, ciphertextLength) {
    const filePath = getPartialPath(storageKey);
    const handle = await fs.promises.open(filePath, "r+");
    try {
      const header = Buffer.alloc(13);
      await handle.read(header, 0, header.length, 0);
      header.writeUInt32BE(ciphertextLength, 5);
      await handle.write(header, 0, header.length, 0);
    } finally {
      await handle.close();
    }
  }
}

module.exports = {
  StreamingUploadHandler,
  StreamingUploadError,
  sanitizeFilename,
};
