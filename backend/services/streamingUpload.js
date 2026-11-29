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
  releaseReservation,
  commitReservation,
  getPartialPath,
  MAX_FILE_SIZE,
} = require("./localStorage");

const { getMasterKey, wrapDataKey, generateSecureRandomBytes } = require("./encryption");
const { fileContentAad, FILE_AAD_VERSION } = require("./aad");

const UPLOAD_FIELD_NAME = "files";
const MAX_FILES_PER_UPLOAD = 10;
const MAX_TOTAL_UPLOAD_SIZE = 2 * 1024 * 1024 * 1024;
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
  return String(filename || "file").replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 255);
}

class StreamingUploadHandler {
  constructor(options = {}) {
    this.maxFileSize = options.maxFileSize || MAX_FILE_SIZE;
    this.maxFiles = options.maxFiles || MAX_FILES_PER_UPLOAD;
    this.maxTotalSize = options.maxTotalSize || MAX_TOTAL_UPLOAD_SIZE;
    this.fieldName = options.fieldName || UPLOAD_FIELD_NAME;
    this.timeout = options.timeout || UPLOAD_TIMEOUT;
  }

  handle(req, res, shareCode) {
    const contentType = req.headers["content-type"] || "";
    if (!contentType.includes("multipart/form-data")) {
      return Promise.reject(new StreamingUploadError("Content-Type must be multipart/form-data", "INVALID_CONTENT_TYPE", 400));
    }

    return new Promise((resolve, reject) => {
      const busboy = Busboy({
        headers: req.headers,
        limits: {
          fileSize: this.maxFileSize,
          files: this.maxFiles,
          fields: 5,
          parts: this.maxFiles + 5,
        },
      });

      const budget = { used: 0 };
      const tasks = [];
      const timer = setTimeout(() => {
        reject(new StreamingUploadError("Upload timeout", "UPLOAD_TIMEOUT", 408));
        req.destroy();
      }, this.timeout);

      let settled = false;
      const fail = (error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(error);
      };

      busboy.on("error", (error) => {
        fail(new StreamingUploadError(`Multipart error: ${error.message}`, "MULTIPART_ERROR", 400));
      });

      busboy.on("filesLimit", () => {
        fail(new StreamingUploadError(`Maximum ${this.maxFiles} files per upload`, "TOO_MANY_FILES", 400));
      });

      busboy.on("file", (fieldname, fileStream, info) => {
        if (fieldname !== this.fieldName) {
          fileStream.resume();
          return;
        }
        tasks.push(this.processFile(fileStream, info, budget, shareCode).catch(fail));
      });

      busboy.on("field", () => undefined);

      busboy.on("finish", async () => {
        if (settled) return;
        try {
          const files = await Promise.all(tasks);
          settled = true;
          clearTimeout(timer);
          resolve(files);
        } catch (error) {
          fail(error);
        }
      });

      req.on("aborted", () => {
        fail(new StreamingUploadError("Upload aborted", "UPLOAD_ABORTED", 408));
      });

      req.pipe(busboy);
    });
  }

  async processFile(fileStream, info, budget, shareCode) {
    const originalName = sanitizeFilename(info.filename);
    const mimeType = info.mimeType || "application/octet-stream";
    const storageKey = generateStorageKey();
    const associatedData = fileContentAad(shareCode, FILE_AAD_VERSION);
    const reservations = [];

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
    header.writeUInt32BE(0, 5);
    header.writeUInt32BE(wrappedKey.length, 9);
    const prefix = Buffer.concat([header, keyIdLengthBuffer, keyIdBuffer, nonce]);

    reservations.push(await reserveQuota(prefix.length + TAG_SIZE + wrappedKey.length));

    let fileSize = 0;
    let ciphertextLength = 0;
    const maxFileSize = this.maxFileSize;
    const maxTotalSize = this.maxTotalSize;

    const encryptTransform = new Transform({
      transform(chunk, _encoding, callback) {
        fileSize += chunk.length;
        budget.used += chunk.length;

        if (fileSize > maxFileSize) {
          callback(new StreamingUploadError(`File ${originalName} exceeds the maximum size`, "FILE_TOO_LARGE", 413));
          return;
        }
        if (budget.used > maxTotalSize) {
          callback(new StreamingUploadError("Total upload size exceeded", "UPLOAD_TOO_LARGE", 413));
          return;
        }

        reserveQuota(chunk.length + TAG_SIZE)
          .then((reservationId) => {
            reservations.push(reservationId);
            const encrypted = cipher.update(chunk);
            ciphertextLength += encrypted.length;
            callback(null, encrypted);
          })
          .catch(callback);
      },
    });

    const partialPath = getPartialPath(storageKey);

    try {
      await fs.promises.writeFile(partialPath, prefix, { flag: "w", mode: 0o600 });
      const appendStream = fs.createWriteStream(partialPath, { flags: "a", mode: 0o600 });
      await pipeline(fileStream, encryptTransform, appendStream);

      const finalChunk = cipher.final();
      ciphertextLength += finalChunk.length;
      await fs.promises.appendFile(partialPath, Buffer.concat([finalChunk, cipher.getAuthTag(), wrappedKey]), { mode: 0o600 });

      await this.updateHeaderCiphertextLength(storageKey, ciphertextLength);
      await finalizeUpload(storageKey, prefix.length + ciphertextLength + TAG_SIZE + wrappedKey.length);

      for (const reservationId of reservations) commitReservation(reservationId);

      return {
        storageKey,
        originalName,
        mimeType,
        fileSize,
        ciphertextLength,
        keyId,
        associatedData,
        aadVersion: FILE_AAD_VERSION,
      };
    } catch (error) {
      for (const reservationId of reservations) releaseReservation(reservationId);
      await abortUpload(storageKey).catch(() => {});
      throw error;
    }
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
