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

  handle(req, res, aadId) {
    const contentType = req.headers["content-type"] || "";
    if (!contentType.includes("multipart/form-data")) {
      return Promise.reject(new StreamingUploadError("Content-Type must be multipart/form-data", "INVALID_CONTENT_TYPE", 400));
    }

    return new Promise((resolve, reject) => {
      const busboy = Busboy({
        headers: req.headers,
        limits: {
          fileSize: this.maxFileSize + 1024,
          files: this.maxFiles,
          fields: 5,
          parts: this.maxFiles + 5,
        },
      });

      const budget = { used: 0 };
      const fileResults = [];
      const fileErrors = [];
      const allStorageKeys = [];
      const allReservations = [];
      let filesCompleted = 0;
      let filesExpected = 0;
      let fileIndex = 0;
      const timer = setTimeout(() => {
        reject(new StreamingUploadError("Upload timeout", "UPLOAD_TIMEOUT", 408));
        req.destroy();
      }, this.timeout);

      let settled = false;
      let aborted = false;
      const fail = (error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(error);
      };

// Track in-flight processFile calls and their reservations
      const inFlightProcessFiles = new Map(); // fileIndex -> { reservations, storageKey, req }

      // Cleanup function for abort/disconnect/timeout
      const cleanupOnAbort = async () => {
        // Wait for in-flight processFile calls to register their reservations
        // Give them a brief moment to start and create reservations
        await new Promise(resolve => setTimeout(resolve, 50));
        
        // Release all reservations from completed files
        for (const reservationId of allReservations) {
          releaseReservation(reservationId);
        }
        // Release reservations from in-flight processFile calls
        for (const [, info] of inFlightProcessFiles) {
          for (const reservationId of info.reservations) {
            releaseReservation(reservationId);
          }
        }
        // Delete all partial files from completed and in-flight files
        for (const storageKey of allStorageKeys) {
          await abortUpload(storageKey).catch(() => {});
        }
        for (const [, info] of inFlightProcessFiles) {
          await abortUpload(info.storageKey).catch(() => {});
        }
      };

      const completeFile = (index, resultOrError, storageKey, reservations) => {
        if (storageKey) {
          allStorageKeys.push(storageKey);
        }
        if (reservations) {
          allReservations.push(...reservations);
        }
        filesCompleted++;
        if (resultOrError instanceof Error) {
          fileErrors.push({ index, error: resultOrError });
        } else {
          fileResults[index] = resultOrError;
        }
        if (filesCompleted >= filesExpected) {
          if (fileErrors.length > 0) {
            const err = fileErrors[0].error;
            err.allStorageKeys = allStorageKeys;
            err.allReservations = allReservations;
            fail(err);
          } else {
            const denseResults = fileResults.filter(r => r !== undefined && r !== null);
            resolve({ files: denseResults, allStorageKeys, allReservations });
          }
        }
      };

      busboy.on("error", (error) => {
        fail(new StreamingUploadError(`Multipart error: ${error.message}`, "MULTIPART_ERROR", 400));
      });

      busboy.on("filesLimit", () => {
        fail(new StreamingUploadError(`Maximum ${this.maxFiles} files per upload`, "TOO_MANY_FILES", 400));
      });

      busboy.on("limit", () => {
        fail(new StreamingUploadError(`File exceeds maximum size of ${this.maxFileSize} bytes`, "FILE_TOO_LARGE", 413));
      });

      busboy.on("file", (fieldname, fileStream, info) => {
        if (fieldname !== this.fieldName) {
          fileStream.resume();
          return;
        }

        if (fileStream.truncated) {
          fileStream.resume();
          completeFile(fileIndex, new StreamingUploadError(`File ${info.filename} exceeds maximum size`, "FILE_TOO_LARGE", 413));
          fileIndex++;
          return;
        }

        const currentIndex = fileIndex++;
        filesExpected++;
        // Track storage key immediately for abort cleanup
        const storageKey = generateStorageKey();
        allStorageKeys.push(storageKey);
        
        // Create a placeholder for in-flight tracking with req reference
        const inFlightInfo = { reservations: [], storageKey, req };
        inFlightProcessFiles.set(currentIndex, inFlightInfo);
        
        this.processFile(fileStream, info, budget, aadId, storageKey, inFlightInfo)
          .then((result) => {
            inFlightProcessFiles.delete(currentIndex);
            completeFile(currentIndex, result, result.storageKey, result.reservations);
          })
          .catch((error) => {
            inFlightProcessFiles.delete(currentIndex);
            completeFile(currentIndex, error, error.storageKey, error.reservations);
          });
      });

      busboy.on("field", () => undefined);

      busboy.on("finish", () => {
        if (settled) return;
        if (filesExpected === 0) {
          settled = true;
          clearTimeout(timer);
          resolve({ files: [], allStorageKeys: [], allReservations: [] });
        }
      });

      // Handle request abort/disconnect
      req.on("aborted", async () => {
        await cleanupOnAbort();
        fail(new StreamingUploadError("Upload aborted", "UPLOAD_ABORTED", 408));
      });

      // Handle request close (client disconnect)
      req.on("close", async () => {
        if (!settled) {
          await cleanupOnAbort();
        }
      });

      req.pipe(busboy);
    });
  }

  async processFile(fileStream, info, budget, aadId, storageKey, inFlightInfo) {
    const originalName = sanitizeFilename(info.filename);
    const mimeType = info.mimeType || "application/octet-stream";
    const associatedData = fileContentAad(aadId, FILE_AAD_VERSION);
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

    const worstCaseBytes = this.maxFileSize + prefix.length + TAG_SIZE + wrappedKey.length;
    const reservationId = await reserveQuota(worstCaseBytes, { storageKey, purpose: 'upload' });
    reservations.push(reservationId);
    
    // Register reservation in in-flight tracker for abort cleanup
    if (inFlightInfo) inFlightInfo.reservations.push(reservationId);

    let fileSize = 0;
    let ciphertextLength = 0;
    const maxFileSize = this.maxFileSize;
    const maxTotalSize = this.maxTotalSize;

    const encryptTransform = new Transform({
      transform(chunk, _encoding, callback) {
        const chunkSize = chunk.length;

        if (fileSize + chunkSize > maxFileSize) {
          const err = new StreamingUploadError(`File ${originalName} exceeds the maximum size of ${maxFileSize} bytes`, "FILE_TOO_LARGE", 413);
          err.storageKey = storageKey;
          err.reservations = reservations;
          callback(err);
          return;
        }
        if (budget.used + chunkSize > maxTotalSize) {
          const err = new StreamingUploadError("Total upload size exceeded", "UPLOAD_TOO_LARGE", 413);
          err.storageKey = storageKey;
          err.reservations = reservations;
          callback(err);
          return;
        }

        fileSize += chunkSize;
        budget.used += chunkSize;

        const encrypted = cipher.update(chunk);
        ciphertextLength += encrypted.length;
        callback(null, encrypted);
      },
    });

    const partialPath = getPartialPath(storageKey);
    let appendStream = null;
    let committed = false;

    // Check if request was aborted before proceeding
    const checkAborted = () => {
      if (inFlightInfo && inFlightInfo.req && inFlightInfo.req.aborted) {
        const err = new StreamingUploadError("Upload aborted", "UPLOAD_ABORTED", 408);
        err.storageKey = storageKey;
        err.reservations = reservations;
        throw err;
      }
    };

    try {
      await fs.promises.writeFile(partialPath, prefix, { flag: "w", mode: 0o600 });
      appendStream = fs.createWriteStream(partialPath, { flags: "a", mode: 0o600 });

      await pipeline(fileStream, encryptTransform, appendStream);

      checkAborted();

      if (fileStream.truncated) {
        const err = new StreamingUploadError(`File ${originalName} was truncated (exceeds maximum size)`, "FILE_TOO_LARGE", 413);
        err.storageKey = storageKey;
        err.reservations = reservations;
        throw err;
      }

      checkAborted();

      const finalChunk = cipher.final();
      ciphertextLength += finalChunk.length;
      await fs.promises.appendFile(partialPath, Buffer.concat([finalChunk, cipher.getAuthTag(), wrappedKey]), { mode: 0o600 });

      checkAborted();

      await this.updateHeaderCiphertextLength(storageKey, ciphertextLength);
      await finalizeUpload(storageKey, prefix.length + ciphertextLength + TAG_SIZE + wrappedKey.length);

      for (const reservationId of reservations) commitReservation(reservationId);
      committed = true;

      return {
        storageKey,
        originalName,
        mimeType,
        fileSize,
        ciphertextLength,
        keyId,
        associatedData,
        aadVersion: FILE_AAD_VERSION,
        reservations: [], // Empty because committed
      };
    } catch (error) {
      if (appendStream) {
        appendStream.destroy();
        await new Promise((r) => appendStream.on('close', r));
      }
      for (const reservationId of reservations) releaseReservation(reservationId);
      if (!committed) {
        await abortUpload(storageKey).catch(() => {});
      }
      if (!error.storageKey) error.storageKey = storageKey;
      if (!error.reservations) error.reservations = reservations;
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