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
  MAX_TOTAL_UPLOAD_SIZE,
} = require("./localStorage");

const { getMasterKey, wrapDataKey, generateSecureRandomBytes } = require("./encryption");
const { fileContentAad, FILE_AAD_VERSION } = require("./aad");

const UPLOAD_FIELD_NAME = "files";
const MAX_FILES_PER_UPLOAD = 10;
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
    const traceId = crypto.randomBytes(4).toString("hex");
    const t0 = Date.now();
    const trace = process.env.UPLOAD_TRACE_FILE ? ((event, data = {}) => { try { require('fs').appendFileSync(process.env.UPLOAD_TRACE_FILE, JSON.stringify({t:'REQ',id:traceId,event,ms:Date.now()-t0,...data})+'\n'); } catch {} }) : (() => {});
    trace("start", { contentLength: req.headers["content-length"] || null });
    const contentType = req.headers["content-type"] || "";
    if (!contentType.includes("multipart/form-data")) {
      return Promise.reject(new StreamingUploadError("Content-Type must be multipart/form-data", "INVALID_CONTENT_TYPE", 400));
    }

    // Content-Length is unreliable for multipart (includes boundaries/headers).
    // Rely on streaming check which tracks actual file data bytes.
    const contentLength = parseInt(req.headers["content-length"] || "0", 10);
    // Use batch reservation only if Content-Length is present and reasonably small
    // (avoid reserving 1GB for chunked uploads with large Content-Length)
    const useBatchReservation = contentLength > 0 && contentLength <= this.maxTotalSize * 2;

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

      // Track in-flight processFile calls and their reservations
      const inFlightProcessFiles = new Map(); // fileIndex -> { reservations, storageKey, req }
      const finalizingKeys = new Set();

      const budget = { used: 0 };
      const fileResults = [];
      const fileErrors = [];
      const allStorageKeys = [];
      const allReservations = new Set(); // Use Set for immediate add/delete
      const committedStorageKeys = new Set();
      let filesCompleted = 0;
      let filesExpected = 0;
      let fileIndex = 0;
      let batchReservationId = null;
      let useBatchReservation = contentLength > 0 && contentLength <= this.maxTotalSize * 2;
      let busboyFinished = false;
      const timer = setTimeout(() => {
        reject(new StreamingUploadError("Upload timeout", "UPLOAD_TIMEOUT", 408));
        req.destroy();
      }, this.timeout);

      let settled = false;
      let cleanupDone = false;

      const fail = (error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        trace("fail", { code: error?.code, status: error?.statusCode, message: error?.message, filesCompleted, filesExpected, allStorageKeys: allStorageKeys.length, allReservations: allReservations.size, inFlight: inFlightProcessFiles.size });
        // Ensure all reservations (including batch) are released on any failure
        cleanupOnAbort("fail").catch(() => {});
        reject(error);
      };

      // Idempotent cleanup - releases ALL reservations and aborts ALL partial files
      const cleanupOnAbort = async (reason = 'unknown') => {
        if (cleanupDone) { trace('cleanup-skip-done', { reason }); return; }
        cleanupDone = true;
        trace('cleanup-start', { reason, settled, allStorageKeys: allStorageKeys.length, allReservations: allReservations.size, inFlight: inFlightProcessFiles.size });

        // Release ALL tracked reservations immediately (batch + per-file)
        for (const reservationId of allReservations) {
          releaseReservation(reservationId);
        }
        allReservations.clear();

        // Release batch reservation if exists
        if (batchReservationId) {
          releaseReservation(batchReservationId);
          batchReservationId = null;
        }

        // Abort ALL partial files (including those in finalizingKeys - we're aborting everything)
        for (const storageKey of allStorageKeys) {
          await abortUpload(storageKey).catch(() => {});
        }
        for (const [, info] of inFlightProcessFiles) {
          await abortUpload(info.storageKey).catch(() => {});
        }
        trace('cleanup-done', { reason });
      };

      const completeFile = (index, resultOrError, storageKey, reservations) => {
        if (storageKey && !allStorageKeys.includes(storageKey)) {
          allStorageKeys.push(storageKey);
        }
        if (reservations) {
          for (const rid of reservations) {
            allReservations.add(rid);
          }
        }
        filesCompleted++;
        if (resultOrError instanceof Error) {
          fileErrors.push({ index, error: resultOrError });
        } else {
          fileResults[index] = resultOrError;
          if (storageKey) committedStorageKeys.add(storageKey);
        }
        // Check if all files have completed
        if (filesCompleted >= filesExpected && busboyFinished) {
          finalizeUpload();
        }
      };

      const finalizeUpload = () => {
        if (settled) return;
        // Only resolve if all files have completed processing
        if (filesCompleted < filesExpected) {
          trace("finalize-wait", { filesCompleted, filesExpected });
          return;
        }
        if (fileErrors.length > 0) {
          const err = fileErrors[0].error;
          // On any error, clean up ALL storage keys (including committed ones)
          err.allStorageKeys = [...new Set(allStorageKeys)];
          err.allReservations = [...new Set(allReservations)];
          if (batchReservationId) err.allReservations.push(batchReservationId);
          fail(err);
        } else {
          settled = true;
          clearTimeout(timer);
          // Commit batch reservation on full success
          if (batchReservationId) {
            commitReservation(batchReservationId);
            batchReservationId = null;
          }
          trace("resolve", { files: fileResults.filter(Boolean).length, filesCompleted, filesExpected });
          const denseResults = fileResults.filter(r => r !== undefined && r !== null);
          resolve({ files: denseResults, allStorageKeys: [...new Set(allStorageKeys)], allReservations: [...new Set(allReservations)] });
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
        trace("file", { fieldname, filename: info.filename, filesExpected, fileIndex });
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
        const inFlightInfo = { reservations: [], storageKey, req, finalizingKeys };
        inFlightProcessFiles.set(currentIndex, inFlightInfo);
        
        this.processFile(fileStream, info, budget, aadId, storageKey, inFlightInfo, useBatchReservation)
          .then((result) => {
            inFlightProcessFiles.delete(currentIndex);
            // On success, release this file's per-file reservations (batch covers quota)
            if (result.reservations) {
              for (const rid of result.reservations) {
                allReservations.delete(rid);
                releaseReservation(rid);
              }
            }
            completeFile(currentIndex, result, result.storageKey, []);
          })
          .catch((error) => {
            inFlightProcessFiles.delete(currentIndex);
            // On error, release this file's reservations immediately
            if (error.reservations) {
              for (const rid of error.reservations) {
                allReservations.delete(rid);
                releaseReservation(rid);
              }
            }
            completeFile(currentIndex, error, error.storageKey, error.reservations || []);
          });
      });

      busboy.on("field", () => undefined);

      busboy.on("finish", () => {
        trace("busboy-finish", { filesExpected, filesCompleted, settled });
        busboyFinished = true;
        if (settled) return;
        if (filesExpected === 0) {
          settled = true;
          clearTimeout(timer);
          // No files uploaded, release batch reservation
          if (batchReservationId) {
            releaseReservation(batchReservationId);
            batchReservationId = null;
          }
          resolve({ files: [], allStorageKeys: [], allReservations: [] });
        } else {
          // All files have been seen by busboy, check if all completed
          finalizeUpload();
        }
      });

      // Handle request abort/disconnect
      req.on("aborted", async () => {
        await cleanupOnAbort("req-aborted");
        fail(new StreamingUploadError("Upload aborted", "UPLOAD_ABORTED", 408));
      });

      // Handle request close (client disconnect). Do not delete partials here;
      // processFile/aborted handlers own cleanup so finalization cannot race with deletion.
      req.on("close", () => {
        if (!settled && !res.writableFinished) {
          trace('req-close', { filesExpected, filesCompleted, inFlight: inFlightProcessFiles.size });
        }
      });

      // Reserve batch quota upfront BEFORE starting to process files (only if Content-Length known)
      const startBusboy = () => req.pipe(busboy);
      if (useBatchReservation) {
        // Reserve actual contentLength + overhead, not maxTotalSize
        const batchOverhead = 10 * 1024 * 1024;
        const batchReservationBytes = contentLength + batchOverhead;
        reserveQuota(batchReservationBytes, { purpose: 'upload-batch' })
          .then((resId) => {
            batchReservationId = resId;
            allReservations.add(resId);
            startBusboy();
          })
          .catch((error) => {
            fail(new StreamingUploadError(`Quota reservation failed: ${error.message}`, "QUOTA_EXCEEDED", 507));
          });
      } else {
        // No Content-Length or chunked upload - use incremental per-file reservations
        startBusboy();
      }
    });
  }

async processFile(fileStream, info, budget, aadId, storageKey, inFlightInfo, useBatchReservation) {
    const t0 = Date.now();
    const trace = process.env.UPLOAD_TRACE_FILE ? ((event, data = {}) => { try { require('fs').appendFileSync(process.env.UPLOAD_TRACE_FILE, JSON.stringify({t:'FILE',key:storageKey.slice(0,8),event,ms:Date.now()-t0,file:info?.filename,...data})+'\n'); } catch {} }) : (() => {});
    trace("start");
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

    // Per-file reservation for chunked uploads (no Content-Length)
    // Cap at maxTotalSize/maxFiles (100MB default) to work with small test quotas
    if (!useBatchReservation) {
      const perFileCap = Math.min(this.maxFileSize, Math.floor(this.maxTotalSize / this.maxFiles));
      const worstCaseBytes = perFileCap + prefix.length + TAG_SIZE + wrappedKey.length;
      const reservationId = await reserveQuota(worstCaseBytes, { storageKey, purpose: 'upload' });
      reservations.push(reservationId);
      
      // Register reservation in in-flight tracker for abort cleanup
      if (inFlightInfo) inFlightInfo.reservations.push(reservationId);
    }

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
        // Reject entire request when combined limit exceeded - no truncation
        const remainingBudget = maxTotalSize - budget.used;
        if (chunkSize > remainingBudget) {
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

    let pipelineStarted = false;
    try {
      trace('prefix-written');
      await fs.promises.writeFile(partialPath, prefix, { flag: "w", mode: 0o600 });
      appendStream = fs.createWriteStream(partialPath, { flags: "a", mode: 0o600 });
      trace('append-opened');

      pipelineStarted = true;
      try {
        await pipeline(fileStream, encryptTransform, appendStream);
        trace('pipeline-done', { fileSize, ciphertextLength });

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
        trace('header-updated');
        if (inFlightInfo && inFlightInfo.finalizingKeys) inFlightInfo.finalizingKeys.add(storageKey);
        try {
          await finalizeUpload(storageKey, prefix.length + ciphertextLength + TAG_SIZE + wrappedKey.length);
        } finally {
          if (inFlightInfo && inFlightInfo.finalizingKeys) inFlightInfo.finalizingKeys.delete(storageKey);
        }
      } finally {
      }
      trace('finalized');

      for (const reservationId of reservations) commitReservation(reservationId);
      committed = true;
      trace('committed');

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
      trace('error', { code: error?.code, status: error?.statusCode, message: error?.message, committed, appendClosed: appendStream?.closed, appendDestroyed: appendStream?.destroyed });
      if (appendStream) {
        appendStream.destroy();
        if (!appendStream.closed) {
          await new Promise((resolve) => appendStream.once('close', resolve));
        }
        trace('append-closed-after-error');
      }
      // No per-file reservations to release - batch reservation handled by caller
      if (!committed) {
        const reqAborted = Boolean(inFlightInfo && inFlightInfo.req && (inFlightInfo.req.aborted || inFlightInfo.req.destroyed));
        const canDeletePartial = !pipelineStarted || reqAborted || error?.code === 'UPLOAD_ABORTED' || error?.statusCode === 408;
        if (canDeletePartial && !(inFlightInfo && inFlightInfo.finalizingKeys && inFlightInfo.finalizingKeys.has(storageKey))) {
          await abortUpload(storageKey).catch(() => {});
        }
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