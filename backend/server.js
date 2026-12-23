require("dotenv").config({ path: process.env.DOTENV_CONFIG_PATH || require("node:path").join(__dirname, ".env") });

const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const { createToolUploads } = require("./services/toolUploads");
const { BACKGROUND_UPLOAD_BYTES } = require("./services/uploadPolicies");
const cron = require("node-cron");
const archiver = require("archiver");
const axios = require("axios");
const crypto = require("crypto");
const { spawn } = require("child_process");
const { managedSpawn, stopTree, jobs } = require("./utils/jobContext");
const { configureProxy, createBackendRateGuard, createRateLimiter, integer, operationalLog } = require("./services/backendSecurity");
const { createProcessingGuard } = require("./services/processingGuard");
const { downloadHeaders } = require("./utils/downloadFilename");
const path = require("path");
const fs = require("fs");
const { promisify } = require("util");
const { Readable, Transform } = require("stream");
const { pipeline } = require("stream/promises");
const http = require("http");
const { WebSocketServer, WebSocket } = require("ws");

const writeFileAsync = promisify(fs.writeFile);

const { createClient } = require("@supabase/supabase-js");

const FileModel = require("./models/FileModel");
const { PdfMerger, MAX_FILE_COUNT } = require("./pdf-merger");
const { PdfSplitter } = require("./pdf-splitter");
const { PdfOrganizer } = require("./pdf-organizer");
const {
  encrypt,
  encryptStream,
  decrypt,
  isEncrypted,
  getMasterKey,
  wrapDataKey,
  generateSecureRandomBytes,
  unwrapDataKey,
  TAG_SIZE,
  EncryptionError,
  KeyManagementError,
} = require("./services/encryption");
const { secureTempManager } = require("./services/secureTemp");
const {
  FILE_AAD_VERSION,
  FILE_METADATA_FORMAT,
  fileMetadataNameAad,
  fileMetadataUrlAad,
  fileMetadataAadCandidates,
  fileContentAad,
  fileContentAadCandidates,
  fileMetadataAadCandidatesForIds,
  fileContentAadCandidatesForIds,
  textAad,
  textAadCandidatesForIds,
} = require("./services/aad");
const {
  STORAGE_ROOT,
  generateStorageKey,
  writePartial,
  finalizeUpload,
  abortUpload,
  readStream,
  deleteFile,
  fileExists,
  getFileInfo,
  checkQuota,
  reserveQuota,
  releaseReservation,
  commitReservation,
  getStorageStats,
  initializeStorage,
  listFiles,
  getActiveReservationStorageKeys,
  getStoragePath,
  getPartialPath,
  reserveQuota: reserveStorageQuota,
  releaseReservation: releaseStorageReservation,
  commitReservation: commitStorageReservation,
  MAX_FILE_SIZE,
  QuotaExceededError,
  DiskSpaceError,
  StorageError,
  FileTooLargeError,
  validateStorageKey,
} = require("./services/localStorage");
const { StreamingUploadHandler, StreamingUploadError, sanitizeFilename } = require("./services/streamingUpload");
const { MAX_SHARE_BYTES, isShareCode, isExistingShareCode, randomShareCode } = require("./services/sharePolicy");
const { once } = require("node:events");
const { addAbortSignal } = require("node:stream");
const { finished } = require("node:stream/promises");

const SHARE_EXPIRY_MS = parseInt(process.env.SHARE_EXPIRY_MS || "900000", 10);
const CLEANUP_INTERVAL_MS = parseInt(process.env.CLEANUP_INTERVAL || process.env.CLEANUP_INTERVAL_MS || "30000", 10);
const MAX_CONCURRENT_UPLOADS = parseInt(process.env.MAX_CONCURRENT_UPLOADS || "3", 10);
const MAX_CONCURRENT_DOWNLOADS = parseInt(process.env.MAX_CONCURRENT_DOWNLOADS || "5", 10);
let activeUploads = 0;
let activeDownloads = 0;
function acquireUploadSlot() { if (activeUploads >= MAX_CONCURRENT_UPLOADS) return false; activeUploads++; return true; }
function releaseUploadSlot() { activeUploads = Math.max(0, activeUploads - 1); }
function acquireDownloadSlot() { if (activeDownloads >= MAX_CONCURRENT_DOWNLOADS) return false; activeDownloads++; return true; }
function releaseDownloadSlot() { activeDownloads = Math.max(0, activeDownloads - 1); }

// Concurrency limiters for heavy operations
const {
  getLimiter,
  getAllLimiterStatus,
} = require("./utils/concurrencyLimiter");

const app = express();
configureProxy(app);
app.use(downloadHeaders);
// Support both /route and /api/route for reverse-proxy compatibility, including accidental double prefixes.
app.use((req, _res, next) => {
  while (req.url === '/api' || req.url.startsWith('/api/')) {
    req.url = req.url === '/api' ? '/' : req.url.substring(4);
  }
  next();
});

const backendRateGuard = createBackendRateGuard();
const processingGuard = createProcessingGuard();

/* --------------------------------
   In-memory store fallback (development/test only)
------------------------------- */

class MemoryStore {
  constructor() { this._data = new Map(); }
  async findOne(query) {
    for (const v of this._data.values()) {
      if (this._matchQuery(v, query)) return v;
    }
    return null;
  }
  async find(query) {
    return Array.from(this._data.values()).filter(v => this._matchQuery(v, query));
  }
  _matchQuery(doc, query) {
    if (!query) return true;
    if (query.$or && !query.$or.some(filter => this._matchQuery(doc, filter))) return false;
    for (const [key, value] of Object.entries(query)) {
      if (key.startsWith('$')) continue;
      if ((key === "expiry_time" || key === "cleanup_retry_at") && value &&
          ["$lt", "$lte", "$gt", "$gte"].some(operator => Object.hasOwn(value, operator))) {
        const date = doc[key] ? new Date(doc[key]).getTime() : NaN;
        if (Number.isNaN(date) ||
          (value.$lt !== undefined && !(date < value.$lt)) ||
          (value.$lte !== undefined && !(date <= value.$lte)) ||
          (value.$gt !== undefined && !(date > value.$gt)) ||
          (value.$gte !== undefined && !(date >= value.$gte))) return false;
        continue;
      }
      if (doc[key] !== value) return false;
    }
    return true;
  }
  async save(doc) {
    if (this._data.has(doc.file_id)) {
      throw Object.assign(new Error("Share code already exists"), { code: 11000 });
    }
    this._data.set(doc.file_id, doc);
    return doc;
  }
  async stats() {
    let files = 0;
    for (const v of this._data.values()) {
      if (Array.isArray(v.files)) files += v.files.length;
      else if (v.file_name !== "text") files += 1;
    }
    return { files, transfers: this._data.size };
  }
  async deleteOne(query) {
    for (const [key, v] of this._data.entries()) {
      if (this._matchQuery(v, query)) {
        this._data.delete(key);
        return { deletedCount: 1 };
      }
    }
    return { deletedCount: 0 };
  }
  async updateOne(query, update) {
    for (const [key, v] of this._data.entries()) {
      if (this._matchQuery(v, query)) {
        Object.assign(v, update.$set || update);
        return { modifiedCount: 1 };
      }
    }
    return { modifiedCount: 0 };
  }
  async countDocuments(query = {}) {
    if (Object.keys(query).length === 0) return this._data.size;
    return Array.from(this._data.values()).filter(v => this._matchQuery(v, query)).length;
  }
}

let store;

function mongoWrapper(model) {
  const isProduction = process.env.NODE_ENV === 'production' || process.env.REQUIRE_DURABLE_STORE === 'true';
  return {
    async find(query) {
      try {
        return await model.find(query).lean();
      } catch (err) {
        if (isProduction) {
          console.error("MongoDB find failed in production:", err.message);
          throw err;
        }
        console.error("MongoDB find failed (non-production):", err.message);
        throw err;
      }
    },
    async findOne(query) {
      try {
        return await model.findOne(query).lean();
      } catch (err) {
        if (isProduction) {
          console.error("MongoDB findOne failed in production:", err.message);
          throw err;
        }
        console.error("MongoDB findOne failed (non-production):", err.message);
        throw err;
      }
    },
    async save(doc) {
      try {
        if (typeof doc.save === "function") return await doc.save();
        return await new model(doc).save();
      } catch (err) {
        console.error("MongoDB save failed:", err.message);
        throw err;
      }
    },
    async deleteOne(query) {
      try {
        return await model.deleteOne(query);
      } catch (err) {
        if (isProduction) {
          console.error("MongoDB deleteOne failed in production:", err.message);
          throw err;
        }
        console.error("MongoDB deleteOne failed (non-production):", err.message);
        throw err;
      }
    },
    async updateOne(query, update) {
      try {
        return await model.updateOne(query, update);
      } catch (err) {
        if (isProduction) {
          console.error("MongoDB updateOne failed in production:", err.message);
          throw err;
        }
        console.error("MongoDB updateOne failed (non-production):", err.message);
        throw err;
      }
    },
    async countDocuments(query) {
      try {
        return await model.countDocuments(query);
      } catch (err) {
        if (isProduction) {
          console.error("MongoDB countDocuments failed in production:", err.message);
          throw err;
        }
        console.error("MongoDB countDocuments failed (non-production):", err.message);
        throw err;
      }
    },
    async stats() {
      try {
        const transfers = await model.countDocuments({});
        const result = await model.aggregate([
          { $project: { n: { $size: { $ifNull: ["$files", []] } } } },
          { $group: { _id: null, files: { $sum: "$n" } } },
        ]);
        return { files: result[0]?.files || 0, transfers };
      } catch (err) {
        if (isProduction) {
          console.error("MongoDB stats failed in production:", err.message);
          throw err;
        }
        console.error("MongoDB stats failed (non-production):", err.message);
        throw err;
      }
    },
  };
}

function hashStorageKey(storageKey) {
  return crypto.createHmac("sha256", getMasterKey()).update(storageKey).digest("hex");
}

function isE2EERecord(file) {
  if (!file) return false;
  if (file.e2ee === true) return true;
  return file.encryption_version === 2 &&
    Array.isArray(file.files) &&
    file.files.some((entry) => entry && entry.encryption_version === 2);
}

async function decryptFileMetadata(file, entry) {
  const ids = [file.internal_id, file.file_id].filter(Boolean);
  const candidates = fileMetadataAadCandidatesForIds(ids, entry.enc_file_url);
  let lastError;
  for (const candidate of candidates) {
    try {
      const fileName = (await decrypt(Buffer.from(entry.enc_file_name, "base64"), candidate.name)).toString("utf8");
      const storageKey = (await decrypt(Buffer.from(entry.enc_file_url, "base64"), candidate.url)).toString("utf8");
      validateStorageKey(storageKey);
      return { fileName, storageKey, candidate };
    } catch (error) { lastError = error; }
  }
  throw lastError || new EncryptionError("File metadata authentication failed", "DECRYPT_AUTH_FAILED");
}

async function decryptTextRecord(file, encryptedText, part = null) {
  const ids = [file.internal_id, file.file_id].filter(Boolean);
  let lastError;
  for (const candidate of textAadCandidatesForIds(ids, part)) {
    try {
      return (await decrypt(encryptedText, candidate.aad)).toString("utf8");
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError || new EncryptionError("Text authentication failed", "DECRYPT_AUTH_FAILED");
}

async function prepareVerifiedDownload(storageKey, file, hints = {}) {
  const ids = [file.internal_id, file.file_id].filter(Boolean);
  const candidates = fileContentAadCandidatesForIds(ids, storageKey);
  let lastError;
  for (const candidate of candidates) {
    let tempPath; let output;
    try {
      tempPath = path.join(STORAGE_ROOT, "partial", `verified-${crypto.randomBytes(16).toString("hex")}.tmp`);
      const { stream } = await createDecryptedDownloadStream(storageKey, candidate.aad);
      output = fs.createWriteStream(tempPath, { flags: "wx", mode: 0o600 });
      await pipeline(stream, output, { signal: hints.signal });
      const stat = await fs.promises.stat(tempPath);
      return { tempPath, size: stat.size, candidate };
    } catch (error) {
      if (output) output.destroy();
      if (tempPath) await fs.promises.rm(tempPath, { force: true }).catch(() => {});
      lastError = error;
      if (error.code !== "DECRYPT_AUTH_FAILED" && error.code !== "UNWRAP_AUTH_FAILED" && error.code !== "FORMAT_INVALID") throw error;
    }
  }
  throw lastError || new EncryptionError("File content authentication failed", "DECRYPT_AUTH_FAILED");
}

function removeVerifiedDownload(tempPath) {
  if (!tempPath) return;
  fs.promises.rm(tempPath, { force: true }).catch(() => {});
}

/* --------------------------------
   Supabase Configuration (Optional - for legacy migration only)
------------------------------- */

let supabase = null;
if (process.env.SUPABASE_URL && process.env.SUPABASE_KEY) {
  const { createClient } = require("@supabase/supabase-js");
  supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_KEY
  );
  console.log('[Supabase] Client initialized for legacy migration');
} else {
  console.log('[Supabase] No credentials provided — running without Supabase (local storage only)');
}

/* --------------------------------
   Middleware
------------------------------ */


const allowedOrigins = [
  "https://www.getzipdrop.com",
  "https://getzipdrop.com",
  "https://zip-drop.vercel.app",
  "http://localhost:3000",
  "http://localhost:3001",
];

// Normalize origin for robust matching: lowercase, strip trailing slash
function normalizeOrigin(origin) {
  if (!origin) return origin;
  return origin.toLowerCase().replace(/\/$/, "");
}

const allowedOriginSet = new Set(allowedOrigins.map(normalizeOrigin));

// Single global CORS policy for every current and future route.
const corsOptions = {
  origin: function (origin, callback) {
    // Allow non-browser clients (curl, mobile apps, server-to-server) with no Origin.
    if (!origin) return callback(null, true);

    const normalized = normalizeOrigin(origin);

    // Reflect the exact origin because credentials: true forbids "*".
    if (allowedOriginSet.has(normalized) || (
      process.env.NODE_ENV !== 'production' &&
      /^(http|https):\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(normalized)
    )) {
      console.log(`[CORS] Allowed origin: ${origin}`);
      return callback(null, origin);
    }

    console.warn(`[CORS] Rejected origin: ${origin}`);
    // Falsy origin skips CORS headers without throwing; the browser blocks the response.
    return callback(null, false);
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"],
  allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With", "X-Upload-Token", "Idempotency-Key"],
  maxAge: 86400,
  exposedHeaders: [
    "X-Original-Size",
    "X-Compressed-Size", 
    "X-Bytes-Saved",
    "X-Reduction-Percent",
    "X-Page-Count",
    "X-Width",
    "X-Height",
    "X-Compression-Level",
    "X-Compression-Mode",
    "X-Quality",
    "X-Progressive",
    "X-Compression-Method",
    "X-Warning",
    "X-Warning-Base64",
    "X-Quality-Warning",
    "X-Quality-Warning-Base64",
    "X-Target-Status",
    "X-Target-Achieved",
    "X-Target-Size-Bytes",
    "X-Target-Priority",
    "X-PDF-Signed",
    "X-PDF-Peak-Memory-Bytes",
    "X-Validation-Valid",
    "X-Attempts",
    "X-Processing-Time-Ms",
    "X-Compression-Engine",
    "X-Compression-Tier",
    "X-Selectable-Text-Preserved",
    "X-Total-Files",
    "X-Successful",
    "X-Failed",
    "X-Total-Original-Size",
    "X-Total-Compressed-Size",
    "X-Total-Bytes-Saved",
    "X-Total-Reduction-Percent",
    "X-Input-Pages",
    "X-Output-Files",
    "X-Split-Mode",
    "X-Split-Outputs",
    "X-Organize-Input-Pages",
    "X-Organize-Output-Pages",
    "X-Organize-Deleted-Pages",
    "X-Organize-Rotated-Pages",
    "Content-Disposition"
  ],
  optionsSuccessStatus: 204,
};

// Must remain the first middleware: it answers OPTIONS preflights globally and
// sets headers on every response (including later error responses).
app.use(cors(corsOptions));

// Explicit OPTIONS handler as safety net for any route not handled by cors middleware.
// This ensures preflight requests always receive CORS headers for allowed origins.
// Express 5 compatible: use a middleware that handles OPTIONS for all paths.
app.use((req, res, next) => {
  if (req.method === "OPTIONS") {
    return cors(corsOptions)(req, res, next);
  }
  next();
});

app.use(backendRateGuard);
app.use(processingGuard);
app.use(express.json());

/* --------------------------------
   Request Timing Instrumentation
------------------------------- */

app.use((req, res, next) => {
  const start = process.hrtime.bigint();
  const requestId = Math.random().toString(36).slice(2, 10);

  res.on("finish", () => {
    const end = process.hrtime.bigint();
    const durationMs = Number(end - start) / 1_000_000;

    const logData = {
      requestId,
      method: req.method,
      path: req.path,
      statusCode: res.statusCode,
      durationMs: Math.round(durationMs * 100) / 100,
      contentLength: res.get("Content-Length") || req.get("Content-Length"),
      userAgent: req.get("User-Agent"),
    };

    console.log(JSON.stringify({ type: "request", ...logData }));
  });

  next();
});

/* --------------------------------
   MongoDB Connection (with production safety)
------------------------------- */

async function initStore() {
  const isProduction = process.env.NODE_ENV === 'production' || process.env.REQUIRE_DURABLE_STORE === 'true';
  
  try {
    await mongoose.connect(process.env.MONGO_URI, { 
      serverSelectionTimeoutMS: 10000,
      maxPoolSize: 10 
    });
    console.log("MongoDB Connected");
    
    // Ensure indexes are created before verifying
    await FileModel.init();
    
    // Verify unique file_id index exists
    const indexes = await FileModel.collection.indexes();
    const hasFileIdIndex = indexes.some(idx => idx.key && idx.key.file_id === 1);
    if (!hasFileIdIndex) {
      throw new Error("Required unique index on file_id not found in MongoDB");
    }
    
    store = mongoWrapper(FileModel);
    return true;
  } catch (err) {
    if (isProduction) {
      console.error("FATAL: MongoDB connection failed in production mode:", err.message);
      console.error("Server cannot start without durable storage. Set NODE_ENV=development to allow in-memory fallback.");
      process.exit(1);
    }
    console.log("MongoDB unavailable — using in-memory store (non-production only)");
    store = new MemoryStore();
    return false;
  }
}

function startExpiryCleanup() {
  const run = async () => {
    try {
      console.log("[Cleanup] Running scheduled expiry cleanup...");
      const result = await cleanupExpiredFiles();
      console.log(`[Cleanup] Completed: ${result.deletedCount} expired files deleted, ${result.localDeleted} local files removed`);
    } catch (err) {
      console.error("[Cleanup] Scheduled cleanup failed:", err);
    }
  };
  run().catch(() => {});
  setInterval(run, CLEANUP_INTERVAL_MS);

  // Retry failed cleanups every 5 minutes
  setInterval(async () => {
    try {
      console.log("[Cleanup] Running retry for previously failed cleanups...");
      const retryCutoff = new Date(Date.now() - CLEANUP_INTERVAL_MS * 5);
      const retryFiles = await store.find({
        expiry_time: { $lt: new Date() },
        cleanup_retry_at: { $lte: new Date(), $gt: retryCutoff }
      });
      if (retryFiles.length > 0) {
        console.log(`[Cleanup] Found ${retryFiles.length} files to retry`);
        for (const file of retryFiles) {
          try {
            const keys = await collectShareStorageKeys(file);
            let allDeleted = true;
            for (const key of keys) {
              const exists = await fileExists(key);
              if (!exists) continue;
              const deleted = await deleteFile(key);
              if (deleted) {} else allDeleted = false;
            }
            if (allDeleted) {
              const result = await store.deleteOne({ file_id: file.file_id, expiry_time: { $lt: new Date() } });
              if (result.deletedCount > 0) {
                console.log(`[Cleanup] Retry successful for ${file.file_id}`);
              }
            } else {
              await store.updateOne(
                { file_id: file.file_id },
                { $set: { cleanup_retry_at: new Date(Date.now() + CLEANUP_INTERVAL_MS), cleanup_last_error: "PHYSICAL_DELETE_FAILED_RETRY" } }
              ).catch(() => {});
            }
          } catch (err) {
            console.error(`[Cleanup] Retry failed for ${file.file_id}:`, err.message);
            await store.updateOne(
              { file_id: file.file_id },
              { $set: { cleanup_retry_at: new Date(Date.now() + CLEANUP_INTERVAL_MS * 2), cleanup_last_error: err.message } }
            ).catch(() => {});
          }
        }
      }
    } catch (err) {
      console.error("[Cleanup] Retry cleanup failed:", err);
    }
  }, 5 * 60 * 1000);

  cron.schedule('0 * * * *', async () => {
    try {
      console.log("[Cleanup] Running deep cleanup for orphaned local files...");
      const result = await cleanupOrphanedLocalFiles();
      console.log(`[Cleanup] Deep cleanup completed: ${result.deletedCount} orphaned files removed`);
    } catch (err) {
      console.error("[Cleanup] Deep cleanup failed:", err);
    }
  });
}

async function collectShareStorageKeys(file) {
  const keys = new Set();
  if (file.files && Array.isArray(file.files)) {
    for (const f of file.files) {
      if (f.enc_file_url && f.enc_file_name) {
        // Propagate metadata resolution failures - do not catch here
        const { storageKey } = await decryptFileMetadata(file, f);
        keys.add(storageKey);
      } else if (f.file_url) {
        keys.add(f.file_url);
      }
    }
  } else if (file.file_name === "text" && file.enc_file_url) {
    // Use textAadCandidatesForIds for proper AAD compatibility
    const ids = [file.internal_id, file.file_id].filter(Boolean);
    const candidates = textAadCandidatesForIds(ids);
    let decrypted = false;
    for (const candidate of candidates) {
      try {
        keys.add((await decrypt(Buffer.from(file.enc_file_url, "base64"), candidate.aad)).toString("utf8"));
        decrypted = true;
        break;
      } catch (e) {
        // Try next candidate
      }
    }
    if (!decrypted) {
      throw new EncryptionError("Text storage key decryption failed", "DECRYPT_AUTH_FAILED");
    }
  } else if (file.file_url) {
    keys.add(file.file_url);
  }
  return [...keys].filter(k => typeof k === "string" && /^[a-f0-9]{64}$/.test(k));
}

// Cleanup mutex to prevent overlapping executions
let cleanupRunning = false;

async function cleanupExpiredFiles() {
  // Prevent overlapping cleanup executions
  if (cleanupRunning) {
    console.log("[Cleanup] Skipping: previous cleanup still running");
    return { deletedCount: 0, localDeleted: 0 };
  }
  cleanupRunning = true;
  
  try {
    const now = new Date();
    const expiredFiles = await store.find({ expiry_time: { $lt: now } });
    let deletedCount = 0, localDeleted = 0;
    
    for (const file of expiredFiles) {
      try {
        // Immediately block receive/download access by checking expiry
        // The API layer already checks expiry_time, so expired codes are already inaccessible
        
        const keys = await collectShareStorageKeys(file);
        let allDeleted = true;
        
        for (const key of keys) {
          const exists = await fileExists(key);
          if (!exists) continue;
          const deleted = await deleteFile(key);
          if (deleted) localDeleted++; else allDeleted = false;
        }
        
        if (allDeleted) {
          // Only delete the MongoDB record if expiry_time is still in the past (race condition safety)
          const result = await store.deleteOne({ file_id: file.file_id, expiry_time: { $lt: new Date() } });
          if (result.deletedCount > 0) {
            deletedCount++;
          }
        } else {
          await store.updateOne(
            { file_id: file.file_id },
            { $set: { cleanup_retry_at: new Date(Date.now() + CLEANUP_INTERVAL_MS), cleanup_last_error: "PHYSICAL_DELETE_FAILED" } }
          ).catch(err => {
            console.error(`[Cleanup] Failed to update retry metadata for ${file.file_id}:`, err.message);
          });
          console.error(`[Cleanup] Deferred DB delete for ${file.file_id}: physical deletion incomplete`);
        }
      } catch (err) {
        // Metadata resolution failure or other error - preserve record for retry
        console.error(`[Cleanup] Failed to process expired file ${file.file_id}:`, err.message);
        await store.updateOne(
          { file_id: file.file_id },
          { $set: { cleanup_retry_at: new Date(Date.now() + CLEANUP_INTERVAL_MS), cleanup_last_error: err.message } }
        ).catch(updateErr => {
          console.error(`[Cleanup] Failed to update retry metadata for ${file.file_id}:`, updateErr.message);
        });
      }
    }
    return { deletedCount, localDeleted };
  } finally {
    cleanupRunning = false;
  }
}

async function cleanupOrphanedLocalFiles() {
  if (store instanceof MemoryStore) {
    // A temporary store cannot tell whether the durable database still references a file.
    return { deletedCount: 0, skipped: "DURABLE_STORE_UNAVAILABLE" };
  }
  // Prevent overlapping cleanup runs
  if (cleanupRunning) {
    console.log("[Cleanup] Skipping orphan cleanup: previous cleanup still running");
    return { deletedCount: 0, error: "CLEANUP_OVERLAP" };
  }
  cleanupRunning = true;

  try {
    // List all files in local storage and check against MongoDB
    const localFiles = await listFiles();
    let deletedCount = 0;
    
    // Get active reservations to protect files being uploaded
    const activeReservationKeys = getActiveReservationStorageKeys();
    
    // Get active upload sessions to protect files being uploaded
    const activeUploadSessionKeys = new Set();
    for (const [, session] of uploadSessions.entries()) {
      if (session.storageKey) {
        activeUploadSessionKeys.add(session.storageKey);
      }
    }
    
    // Get files with pending cleanup (recently expired but not yet cleaned)
    const recentCutoff = new Date(Date.now() - CLEANUP_INTERVAL_MS * 2);
    const pendingCleanupFiles = await store.find({ 
      expiry_time: { $lt: new Date() },
      cleanup_retry_at: { $gt: recentCutoff }
    });
    const pendingKeys = new Set();
    for (const file of pendingCleanupFiles) {
      try {
        const keys = await collectShareStorageKeys(file);
        keys.forEach(k => pendingKeys.add(k));
      } catch (e) {
        // If we can't resolve keys, be conservative and don't delete
      }
    }
    
    // Also protect files that are referenced by non-expired records
    const activeRecords = await store.find({ expiry_time: { $gte: new Date() } });
    const activeRecordKeys = new Set();
    for (const record of activeRecords) {
      try {
        const keys = await collectShareStorageKeys(record);
        keys.forEach(k => activeRecordKeys.add(k));
      } catch (e) {
        // If we can't resolve keys (e.g., decryption failure), be conservative
        // and protect all local files that might belong to this record
        console.warn(`[Cleanup] Failed to resolve keys for record ${record.file_id}, protecting all local files`);
        const allLocalFiles = await listFiles();
        allLocalFiles.forEach(k => activeRecordKeys.add(k));
      }
    }
    
    for (const storageKey of localFiles) {
      // Skip files with active reservations
      if (activeReservationKeys.has(storageKey)) continue;
      
      // Skip files with active upload sessions
      if (activeUploadSessionKeys.has(storageKey)) continue;
      
      // Skip files pending cleanup
      if (pendingKeys.has(storageKey)) continue;
      
      // Skip files referenced by active (non-expired) records
      if (activeRecordKeys.has(storageKey)) continue;
      
      // Check if this key exists in any file record (fallback check)
      const storageKeyHash = hashStorageKey(storageKey);
      const fileRecord = await store.findOne({
        $or: [
          { "files.storage_key_hash": storageKeyHash },
          { storage_key_hash: storageKeyHash },
          { "files.file_url": storageKey },
          { file_url: storageKey },
        ]
      });
      
      if (!fileRecord) {
        const deleted = await deleteFile(storageKey);
        if (deleted) {
          deletedCount++;
          console.log(`[Cleanup] Removed orphaned file: ${storageKey}`);
        }
      }
    }
    
    return { deletedCount };
  } catch (err) {
    console.error("[Cleanup] Orphaned file scan failed:", err);
    // Fail closed - report error instead of silent success
    return { deletedCount: 0, error: err.message };
  } finally {
    cleanupRunning = false;
  }
}

// Application startup with proper initialization order
async function startServer() {
  try {
    // 1. Connect to MongoDB and verify database readiness
    const mongoConnected = await initStore();
    
    // 2. Await storage initialization
    await initializeStorage();
    
    // 3. Recover persisted reservations (already done in initializeStorage)
    
    // 4. Start expiry cleanup
    startExpiryCleanup();
    
    // 5. Start accepting HTTP requests
    const PORT = process.env.PORT || 5000;
    const httpServer = http.createServer(app);
    configureP2pWebSocket(httpServer);
    httpServer.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
      if (!mongoConnected) {
        console.warn("WARNING: Running with in-memory store (non-production only)");
      }
    });
  } catch (err) {
    console.error("FATAL: Server startup failed:", err.message);
    process.exit(1);
  }
}

startServer();

/* --------------------------------
   Multer Configuration
------------------------------- */

const upload = createToolUploads({ maxConcurrent: MAX_CONCURRENT_UPLOADS, mergeFileCount: MAX_FILE_COUNT });

app.use("/editor/import", require("./routes/editorImport")(upload));
app.use("/imports/url", require("./routes/urlImport").router);
app.use("/config/google-drive", require("./routes/googleDriveConfig").router);

/* --------------------------------
   Streaming Upload Handler
------------------------------- */

const streamingUploadHandler = new StreamingUploadHandler({
  maxFileSize: Math.min(MAX_FILE_SIZE, MAX_SHARE_BYTES),
  maxTotalSize: MAX_SHARE_BYTES,
});

/* --------------------------------
   Generate Unique 4 Character Code (Case-Sensitive Alphanumeric)
------------------------------- */

const forcedCodes = process.env.NODE_ENV === 'test' && process.env.TEST_FORCED_CODES
  ? process.env.TEST_FORCED_CODES.split(',').filter(isShareCode)
  : [];
const pendingShareCodes = new Set();
const p2pSessions = new Map();
const P2P_HEARTBEAT_TIMEOUT_MS = 35_000;
const P2P_SIGNALING_MAX_MESSAGE_BYTES = 64 * 1024;
const P2P_MAX_RECEIVERS = Math.max(1, Math.min(32, Number.parseInt(process.env.P2P_MAX_RECEIVERS || "8", 10)));
const P2P_MAX_SESSIONS = integer('P2P_MAX_SESSIONS', 1000);
const P2P_MAX_CONNECTIONS = integer('P2P_MAX_CONNECTIONS', 200);
const P2P_MAX_WAITING_RECEIVERS = integer('P2P_MAX_WAITING_RECEIVERS', 32);
const P2P_MESSAGE_WINDOW_MS = integer('P2P_MESSAGE_WINDOW_MS', 10000);
const P2P_MESSAGE_MAX = integer('P2P_MESSAGE_MAX', 240);
let pendingP2pSessions = 0;
const p2pWss = new WebSocketServer({ noServer: true, maxPayload: P2P_SIGNALING_MAX_MESSAGE_BYTES });

function generateRandomCode() {
  return forcedCodes.shift() ?? randomShareCode();
}

async function generateUniqueCode({ reserve = false } = {}) {
  const maxAttempts = 20;
  for (let attempts = 0; attempts < maxAttempts; attempts++) {
    const code = generateRandomCode();
    const exists = await store.findOne({ file_id: code });
    if (!exists && !pendingShareCodes.has(code)) {
      if (reserve) pendingShareCodes.add(code);
      return code;
    }
  }
  throw new Error("Unable to generate unique code after maximum attempts");
}

// Signalling-only sessions reserve a normal four-character code but never create
// a FileModel or write file bytes to disk. The sender keeps this reservation alive
// with WebSocket heartbeats while the DataChannel carries the actual files.
app.post("/p2p/session", async (req, res) => {
  if (p2pSessions.size + pendingP2pSessions >= P2P_MAX_SESSIONS) {
    res.set('Retry-After', '15'); return res.status(503).json({ error: 'Direct transfer capacity is full. Try again shortly.', code: 'P2P_BUSY', retryAfter: 15 });
  }
  pendingP2pSessions++;
  try {
    const code = await generateUniqueCode({ reserve: true });
    p2pSessions.set(code, { sender: null, receivers: new Map(), waitingReceivers: new Map(), senderHeartbeat: 0, lastHeartbeat: Date.now() });
    res.status(201).json({ code, mode: "p2p", signalingPath: "/ws/p2p", expiresInMs: P2P_HEARTBEAT_TIMEOUT_MS, maxReceivers: P2P_MAX_RECEIVERS });
  } catch (error) {
    console.error("[P2P] Session creation failed:", error);
    res.status(503).json({ error: "Direct transfer is temporarily unavailable", code: "P2P_UNAVAILABLE" });
  } finally { pendingP2pSessions--; }
});

function sendP2p(peer, message) {
  if (peer?.readyState === WebSocket.OPEN) {
    if (peer.bufferedAmount > 1024 * 1024) return peer.close(1013, 'Signalling connection is too slow');
    peer.send(JSON.stringify(message));
  }
}

function endP2pSession(code, reason = "Session ended") {
  const session = p2pSessions.get(code);
  if (!session) return;
  sendP2p(session.sender, { type: "session-ended", reason });
  session.sender?.close(1000, reason.slice(0, 120));
  for (const receiver of session.receivers.values()) {
    sendP2p(receiver.ws, { type: "session-ended", reason });
    receiver.ws.close(1000, reason.slice(0, 120));
  }
  for (const receiver of session.waitingReceivers.values()) {
    sendP2p(receiver.ws, { type: "session-ended", reason });
    receiver.ws.close(1000, reason.slice(0, 120));
  }
  p2pSessions.delete(code);
  pendingShareCodes.delete(code);
}

function admitQueuedP2pReceivers(code) {
  const session = p2pSessions.get(code);
  if (!session?.sender) return;
  while (session.receivers.size < P2P_MAX_RECEIVERS && session.waitingReceivers.size > 0) {
    const [receiverId, receiver] = session.waitingReceivers.entries().next().value;
    session.waitingReceivers.delete(receiverId);
    session.receivers.set(receiverId, receiver);
    sendP2p(receiver.ws, { type: "joined", code, receiverId });
    sendP2p(session.sender, { type: "peer-joined", receiverId });
  }
  let position = 1;
  for (const [receiverId, receiver] of session.waitingReceivers) {
    sendP2p(receiver.ws, { type: "queued", code, receiverId, position: position++, maxReceivers: P2P_MAX_RECEIVERS });
    sendP2p(session.sender, { type: "peer-queued", receiverId, position: position - 1, maxReceivers: P2P_MAX_RECEIVERS });
  }
}

function removeP2pReceiver(code, receiverId, reason = "Receiver disconnected") {
  const session = p2pSessions.get(code);
  if (!session) return;
  const receiver = session.receivers.get(receiverId);
  if (receiver) {
    session.receivers.delete(receiverId);
    sendP2p(session.sender, { type: "peer-left", receiverId, reason });
  } else {
    session.waitingReceivers.delete(receiverId);
  }
  session.lastHeartbeat = Date.now();
  admitQueuedP2pReceivers(code);
}

function configureP2pWebSocket(httpServer) {
  httpServer.on("upgrade", (req, socket, head) => {
    const origin = req.headers.origin;
    const allowedOrigin = process.env.FRONTEND_ORIGIN || process.env.CORS_ORIGIN;
    if (allowedOrigin && origin && origin !== allowedOrigin) {
      socket.destroy();
      return;
    }
    // HTTP middleware does not run for upgrades, so normalize the optional
    // /api prefix here as well. This keeps direct signalling aligned with the
    // REST routes behind proxies that expose the backend under /api.
    const requestPath = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`).pathname.replace(/^\/api(?=\/)/, "");
    if (requestPath !== "/ws/p2p") {
      socket.destroy();
      return;
    }
    const allowance = backendRateGuard.socketAttempt(app.locals.clientAddress(req));
    if (p2pWss.clients.size >= P2P_MAX_CONNECTIONS) {
      socket.end('HTTP/1.1 503 Service Unavailable\r\nRetry-After: 15\r\nConnection: close\r\nContent-Length: 0\r\n\r\n'); return;
    }
    if (!allowance.allowed) {
      socket.end(`HTTP/1.1 429 Too Many Requests\r\nRetry-After: ${allowance.retryAfter}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`); return;
    }
    p2pWss.handleUpgrade(req, socket, head, ws => p2pWss.emit("connection", ws, req));
  });
}

p2pWss.on("connection", (ws, request) => {
  const peerAddress = app.locals.clientAddress(request);
  let messageWindow = Date.now(), messages = 0;
  let code = null;
  let role = null;
  let receiverId = null;
  const touch = () => {
    const session = code && p2pSessions.get(code);
    if (!session) return;
    if (role === "sender") session.senderHeartbeat = Date.now();
    session.lastHeartbeat = Date.now();
    if (role === "receiver" && receiverId) {
      const receiver = session.receivers.get(receiverId) || session.waitingReceivers.get(receiverId);
      if (receiver) receiver.lastHeartbeat = Date.now();
    }
  };
  const leave = () => {
    if (!code) return;
    const session = p2pSessions.get(code);
    if (!session) return;
    if (role === "sender") {
      endP2pSession(code, "Sender disconnected");
    } else if (receiverId) {
      removeP2pReceiver(code, receiverId);
    }
  };
  ws.on("message", raw => {
    if (Date.now() - messageWindow >= P2P_MESSAGE_WINDOW_MS) { messageWindow = Date.now(); messages = 0; }
    if (++messages > P2P_MESSAGE_MAX) return ws.close(1008, 'Too many signalling messages');
    if (Buffer.byteLength(raw) > P2P_SIGNALING_MAX_MESSAGE_BYTES) return role === "sender" ? endP2pSession(code, "Signalling message too large") : removeP2pReceiver(code, receiverId, "Signalling message too large");
    let message;
    try { message = JSON.parse(raw.toString()); } catch { return role === "sender" ? endP2pSession(code, "Invalid signalling message") : removeP2pReceiver(code, receiverId, "Invalid signalling message"); }
    if (!message || typeof message.type !== "string") return;
    if (message.type === 'register' || message.type === 'join') {
      const limit = backendRateGuard.codeAttempt(peerAddress);
      if (!limit.allowed) return ws.close(1008, `Too many attempts; retry after ${limit.retryAfter}s`);
      if (typeof message.code !== 'string' || !p2pSessions.has(message.code)) backendRateGuard.codeFailure(peerAddress);
    }
    if (message.type === "heartbeat") { touch(); sendP2p(ws, { type: "heartbeat-ack" }); return; }
    if (message.type === "register") {
      if (role || typeof message.code !== "string" || !/^[A-Z0-9]{4}$/.test(message.code)) return ws.close(1008, "Invalid session");
      const session = p2pSessions.get(message.code);
      if (!session || session.sender) return ws.close(1008, "Session unavailable");
      code = message.code; role = "sender"; session.sender = ws; session.senderHeartbeat = Date.now(); session.lastHeartbeat = Date.now();
      sendP2p(ws, { type: "registered", code });
      for (const id of session.receivers.keys()) sendP2p(ws, { type: "peer-joined", receiverId: id });
      admitQueuedP2pReceivers(code);
      return;
    }
    if (message.type === "join") {
      if (role || typeof message.code !== "string" || !/^[A-Z0-9]{4}$/.test(message.code)) return ws.close(1008, "Invalid session");
      const session = p2pSessions.get(message.code);
      if (!session) return sendP2p(ws, { type: "session-not-found" });
      receiverId = crypto.randomUUID().replace(/-/g, "").slice(0, 16);
      code = message.code; role = "receiver"; session.lastHeartbeat = Date.now();
      const receiver = { ws, lastHeartbeat: Date.now() };
      if (!session.sender || session.receivers.size >= P2P_MAX_RECEIVERS) {
        if (session.waitingReceivers.size >= P2P_MAX_WAITING_RECEIVERS) return ws.close(1013, 'Receiver queue is full');
        session.waitingReceivers.set(receiverId, receiver);
        sendP2p(ws, { type: "queued", code, receiverId, position: session.waitingReceivers.size, maxReceivers: P2P_MAX_RECEIVERS });
        sendP2p(session.sender, { type: "peer-queued", receiverId, position: session.waitingReceivers.size, maxReceivers: P2P_MAX_RECEIVERS });
      } else {
        session.receivers.set(receiverId, receiver);
        sendP2p(ws, { type: "joined", code, receiverId });
        sendP2p(session.sender, { type: "peer-joined", receiverId });
      }
      return;
    }
    if (!code || !role) return;
    touch();
    const session = p2pSessions.get(code);
    if (!session || (message.type !== "signal" && message.type !== "peer-ended")) return;
    if (role === "sender") {
      if (typeof message.receiverId !== "string") return;
      const receiver = session.receivers.get(message.receiverId);
      if (receiver && message.type === "signal") sendP2p(receiver.ws, { type: "signal", receiverId: message.receiverId, signal: message.signal });
      else if (receiver && message.type === "peer-ended") {
        sendP2p(receiver.ws, { type: "peer-ended", receiverId: message.receiverId, reason: message.reason || "Sender ended this receiver connection" });
        removeP2pReceiver(code, message.receiverId, message.reason || "Sender ended this receiver connection");
      }
    } else if (receiverId && session.sender) {
      sendP2p(session.sender, { type: "signal", receiverId, signal: message.signal });
    }
  });
  ws.on("close", leave);
  ws.on("error", leave);
});

setInterval(() => {
  const cutoff = Date.now() - P2P_HEARTBEAT_TIMEOUT_MS;
  for (const [code, session] of p2pSessions) {
    if (session.sender && session.senderHeartbeat < cutoff) {
      endP2pSession(code, "Session timed out");
      continue;
    }
    for (const [receiverId, receiver] of session.receivers) {
      if (receiver.lastHeartbeat < cutoff) removeP2pReceiver(code, receiverId, "Receiver timed out");
    }
    for (const [receiverId, receiver] of session.waitingReceivers) {
      if (receiver.lastHeartbeat < cutoff) removeP2pReceiver(code, receiverId, "Queued receiver timed out");
    }
  }
}, 10_000).unref();

function isDuplicateKeyError(error) {
  return Boolean(error && (error.code === 11000 || error.code === 11001));
}

async function saveWithUniqueCode(docFactory, maxAttempts = 8) {
  let lastError;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const doc = await docFactory(attempt);
    if (pendingShareCodes.has(doc.file_id)) continue;
    pendingShareCodes.add(doc.file_id);
    try {
      await store.save(doc);
      return doc;
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        lastError = error;
        continue;
      }
      throw error;
    } finally {
      pendingShareCodes.delete(doc.file_id);
    }
  }
  throw lastError || new Error("Unable to persist unique share code");
}

/* --------------------------------
   Health Check - Lightweight (no DB/AI calls)
------------------------------- */

app.get("/health", (req, res) => {
  res.json({
    status: "ok",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    memory: process.memoryUsage(),
    version: process.version,
    platform: process.platform,
    commit: process.env.RENDER_GIT_COMMIT || null,
  });
});

/* --------------------------------
   Concurrency Status
------------------------------- */

app.get("/health/concurrency", (req, res) => {
  res.json({
    limiters: { ...getAllLimiterStatus(), httpProcessing: processingGuard.limiter.getStatus() },
    timestamp: new Date().toISOString(),
  });
});

/* --------------------------------
   Test-only: Trigger orphan cleanup manually
------------------------------- */

if (process.env.ENABLE_TEST_ENDPOINTS === 'true') {
  if (process.env.NODE_ENV === 'production') {
    console.error("FATAL: ENABLE_TEST_ENDPOINTS cannot be enabled in production");
    process.exit(1);
  }
  app.get("/health/storage", async (req, res) => {
    try {
      const stats = await getStorageStats();
      res.json(stats);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
  app.post("/test/cleanup-orphans", async (req, res) => {
    try {
      const result = await cleanupOrphanedLocalFiles();
      res.json({ success: true, ...result });
    } catch (err) {
      console.error("[Test Cleanup] Failed:", err);
      res.status(500).json({ error: err.message });
    }
  });
  app.post("/test/cleanup-expired", async (req, res) => {
    try {
      const result = await cleanupExpiredFiles();
      res.json({ success: true, ...result });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
  app.post("/test/delete-share/:code", async (req, res) => {
    try {
      const code = req.params.code;
      const file = await store.findOne({ file_id: code });
      if (!file) return res.status(404).json({ error: "not found" });
      const keys = await collectShareStorageKeys(file).catch(() => []);
      for (const k of keys) await deleteFile(k).catch(() => {});
      await store.deleteOne({ file_id: code });
      res.json({ success: true, deletedKeys: keys.length });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
  app.post("/test/fail-delete/:storageKey", async (req, res) => {
    try {
      const { storageKey } = req.params;
      if (!/^[a-f0-9]{64}$/.test(storageKey)) return res.status(400).json({ error: "invalid key" });
      const marker = path.join(STORAGE_ROOT, "metadata", `fail-delete-${storageKey}`);
      await fs.promises.mkdir(path.dirname(marker), { recursive: true });
      await fs.promises.writeFile(marker, "1");
      res.json({ success: true });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
  app.post("/test/clear-fail-delete/:storageKey", async (req, res) => {
    try {
      const { storageKey } = req.params;
      const marker = path.join(STORAGE_ROOT, "metadata", `fail-delete-${storageKey}`);
      await fs.promises.rm(marker, { force: true });
      res.json({ success: true });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
  console.log("[WARN] Test endpoints enabled (ENABLE_TEST_ENDPOINTS=true)");
} else if (process.env.NODE_ENV === 'production') {
  // Explicit 404 for test endpoints in production
  app.use('/test', (req, res) => res.status(404).json({ error: 'Not found' }));
  app.get('/health/storage', (req, res) => res.status(404).json({ error: 'Not found' }));
}

/* --------------------------------
   Test Route
------------------------------- */

app.get("/", (req, res) => {
  res.send("File Sharing API Running");
});

/* --------------------------------
   Public Stats
------------------------------- */

app.get("/stats", async (req, res) => {
  try {
    const { files, transfers } = await store.stats();
    res.set("Cache-Control", "public, max-age=60");
    res.json({ files, transfers });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Stats unavailable" });
  }
});

/* --------------------------------
   Upload Files (Server-side encrypted, local storage - Streaming)
------------------------------- */

app.post("/upload", async (req, res) => {
  const internalId = crypto.randomBytes(16).toString("hex");
  let fileInfos = [];
  let allStorageKeys = [];
  let uploadSlotAcquired = false;
  const ensureConnected = () => {
    if (res.destroyed || req.aborted) throw new StreamingUploadError("Upload aborted", "UPLOAD_ABORTED", 408);
  };
  try {
    if (!acquireUploadSlot()) { res.set("Retry-After", "15"); return res.status(429).json({ error: "Too many concurrent uploads", code: "UPLOAD_CONCURRENCY_LIMIT", retryAfter: 15 }); }
    uploadSlotAcquired = true;

    const result = await streamingUploadHandler.handle(req, res, internalId);
    fileInfos = result.files;
    allStorageKeys = result.allStorageKeys;
    if (fileInfos.length === 0) return res.status(400).json({ error: "No files uploaded" });

    const uploadedFiles = [];
    for (const fileInfo of fileInfos) {
      ensureConnected();
      const { storageKey, originalName, mimeType, fileSize, aadVersion = FILE_AAD_VERSION } = fileInfo;
      const encFileName = await encrypt(Buffer.from(originalName, "utf8"), fileMetadataNameAad(internalId, aadVersion));
      const encFileUrl = await encrypt(Buffer.from(storageKey, "utf8"), fileMetadataUrlAad(internalId, aadVersion));
      uploadedFiles.push({
        enc_file_name: encFileName.toString("base64"),
        enc_file_url: encFileUrl.toString("base64"),
        file_size: fileSize,
        mime_type: mimeType,
        encryption_version: 1,
        aad_version: aadVersion,
        metadata_format: FILE_METADATA_FORMAT,
        streaming: true,
        storage_key_hash: hashStorageKey(storageKey),
      });
    }

    const newFile = await saveWithUniqueCode(async () => {
      const fileId = await generateUniqueCode();
      ensureConnected();
      return {
        file_id: fileId,
        internal_id: internalId,
        files: uploadedFiles,
        download_count: 0,
        expiry_time: new Date(Date.now() + SHARE_EXPIRY_MS),
        is_encrypted: true,
        encryption_version: 1,
        aad_version: FILE_AAD_VERSION,
        metadata_format: FILE_METADATA_FORMAT,
        streaming: true,
        e2ee: false,
      };
    });
    if (res.destroyed || req.aborted) {
      await store.deleteOne({ file_id: newFile.file_id });
      ensureConnected();
    }

    res.json({
      message: "Files uploaded successfully",
      code: newFile.file_id,
      expiresAt: newFile.expiry_time,
      files: newFile.files.map((file, index) => ({
        file_name: fileInfos[index].originalName,
        file_url: `/download/${newFile.file_id}/${index}`,
        file_size: file.file_size,
        mime_type: file.mime_type,
      })),
    });
  } catch (error) {
    console.error("[Upload] Error:", error);
    if (!error.uploadCleanupHandled) {
      for (const storageKey of error.allStorageKeys || allStorageKeys) {
        try { if (storageKey && !(await deleteFile(storageKey))) console.error("[Upload] Cleanup incomplete", storageKey); }
        catch (e) { console.error("[Upload] Cleanup failed", e); }
      }
    }
    if (res.destroyed || res.headersSent) return;
    if (!req.complete) res.set("Connection", "close");
    if (error instanceof StreamingUploadError) return res.status(error.statusCode || 400).json({ error: error.message, code: error.code });
    if (error instanceof EncryptionError || error instanceof KeyManagementError) {
      return res.status(500).json({ error: "Encryption failed", code: error.code });
    }
    if (error instanceof QuotaExceededError) { res.set("Retry-After", "30"); return res.status(507).json({ error: "Storage quota exceeded", code: error.code }); }
    if (error instanceof DiskSpaceError) { res.set("Retry-After", "30"); return res.status(507).json({ error: "Insufficient disk space", code: error.code }); }
    if (error instanceof FileTooLargeError) return res.status(413).json({ error: "File too large", code: error.code });
    if (!res.headersSent) res.status(500).json({ error: "Upload failed" });
  } finally {
    if (uploadSlotAcquired) releaseUploadSlot();
  }
});

/* --------------------------------
   E2EE Upload (Client-side encrypted files)
   Frontend encrypts files, sends encrypted chunks + metadata.
   Backend stores ciphertext only, never sees plaintext or keys.
   Client generates the encryption key, uses it to encrypt locally,
   and builds the share URL with the key in the URL fragment.
   Backend never receives or stores the E2EE key.
------------------------------- */

app.post("/upload-e2ee", express.json({ limit: '50mb' }), async (req, res) => {
  try {
    const { files, code: providedCode } = req.body;
    
    if (!files || !Array.isArray(files) || files.length === 0) {
      return res.status(400).json({ error: "No files provided" });
    }
    if (providedCode !== undefined && !isShareCode(providedCode)) {
      return res.status(400).json({ error: "Invalid code format", code: "INVALID_CODE_FORMAT" });
    }
    if (files.some(file => !Number.isSafeInteger(file?.fileSize) || file.fileSize < 0)) {
      return res.status(400).json({ error: "Invalid file size" });
    }
    if (files.reduce((total, file) => total + file.fileSize, 0) > MAX_SHARE_BYTES) {
      return res.status(413).json({ error: "Combined file size exceeds 1 GB" });
    }
    
    let fileId = providedCode;
    if (fileId === undefined) {
      fileId = await generateUniqueCode();
    } else {
      const exists = await store.findOne({ file_id: fileId });
      if (exists || pendingShareCodes.has(fileId)) {
        return res.status(409).json({ error: "Code already in use", code: "CODE_CONFLICT" });
      }
    }

    const uploadedFiles = [];

    for (const fileData of files) {
      const { 
        header, 
        chunks, 
        fileName, 
        fileSize, 
        mimeType, 
        chunkCount 
      } = fileData;
      
      if (!header || !chunks || !Array.isArray(chunks) || chunks.length !== chunkCount) {
        return res.status(400).json({ error: "Invalid file data structure" });
      }
      
      if (fileSize > MAX_FILE_SIZE) {
        return res.status(413).json({ error: `File too large. Maximum size: ${MAX_FILE_SIZE} bytes` });
      }
      
      await checkQuota(fileSize);
      
      const storageKey = generateStorageKey();
      
      const chunkBuffers = chunks.map(c => Buffer.from(c, 'base64url'));
      const combinedBuffer = Buffer.concat([Buffer.from(header, 'base64url'), ...chunkBuffers]);
      
      await fs.promises.writeFile(getPartialPath(storageKey), combinedBuffer, { flag: "w", mode: 0o600 });
      await finalizeUpload(storageKey, combinedBuffer.length);
      
      const encFileName = await encrypt(Buffer.from(fileName, "utf8"), fileMetadataNameAad(fileId, FILE_AAD_VERSION));
      const encFileUrl = await encrypt(Buffer.from(storageKey, "utf8"), fileMetadataUrlAad(fileId, FILE_AAD_VERSION));

      uploadedFiles.push({
        enc_file_name: encFileName.toString("base64"),
        enc_file_url: encFileUrl.toString("base64"),
        file_size: fileSize,
        mime_type: mimeType,
        encryption_version: 1,
        aad_version: FILE_AAD_VERSION,
        metadata_format: FILE_METADATA_FORMAT,
        e2ee: true,
        chunk_count: chunkCount,
        storage_key_hash: hashStorageKey(storageKey),
      });
    }

    const newFile = {
      file_id: fileId,
      files: uploadedFiles,
      download_count: 0,
      expiry_time: new Date(Date.now() + SHARE_EXPIRY_MS),
      is_encrypted: true,
      encryption_version: 1,
      aad_version: FILE_AAD_VERSION,
      metadata_format: FILE_METADATA_FORMAT,
      e2ee: true,
    };

    await store.save(newFile);

    // Client generates the key and builds the share URL
    // Backend returns only the code, client builds shareUrl
    res.json({
      message: "Files uploaded successfully (E2EE)",
      code: fileId,
      // secret is NOT returned - client generates it
      files: uploadedFiles.map(f => ({
        file_name: f.enc_file_name,
        file_url: f.enc_file_url,
        file_size: f.file_size,
      })),
    });
  } catch (error) {
    console.error("[E2EE Upload] Error:", error);
    if (error instanceof QuotaExceededError) {
      return res.status(507).json({ error: "Storage quota exceeded", code: error.code });
    }
    if (error instanceof FileTooLargeError) {
      return res.status(413).json({ error: "File too large", code: error.code });
    }
    if (!res.headersSent) {
      res.status(500).json({ error: "E2EE upload failed" });
    }
  }
});

/* --------------------------------
   E2EE Download (Returns ciphertext for client-side decryption)
------------------------------- */

app.get("/download-e2ee/:code/:index", async (req, res) => {
  let downloadSlotAcquired = false;
  let slotReleased = false;
  const releaseSlot = () => {
    if (slotReleased) return;
    slotReleased = true;
    if (downloadSlotAcquired) { downloadSlotAcquired = false; releaseDownloadSlot(); }
  };
  try {
    if (!acquireDownloadSlot()) {
      res.set("Retry-After", "15");
      return res.status(429).json({ error: "Too many concurrent downloads", code: "DOWNLOAD_CONCURRENCY_LIMIT", retryAfter: 15 });
    }
    downloadSlotAcquired = true;
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    
    const code = req.params.code;
    
    if (!isExistingShareCode(code)) {
      return res.status(400).json({ error: "Invalid code format", code: "INVALID_CODE_FORMAT" });
    }
    
    const file = await store.findOne({ file_id: code });

    if (!file) {
      return res.status(404).json({ message: "Invalid code" });
    }
    
    // Check if file has expired
    if (file.expiry_time && new Date(file.expiry_time) < new Date()) {
      return res.status(410).json({ error: "File has expired", code: "EXPIRED" });
    }
    
    if (!isE2EERecord(file)) {
      return res.status(400).json({ error: "Not an E2EE file", code: "NOT_E2EE" });
    }
    
    const index = parseInt(req.params.index, 10);
    if (isNaN(index) || index < 0 || index >= file.files.length) {
      return res.status(400).json({ error: "Invalid file index" });
    }

    const fileEntry = file.files[index];
    
    let storageKey;
    let fileName;
    let mimeType;
    
    if (fileEntry.enc_file_url && fileEntry.enc_file_name) {
      const metadata = await decryptFileMetadata(file, fileEntry);
      fileName = metadata.fileName;
      storageKey = metadata.storageKey;
      mimeType = fileEntry.mime_type || "application/octet-stream";
    } else {
      return res.status(400).json({ error: "Invalid E2EE file metadata" });
    }
    
    if (!(await fileExists(storageKey))) {
      return res.status(404).json({ error: "File not found in storage" });
    }
    
    const { stream, size } = await readStream(storageKey);
    
    res.set({
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="${fileName}.e2ee"`,
      "Content-Length": size,
      "X-E2EE-File": "true",
      "X-Original-Filename": fileName,
      "X-Mime-Type": mimeType,
      "X-Chunk-Count": fileEntry.chunk_count || 1,
    });
    
    res.on('finish', releaseSlot);
    res.on('close', releaseSlot);
    stream.on('error', (err) => {
      console.error("[E2EE Download] Stream error:", err);
      releaseSlot();
      if (!res.headersSent) {
        res.status(500).json({ error: "Download failed" });
      } else {
        res.destroy(err);
      }
    });
    stream.pipe(res);
  } catch (error) {
    releaseSlot();
    console.error("[E2EE Download] Error:", error);
    if (error instanceof EncryptionError) {
      return res.status(500).json({ error: "Decryption failed", code: error.code });
    }
    if (error instanceof StorageError) {
      return res.status(404).json({ error: "File not found", code: error.code });
    }
    res.status(500).json({ error: "E2EE download failed" });
  }
});




/* --------------------------------
   E2EE Binary Chunk Upload - Session-based for 1GB+ files
------------------------------- */

const uploadSessions = new Map();

// Standard server uploads use the same session/chunk transport as E2EE, but
// keep the existing server-side encryption and download record format. This
// branch is deliberately separate from the E2EE session state below and from
// all WebRTC/P2P code.
const STANDARD_UPLOAD_TRANSPORT = "standard";
const STANDARD_UPLOAD_CHUNK_SIZE = Math.min(4 * 1024 * 1024, Math.max(1 * 1024 * 1024, Number.parseInt(process.env.STANDARD_UPLOAD_CHUNK_SIZE || "4194304", 10)));

function createStandardEncryptionPrefix(dataKey, nonce, wrappedKey, keyId) {
  const header = Buffer.alloc(13);
  header[0] = 1;
  header.writeUInt32BE(nonce.length, 1);
  header.writeUInt32BE(0, 5);
  header.writeUInt32BE(wrappedKey.length, 9);
  const keyIdBuffer = Buffer.from(keyId, "utf8");
  const keyIdLengthBuffer = Buffer.alloc(2);
  keyIdLengthBuffer.writeUInt16BE(keyIdBuffer.length, 0);
  return Buffer.concat([header, keyIdLengthBuffer, keyIdBuffer, nonce]);
}

async function createStandardFileSession(file, internalId) {
  const originalName = sanitizeFilename(file.fileName);
  const mimeType = typeof file.mimeType === "string" && file.mimeType ? file.mimeType.slice(0, 255) : "application/octet-stream";
  const storageKey = generateStorageKey();
  const dataKey = await generateSecureRandomBytes(32);
  const nonce = await generateSecureRandomBytes(12);
  const keyId = crypto.randomBytes(16).toString("hex");
  const wrappedKey = await wrapDataKey(dataKey, getMasterKey(), keyId);
  const prefix = createStandardEncryptionPrefix(dataKey, nonce, wrappedKey, keyId);
  await fs.promises.writeFile(getPartialPath(storageKey), prefix, { flag: "wx", mode: 0o600 });
  const cipher = crypto.createCipheriv("aes-256-gcm", dataKey, nonce);
  cipher.setAAD(Buffer.from(fileContentAad(internalId, FILE_AAD_VERSION)));
  return {
    originalName,
    mimeType,
    fileSize: file.fileSize,
    chunkSize: file.chunkSize,
    chunkCount: file.chunkCount,
    storageKey,
    prefixLength: prefix.length,
    wrappedKey,
    cipher,
    receivedChunks: new Set(),
    nextChunk: 0,
    receivedBytes: 0,
    ciphertextLength: 0,
    finalized: false,
  };
}

async function abortStandardSession(session) {
  if (!session) return;
  for (const file of session.files || []) {
    if (file.storageKey) await abortUpload(file.storageKey).catch(() => {});
  }
  if (session.reservationId) releaseReservation(session.reservationId);
  if (session.fileId) pendingShareCodes.delete(session.fileId);
  uploadSessions.delete(session.sessionId);
}

function hashUploadToken(token) {
  return crypto.createHash("sha256").update(String(token || "")).digest("hex");
}

function hasUploadToken(req, session) {
  const provided = req.get("X-Upload-Token");
  if (!provided || !session) return false;
  const expected = Buffer.from(session.tokenHash, "hex");
  const actual = Buffer.from(hashUploadToken(provided), "hex");
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function parseClientEncryptionHeader(buffer) {
  if (!buffer || buffer.length < 19) {
    throw new Error("Invalid client encryption header");
  }
  if (buffer[0] !== 2) {
    throw new Error("Unsupported client encryption version");
  }
  if (buffer.readUInt32BE(1) !== 12) {
    throw new Error("Invalid nonce length");
  }

  const chunkCount = buffer.readUInt32BE(5);
  const fileSize = Number(buffer.readBigUInt64BE(9));
  const nameLength = buffer.readUInt16BE(17);
  const sizesOffset = 19 + nameLength + 12;
  if (sizesOffset + 4 > buffer.length) {
    throw new Error("Truncated client encryption header");
  }

  const sizesCount = buffer.readUInt32BE(sizesOffset);
  const expectedLength = sizesOffset + 4 + sizesCount * 8;
  if (sizesCount !== chunkCount || expectedLength !== buffer.length) {
    throw new Error("Client encryption header length mismatch");
  }

  const fileName = buffer.subarray(19, 19 + nameLength).toString("utf8");
  const plaintextSizes = [];
  let totalPlaintext = 0;
  for (let i = 0; i < sizesCount; i++) {
    const size = Number(buffer.readBigUInt64BE(sizesOffset + 4 + i * 8));
    plaintextSizes.push(size);
    totalPlaintext += size;
  }
  if (totalPlaintext !== fileSize) {
    throw new Error("Client header file size mismatch");
  }

  const ciphertextSizes = plaintextSizes.map((size) => size + 16);
  const offsets = [];
  let offset = buffer.length;
  for (const size of ciphertextSizes) {
    offsets.push(offset);
    offset += size;
  }

  return {
    fileName,
    fileSize,
    chunkCount,
    ciphertextSizes,
    offsets,
    totalBytes: offset,
  };
}

async function abortUploadSession(sessionId, token) {
  const session = uploadSessions.get(sessionId);
  if (!session || !hasUploadToken({ get: () => token }, session)) return false;
  if (session.mode === STANDARD_UPLOAD_TRANSPORT) {
    await abortStandardSession(session);
    return true;
  }
  await abortUpload(session.storageKey).catch(() => {});
  releaseReservation(session.reservationId);
  forgetUploadSession(sessionId);
  return true;
}

function forgetUploadSession(sessionId) {
  const session = uploadSessions.get(sessionId);
  if (session) pendingShareCodes.delete(session.fileId);
  uploadSessions.delete(sessionId);
}

setInterval(() => {
  const now = Date.now();
  const maxAge = 30 * 60 * 1000;
  for (const [sessionId, session] of uploadSessions.entries()) {
    if (now - session.createdAt > maxAge) {
      if (session.mode === STANDARD_UPLOAD_TRANSPORT) {
        abortStandardSession(session).catch(() => {});
      } else {
        abortUpload(session.storageKey).catch(() => {});
        releaseReservation(session.reservationId);
        forgetUploadSession(sessionId);
      }
    }
  }
}, 5 * 60 * 1000);

app.post("/upload-session", express.json({
  limit: "8mb",
  type: (request) => Boolean(request.is("application/json") || request.is("application/x-zipdrop-standard-session+json")),
}), async (req, res) => {
  let reservationId = null;
  let storageKey = null;
  let reservedStandardCode = null;
  try {
    if (req.body?.transport === STANDARD_UPLOAD_TRANSPORT) {
      const files = req.body.files;
      if (!Array.isArray(files) || files.length === 0) {
        return res.status(400).json({ error: "No files provided" });
      }
      const normalized = files.map((file) => ({
        fileName: file?.fileName,
        fileSize: file?.fileSize,
        mimeType: file?.mimeType,
        chunkCount: file?.chunkCount,
        chunkSize: file?.chunkSize || STANDARD_UPLOAD_CHUNK_SIZE,
      }));
      if (normalized.some((file) => !file.fileName || !Number.isSafeInteger(file.fileSize) || file.fileSize < 0 || file.fileSize > MAX_FILE_SIZE || !Number.isInteger(file.chunkCount) || file.chunkCount < 1 || file.chunkCount > Math.ceil(MAX_FILE_SIZE / (1024 * 1024)) || !Number.isInteger(file.chunkSize) || file.chunkSize < 1024 * 1024 || file.chunkSize > 4 * 1024 * 1024)) {
        return res.status(400).json({ error: "Invalid standard upload session fields" });
      }
      const totalBytes = normalized.reduce((sum, file) => sum + file.fileSize, 0);
      if (totalBytes > MAX_SHARE_BYTES) {
        return res.status(413).json({ error: "Combined file size exceeds 1 GB", code: "UPLOAD_TOO_LARGE" });
      }
      if (normalized.some((file) => file.chunkCount !== Math.max(1, Math.ceil(file.fileSize / file.chunkSize)))) {
        return res.status(400).json({ error: "Chunk count does not match file size" });
      }
      const requestedCode = req.body.code;
      if (requestedCode !== undefined && !isShareCode(requestedCode)) {
        return res.status(400).json({ error: "Invalid code format", code: "INVALID_CODE_FORMAT" });
      }

      const internalId = crypto.randomBytes(16).toString("hex");
      const fileId = requestedCode === undefined ? await generateUniqueCode({ reserve: true }) : requestedCode;
      reservedStandardCode = fileId;
      if (requestedCode !== undefined) {
        if (await store.findOne({ file_id: requestedCode }) || pendingShareCodes.has(requestedCode)) {
          return res.status(409).json({ error: "Code already in use", code: "CODE_CONFLICT" });
        }
      }
      reservationId = await reserveQuota(totalBytes);
      pendingShareCodes.add(fileId);
      const sessionId = crypto.randomBytes(24).toString("hex");
      const uploadToken = crypto.randomBytes(32).toString("hex");
      const standardFiles = [];
      try {
        for (const file of normalized) standardFiles.push(await createStandardFileSession(file, internalId));
      } catch (error) {
        for (const file of standardFiles) await abortUpload(file.storageKey).catch(() => {});
        releaseReservation(reservationId);
        pendingShareCodes.delete(fileId);
        reservedStandardCode = null;
        throw error;
      }
      const session = {
        mode: STANDARD_UPLOAD_TRANSPORT,
        sessionId,
        fileId,
        internalId,
        files: standardFiles,
        totalBytes,
        tokenHash: hashUploadToken(uploadToken),
        reservationId,
        createdAt: Date.now(),
      };
      uploadSessions.set(sessionId, session);
      reservationId = null;
      reservedStandardCode = null;
      return res.json({
        transport: STANDARD_UPLOAD_TRANSPORT,
        sessionId,
        fileId,
        uploadToken,
        chunkSize: STANDARD_UPLOAD_CHUNK_SIZE,
        files: standardFiles.map((file, index) => ({ index, fileName: file.originalName, fileSize: file.fileSize, chunkCount: file.chunkCount })),
      });
    }
    const { fileName, fileSize, mimeType, chunkCount, chunkSize, header, ciphertextSizes, code: providedCode } = req.body;
    if (providedCode !== undefined && !isShareCode(providedCode)) {
      return res.status(400).json({ error: "Invalid code format", code: "INVALID_CODE_FORMAT" });
    }

    if (!fileName || typeof fileSize !== "number" || fileSize < 0 || !mimeType || typeof chunkCount !== "number" || typeof chunkSize !== "number" || !header || !Array.isArray(ciphertextSizes)) {
      return res.status(400).json({ error: "Missing or invalid upload session fields" });
    }
    if (fileSize > Math.min(MAX_FILE_SIZE, MAX_SHARE_BYTES)) {
      return res.status(413).json({ error: `File too large. Maximum size: ${MAX_FILE_SIZE} bytes` });
    }
    if (chunkSize < 1024 * 1024 || chunkSize > 4 * 1024 * 1024) {
      return res.status(400).json({ error: "Chunk size must be between 1MB and 4MB" });
    }

    const headerBuffer = Buffer.from(header, "base64url");
    const parsed = parseClientEncryptionHeader(headerBuffer);
    if (parsed.chunkCount !== chunkCount || parsed.fileName !== fileName || parsed.fileSize !== fileSize) {
      return res.status(400).json({ error: "Client header metadata mismatch" });
    }
    if (ciphertextSizes.length !== chunkCount || ciphertextSizes.some((size, i) => size !== parsed.ciphertextSizes[i])) {
      return res.status(400).json({ error: "Ciphertext size mismatch" });
    }

    reservationId = await reserveQuota(parsed.totalBytes);
    storageKey = generateStorageKey();
    await fs.promises.writeFile(getPartialPath(storageKey), headerBuffer, { flag: "wx", mode: 0o600 });

    let fileId = providedCode;
    if (fileId === undefined) {
      fileId = await generateUniqueCode({ reserve: true });
    } else if (await store.findOne({ file_id: fileId }) || pendingShareCodes.has(fileId)) {
      releaseReservation(reservationId);
      await abortUpload(storageKey).catch(() => {});
      return res.status(409).json({ error: "Code already in use", code: "CODE_CONFLICT" });
    } else {
      pendingShareCodes.add(fileId);
    }

    const sessionId = crypto.randomBytes(24).toString("hex");
    const uploadToken = crypto.randomBytes(32).toString("hex");
    const session = {
      sessionId,
      fileId,
      storageKey,
      fileName,
      mimeType,
      fileSize,
      chunkCount,
      chunkSize,
      headerBytes: headerBuffer,
      ciphertextSizes: parsed.ciphertextSizes,
      offsets: parsed.offsets,
      totalBytes: parsed.totalBytes,
      receivedChunks: new Set(),
      inFlight: new Set(),
      tokenHash: hashUploadToken(uploadToken),
      reservationId,
      createdAt: Date.now(),
    };

    uploadSessions.set(sessionId, session);
    res.json({
      sessionId,
      fileId,
      chunkSize,
      uploadToken,
      ciphertextBytes: parsed.totalBytes - headerBuffer.length,
    });
  } catch (error) {
    if (reservationId) releaseReservation(reservationId);
    if (storageKey) await abortUpload(storageKey).catch(() => {});
    if (reservedStandardCode) pendingShareCodes.delete(reservedStandardCode);
    console.error("[Upload Session] Error:", error.message);
    if (error instanceof QuotaExceededError) {
      return res.status(507).json({ error: "Storage quota exceeded", code: error.code });
    }
    if (error instanceof FileTooLargeError) {
      return res.status(413).json({ error: "File too large", code: error.code });
    }
    res.status(500).json({ error: "Failed to create upload session" });
  }
});

app.post('/upload-standard-chunk/:sessionId/:fileIndex/:chunkIndex', async (req, res) => {
  let session;
  let file;
  try {
    const fileIndex = Number.parseInt(req.params.fileIndex, 10);
    const chunkIndex = Number.parseInt(req.params.chunkIndex, 10);
    session = uploadSessions.get(req.params.sessionId);
    if (!session || session.mode !== STANDARD_UPLOAD_TRANSPORT) return res.status(404).json({ error: "Upload session not found or expired" });
    if (!hasUploadToken(req, session)) return res.status(401).json({ error: "Invalid upload token" });
    if (!Number.isInteger(fileIndex) || fileIndex < 0 || fileIndex >= session.files.length) return res.status(400).json({ error: "Invalid file index" });
    file = session.files[fileIndex];
    if (!Number.isInteger(chunkIndex) || chunkIndex < 0 || chunkIndex >= file.chunkCount) return res.status(400).json({ error: "Invalid chunk index" });
    if (chunkIndex !== file.nextChunk || file.receivedChunks.has(chunkIndex)) return res.status(409).json({ error: "Chunks must be uploaded in order" });
    const expected = Math.min(file.chunkSize, file.fileSize - chunkIndex * file.chunkSize);
    const declared = req.get("content-length");
    if (!declared || Number(declared) !== expected) {
      req.resume();
      await abortStandardSession(session);
      return res.status(400).json({ error: "Chunk content length mismatch", expected });
    }
    let received = 0;
    const transform = new Transform({
      transform(chunk, _encoding, callback) {
        received += chunk.length;
        if (received > expected) return callback(new Error("CHUNK_SIZE_MISMATCH"));
        try {
          const encrypted = file.cipher.update(chunk);
          file.ciphertextLength += encrypted.length;
          callback(null, encrypted);
        } catch (error) { callback(error); }
      },
    });
    await pipeline(req, transform, fs.createWriteStream(getPartialPath(file.storageKey), { flags: "a", mode: 0o600 }));
    if (received !== expected) throw new Error("CHUNK_SIZE_MISMATCH");
    file.receivedChunks.add(chunkIndex);
    file.nextChunk += 1;
    file.receivedBytes += received;
    return res.json({ success: true, fileIndex, chunkIndex, received: file.receivedChunks.size, total: file.chunkCount });
  } catch (error) {
    if (session) await abortStandardSession(session);
    if (!res.headersSent) return res.status(error.message === "CHUNK_SIZE_MISMATCH" ? 400 : 500).json({ error: error.message === "CHUNK_SIZE_MISMATCH" ? "Chunk size mismatch" : "Failed to upload chunk" });
  }
});

app.post('/upload-chunk/:sessionId/:chunkIndex', async (req, res) => {
  let session = null;
  let chunkIndex = -1;
  let inFlight = false;

  try {
    chunkIndex = parseInt(req.params.chunkIndex, 10);
    if (!Number.isInteger(chunkIndex) || chunkIndex < 0) {
      return res.status(400).json({ error: 'Invalid chunk index' });
    }

    session = uploadSessions.get(req.params.sessionId);
    if (!session) {
      return res.status(404).json({ error: 'Upload session not found or expired' });
    }
    if (!hasUploadToken(req, session)) {
      return res.status(401).json({ error: 'Invalid upload token' });
    }
    if (chunkIndex >= session.chunkCount) {
      return res.status(400).json({ error: 'Chunk index exceeds total chunk count' });
    }
    if (session.receivedChunks.has(chunkIndex) || session.inFlight.has(chunkIndex)) {
      return res.status(409).json({ error: 'Chunk already received' });
    }

    const expected = session.ciphertextSizes[chunkIndex];
    const declared = req.get('content-length');
    if (!declared || Number(declared) !== expected) {
      req.resume();
      return res.status(400).json({ error: 'Chunk content length mismatch', expected });
    }

    session.inFlight.add(chunkIndex);
    inFlight = true;

    let received = 0;
    const limiter = new Transform({
      transform(chunk, _encoding, callback) {
        received += chunk.length;
        if (received > expected) {
          callback(new Error('CHUNK_SIZE_MISMATCH'));
          return;
        }
        callback(null, chunk);
      },
    });
    const writeStream = fs.createWriteStream(getPartialPath(session.storageKey), {
      flags: 'r+',
      start: session.offsets[chunkIndex],
      mode: 0o600,
    });

    await pipeline(req, limiter, writeStream);
    if (received !== expected) {
      throw new Error('CHUNK_SIZE_MISMATCH');
    }

    session.receivedChunks.add(chunkIndex);
    res.json({
      success: true,
      chunkIndex,
      received: session.receivedChunks.size,
      total: session.chunkCount,
    });
  } catch (error) {
    console.error('[Upload Chunk] Error:', error.message);
    if (!res.headersSent) {
      const status = error.message === 'CHUNK_SIZE_MISMATCH' ? 400 : 500;
      res.status(status).json({ error: status === 400 ? 'Chunk size mismatch' : 'Failed to upload chunk' });
    }
  } finally {
    if (session && inFlight) session.inFlight.delete(chunkIndex);
  }
});

app.delete('/upload-session/:sessionId', express.json(), async (req, res) => {
  const { sessionId } = req.params;
  const token = req.get('X-Upload-Token');
  const removed = await abortUploadSession(sessionId, token);
  if (!removed) {
    return res.status(404).json({ error: 'Upload session not found or invalid token' });
  }
  res.json({ success: true });
});

app.post('/upload-finalize/:sessionId', express.json(), async (req, res) => {
  let session = null;
  let finalized = false;

  try {
    session = uploadSessions.get(req.params.sessionId);
    if (!session) {
      return res.status(404).json({ error: 'Upload session not found or expired' });
    }
    if (!hasUploadToken(req, session)) {
      return res.status(401).json({ error: 'Invalid upload token' });
    }

    if (session.mode === STANDARD_UPLOAD_TRANSPORT) {
      for (const file of session.files) {
        if (file.receivedChunks.size !== file.chunkCount || file.receivedBytes !== file.fileSize) {
          return res.status(400).json({ error: 'Missing chunks or incomplete file' });
        }
      }
      const uploadedFiles = [];
      for (const file of session.files) {
        const finalChunk = file.cipher.final();
        file.ciphertextLength += finalChunk.length;
        await fs.promises.appendFile(getPartialPath(file.storageKey), Buffer.concat([finalChunk, file.cipher.getAuthTag(), file.wrappedKey]));
        const handle = await fs.promises.open(getPartialPath(file.storageKey), 'r+');
        try {
          const header = Buffer.alloc(13);
          await handle.read(header, 0, header.length, 0);
          header.writeUInt32BE(file.ciphertextLength, 5);
          await handle.write(header, 0, header.length, 0);
        } finally { await handle.close(); }
        await finalizeUpload(file.storageKey, file.prefixLength + file.ciphertextLength + TAG_SIZE + file.wrappedKey.length);
        const encFileName = await encrypt(Buffer.from(file.originalName, "utf8"), fileMetadataNameAad(session.internalId, FILE_AAD_VERSION));
        const encFileUrl = await encrypt(Buffer.from(file.storageKey, "utf8"), fileMetadataUrlAad(session.internalId, FILE_AAD_VERSION));
        uploadedFiles.push({
          enc_file_name: encFileName.toString("base64"),
          enc_file_url: encFileUrl.toString("base64"),
          file_size: file.fileSize,
          mime_type: file.mimeType,
          encryption_version: 1,
          aad_version: FILE_AAD_VERSION,
          metadata_format: FILE_METADATA_FORMAT,
          streaming: true,
          storage_key_hash: hashStorageKey(file.storageKey),
        });
      }
      const newFile = {
        file_id: session.fileId,
        internal_id: session.internalId,
        files: uploadedFiles,
        download_count: 0,
        expiry_time: new Date(Date.now() + SHARE_EXPIRY_MS),
        is_encrypted: true,
        encryption_version: 1,
        aad_version: FILE_AAD_VERSION,
        metadata_format: FILE_METADATA_FORMAT,
        streaming: true,
        e2ee: false,
      };
      await store.save(newFile);
      commitReservation(session.reservationId);
      finalized = true;
      forgetUploadSession(req.params.sessionId);
      return res.json({
        message: 'Files uploaded successfully',
        code: session.fileId,
        files: session.files.map((file) => ({ file_name: file.originalName, file_url: `/download/${session.fileId}/${session.files.indexOf(file)}`, file_size: file.fileSize, mime_type: file.mimeType })),
      });
    }

    const { chunkCount } = req.body;
    if (chunkCount !== undefined && chunkCount !== session.chunkCount) {
      return res.status(400).json({ error: 'Chunk count mismatch' });
    }

    const missing = [];
    for (let i = 0; i < session.chunkCount; i++) {
      if (!session.receivedChunks.has(i)) missing.push(i);
    }
    if (missing.length > 0) {
      return res.status(400).json({ error: 'Missing chunks', missing });
    }

    const partialPath = getPartialPath(session.storageKey);
    const stat = await fs.promises.stat(partialPath);
    if (stat.size !== session.totalBytes) {
      return res.status(400).json({ error: 'Uploaded ciphertext size mismatch' });
    }

    await finalizeUpload(session.storageKey, session.totalBytes);
    finalized = true;

    const encFileName = await encrypt(Buffer.from(session.fileName, "utf8"), fileMetadataNameAad(session.fileId, FILE_AAD_VERSION));
    const encFileUrl = await encrypt(Buffer.from(session.storageKey, "utf8"), fileMetadataUrlAad(session.fileId, FILE_AAD_VERSION));

    const fileRecord = {
      file_id: session.fileId,
      files: [{
        enc_file_name: encFileName.toString("base64"),
        enc_file_url: encFileUrl.toString("base64"),
        file_size: session.fileSize,
        mime_type: session.mimeType,
        encryption_version: 2,
        aad_version: FILE_AAD_VERSION,
        metadata_format: FILE_METADATA_FORMAT,
        e2ee: true,
        chunk_count: session.chunkCount,
        storage_key_hash: hashStorageKey(session.storageKey),
      }],
      download_count: 0,
      expiry_time: new Date(Date.now() + SHARE_EXPIRY_MS),
      is_encrypted: true,
      encryption_version: 2,
      aad_version: FILE_AAD_VERSION,
      metadata_format: FILE_METADATA_FORMAT,
      e2ee: true,
    };

    await store.save(fileRecord);
    commitReservation(session.reservationId);
    forgetUploadSession(req.params.sessionId);

    res.json({
      message: 'File uploaded successfully (E2EE)',
      code: session.fileId,
      files: [{
        file_name: session.fileName,
        file_url: session.storageKey,
        file_size: session.fileSize,
      }],
    });
  } catch (error) {
    console.error('[Upload Finalize] Error:', error.message);
    if (session) {
      if (session.mode === STANDARD_UPLOAD_TRANSPORT) {
        await abortStandardSession(session);
      } else {
        if (finalized) await deleteFile(session.storageKey).catch(() => {});
        releaseReservation(session.reservationId);
        forgetUploadSession(req.params.sessionId);
      }
    }
    if (!res.headersSent) {
      res.status(500).json({ error: 'Failed to finalize upload' });
    }
  }
});

app.post("/share-text-e2ee", express.json({ limit: "2mb" }), async (req, res) => {
  let reservationId = null;
  let storageKey = null;

  try {
    const { encrypted, code: providedCode } = req.body;
    if (providedCode !== undefined && !isShareCode(providedCode)) {
      return res.status(400).json({ error: "Invalid code format", code: "INVALID_CODE_FORMAT" });
    }
    if (!encrypted || encrypted.version !== 2 || typeof encrypted.nonce !== "string" || typeof encrypted.ciphertext !== "string" || typeof encrypted.authTag !== "string" || !Number.isInteger(encrypted.originalLength) || encrypted.originalLength < 0 || encrypted.originalLength > MAX_FILE_SIZE) {
      return res.status(400).json({ error: "Invalid encrypted text payload" });
    }

    let textId = providedCode;
    if (textId === undefined) {
      textId = await generateUniqueCode();
    } else if (await store.findOne({ file_id: textId }) || pendingShareCodes.has(textId)) {
      return res.status(409).json({ error: "Code already in use", code: "CODE_CONFLICT" });
    }

    const envelope = Buffer.from(JSON.stringify({
      version: encrypted.version,
      nonce: encrypted.nonce,
      ciphertext: encrypted.ciphertext,
      authTag: encrypted.authTag,
      originalLength: encrypted.originalLength,
    }), "utf8");

    reservationId = await reserveQuota(envelope.length);
    storageKey = generateStorageKey();

    await fs.promises.writeFile(getPartialPath(storageKey), envelope, { flag: "w", mode: 0o600 });
    await finalizeUpload(storageKey, envelope.length);

    const encFileUrl = await encrypt(Buffer.from(storageKey, "utf8"), textAad(textId, "url"));
    const newText = {
      file_id: textId,
      file_name: "text",
      enc_file_url: encFileUrl.toString("base64"),
      file_size: encrypted.originalLength,
      download_count: 0,
      expiry_time: new Date(Date.now() + SHARE_EXPIRY_MS),
      is_encrypted: true,
      encryption_version: 2,
      aad_version: FILE_AAD_VERSION,
      metadata_format: FILE_METADATA_FORMAT,
      e2ee: true,
      storage_key_hash: hashStorageKey(storageKey),
    };

    await store.save(newText);
    commitReservation(reservationId);
    reservationId = null;

    res.json({
      message: "Text shared successfully (E2EE)",
      code: textId,
    });
  } catch (error) {
    if (reservationId) releaseReservation(reservationId);
    if (storageKey) await deleteFile(storageKey).catch(() => {});
    console.error("[E2EE Text Share] Error:", error.message);
    if (error instanceof QuotaExceededError) {
      return res.status(507).json({ error: "Storage quota exceeded", code: error.code });
    }
    res.status(500).json({ error: "E2EE text share failed" });
  }
});

/* --------------------------------
   E2EE Text Receive (Returns ciphertext)
------------------------------- */

app.get("/receive-text-e2ee/:code", async (req, res) => {
  try {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const code = req.params.code;
    if (!isExistingShareCode(code)) {
      return res.status(400).json({ error: "Invalid code format", code: "INVALID_CODE_FORMAT" });
    }

    const file = await store.findOne({ file_id: code });
    if (!file) {
      return res.status(404).json({ message: "Invalid code" });
    }
    if (file.expiry_time && new Date(file.expiry_time) < new Date()) {
      return res.status(410).json({ error: "File has expired", code: "EXPIRED" });
    }
    if (!isE2EERecord(file) || file.file_name !== "text" || file.encryption_version !== 2) {
      return res.status(400).json({ error: "Not an E2EE text share", code: "NOT_E2EE_TEXT" });
    }

    let storageKey;
    if (file.enc_file_url) {
      const encUrlBuffer = Buffer.from(file.enc_file_url, "base64");
      storageKey = (await decrypt(encUrlBuffer, textAad(file.file_id, "url"))).toString("utf8");
    } else {
      return res.status(400).json({ error: "Invalid E2EE text metadata" });
    }

    const raw = await fs.promises.readFile(getStoragePath(storageKey));
    const encrypted = JSON.parse(raw.toString("utf8"));
    if (encrypted.version !== 2 || typeof encrypted.nonce !== "string" || typeof encrypted.ciphertext !== "string" || typeof encrypted.authTag !== "string" || !Number.isInteger(encrypted.originalLength)) {
      return res.status(500).json({ error: "Invalid E2EE text envelope" });
    }


    res.json({
      type: "encrypted-text",
      e2ee: true,
      encrypted: {
        version: encrypted.version,
        nonce: encrypted.nonce,
        ciphertext: encrypted.ciphertext,
        authTag: encrypted.authTag,
        originalLength: encrypted.originalLength,
      },
    });
  } catch (error) {
    console.error("[E2EE Text Receive] Error:", error.message);
    if (error instanceof EncryptionError) {
      return res.status(500).json({ error: "Decryption failed", code: error.code });
    }
    if (error instanceof StorageError) {
      return res.status(404).json({ error: "File not found", code: error.code });
    }
    res.status(500).json({ error: "E2EE text receive failed" });
  }
});

/* --------------------------------
   Resend (upload with specific code)
------------------------------- */

app.post("/resend", upload.single("file"), upload.wrap(async (req, res) => {
  let reservationId = null;
  let storageKey = null;
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded" });
    }

    let fileId = req.body.recipientCode;
    if (fileId !== undefined && !isShareCode(fileId)) {
      return res.status(400).json({ error: "Invalid code format", code: "INVALID_CODE_FORMAT" });
    }
    if (fileId === undefined) {
      fileId = await generateUniqueCode();
    } else {
      const exists = await store.findOne({ file_id: fileId });
      if (exists || pendingShareCodes.has(fileId)) {
        fileId = await generateUniqueCode();
      }
    }

    if (req.file.size > MAX_FILE_SIZE) {
      return res.status(413).json({ error: `File too large. Maximum size: ${MAX_FILE_SIZE} bytes` });
    }
    
    const internalId = crypto.randomBytes(16).toString("hex");
    reservationId = await reserveStorageQuota(req.file.size + TAG_SIZE + 64, { purpose: 'resend' });

    storageKey = generateStorageKey();
    const associatedData = fileContentAad(internalId, FILE_AAD_VERSION);

    const input = fs.createReadStream(req.file.path, { signal: req.uploadSignal });
    const encrypted = fs.createWriteStream(getPartialPath(storageKey), { flags: "wx", mode: 0o600, signal: req.uploadSignal });
    const complete = finished(encrypted); complete.catch(() => {});
    encrypted.on("error", error => input.destroy(error));
    try {
      await encryptStream(input, encrypted, associatedData, req.file.size);
      encrypted.end(); await complete;
    } finally { input.destroy(); encrypted.destroy(); }
    const encryptedSize = (await fs.promises.stat(getPartialPath(storageKey))).size;

    await finalizeUpload(storageKey, encryptedSize);

    const encFileName = await encrypt(Buffer.from(req.file.originalname, "utf8"), fileMetadataNameAad(internalId, FILE_AAD_VERSION));
    const encFileUrl = await encrypt(Buffer.from(storageKey, "utf8"), fileMetadataUrlAad(internalId, FILE_AAD_VERSION));

    const newFile = {
      file_id: fileId,
      internal_id: internalId,
      files: [{
        enc_file_name: encFileName.toString("base64"),
        enc_file_url: encFileUrl.toString("base64"),
        file_size: req.file.size,
        mime_type: req.file.mimetype,
        encryption_version: 1,
        aad_version: FILE_AAD_VERSION,
        metadata_format: FILE_METADATA_FORMAT,
        storage_key_hash: hashStorageKey(storageKey),
      }],
      download_count: 0,
      expiry_time: new Date(Date.now() + SHARE_EXPIRY_MS),
      is_encrypted: true,
      encryption_version: 1,
      aad_version: FILE_AAD_VERSION,
      metadata_format: FILE_METADATA_FORMAT,
      streaming: false,
      e2ee: false,
    };

    await store.save(newFile);
    commitStorageReservation(reservationId);
    reservationId = null;

    res.json({
      message: "File resent successfully",
      code: fileId,
      files: [{
        file_name: req.file.originalname,
        file_url: `/download/${fileId}/0`,
        file_size: req.file.size,
      }],
    });
  } catch (error) {
    if (reservationId) releaseStorageReservation(reservationId);
    if (storageKey) await deleteFile(storageKey).catch(() => {});
    console.error(error);
    if (error instanceof EncryptionError) {
      return res.status(500).json({ error: "Encryption failed", code: error.code });
    }
    if (error instanceof QuotaExceededError) {
      return res.status(507).json({ error: "Storage quota exceeded", code: error.code });
    }
    if (error instanceof DiskSpaceError) {
      return res.status(507).json({ error: "Insufficient disk space", code: error.code });
    }
    if (error instanceof FileTooLargeError) {
      return res.status(413).json({ error: "File too large", code: error.code });
    }
    res.status(500).json({ error: "Resend failed" });
  }
}));

/* --------------------------------
   Share Text
------------------------------- */

app.post("/share-text", async (req, res) => {
  let uploadSlotAcquired = false;
  try {
    if (!acquireUploadSlot()) {
      res.set("Retry-After", "15");
      return res.status(429).json({ error: "Too many concurrent uploads", code: "UPLOAD_CONCURRENCY_LIMIT", retryAfter: 15 });
    }
    uploadSlotAcquired = true;

    if (typeof req.body?.text !== "string" || !req.body.text.length) {
      return res.status(400).json({ error: "Text required", code: "TEXT_REQUIRED" });
    }

    const textBuffer = Buffer.from(req.body.text, "utf8");
    if (textBuffer.length > MAX_FILE_SIZE) {
      return res.status(413).json({ error: "Text too large", code: "TEXT_TOO_LARGE" });
    }
    const internalId = crypto.randomBytes(16).toString("hex");
    // Inline text lives in the share record, so it does not reserve space on the upload volume.
    const encryptedText = await encrypt(textBuffer, textAad(internalId));

    const newText = await saveWithUniqueCode(async () => {
      const textId = await generateUniqueCode();
      return {
        file_id: textId,
        internal_id: internalId,
        file_name: "text",
        file_url: encryptedText.toString("base64"),
        file_size: textBuffer.length,
        download_count: 0,
        expiry_time: new Date(Date.now() + SHARE_EXPIRY_MS),
        is_encrypted: true,
        encryption_version: 1,
        aad_version: FILE_AAD_VERSION,
        metadata_format: FILE_METADATA_FORMAT,
      };
    });

    res.json({
      message: "Text shared successfully",
      code: newText.file_id,
    });
  } catch (error) {
    console.error(error);
    if (error instanceof EncryptionError || error instanceof KeyManagementError) {
      return res.status(500).json({ error: "Encryption failed", code: error.code });
    }
    res.status(500).json({ error: "Text sharing failed" });
  } finally {
    if (uploadSlotAcquired) releaseUploadSlot();
  }
});

/* --------------------------------
   Convert PDF to DOCX (High-fidelity)
------------------------------- */

/* --------------------------------
   Python environment for PDF conversion
------------------------------- */

const PDF_SCRIPT_PATH = path.join(__dirname, "pdf_converter.py");
const PDF_VENV_PYTHON = path.join(
  __dirname,
  ".venv",
  process.platform === "win32" ? "Scripts" : "bin",
  process.platform === "win32" ? "python.exe" : "python"
);

function resolvePdfPython() {
  if (process.env.PDF_PYTHON_BIN) return process.env.PDF_PYTHON_BIN;
  if (fs.existsSync(PDF_VENV_PYTHON)) return PDF_VENV_PYTHON;
  return process.platform === "win32" ? "python" : "python3";
}

const PDF_PYTHON_BIN = resolvePdfPython();

if (!process.env.PDF_PYTHON_BIN && !fs.existsSync(PDF_VENV_PYTHON)) {
  console.warn(
    "[PDF-to-DOCX] backend/.venv is missing; falling back to system Python. Run `npm install` in backend to provision it."
  );
}

const pdfTooling = {
  checked: false,
  ok: false,
  pythonVersion: null,
  pdf2docxVersion: null,
  error: null,
};

function lastJsonLine(text) {
  const lines = text.trim().split(/\r?\n/);
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i].trim();
    if (!line.startsWith("{")) continue;
    try {
      return JSON.parse(line);
    } catch {
      // keep scanning towards the start of stdout
    }
  }
  return null;
}

function checkPdfTooling() {
  return new Promise((resolve) => {
    let settled = false;

    const finish = (status) => {
      if (settled) return;
      settled = true;
      Object.assign(pdfTooling, status, { checked: true });

      console.log(`[PDF-to-DOCX] Python interpreter: ${PDF_PYTHON_BIN}`);
      if (pdfTooling.ok) {
        console.log(
          `[PDF-to-DOCX] pdf2docx ${pdfTooling.pdf2docxVersion} import OK (Python ${pdfTooling.pythonVersion})`
        );
      } else {
        console.error(`[PDF-to-DOCX] Dependency check failed: ${pdfTooling.error}`);
      }
      resolve(pdfTooling);
    };

    const proc = spawn(PDF_PYTHON_BIN, [PDF_SCRIPT_PATH, "--check"], {
      env: { ...process.env, PYTHONUNBUFFERED: "1", PYTHONIOENCODING: "utf-8" },
    });

    let stdout = "";
    let stderr = "";

    proc.stdout.on("data", (data) => {
      stdout += data.toString();
    });

    proc.stderr.on("data", (data) => {
      stderr += data.toString();
    });

    proc.on("error", (err) => {
      finish({ ok: false, error: `could not start interpreter: ${err.message}` });
    });

    proc.on("close", (code) => {
      const result = lastJsonLine(stdout);
      if (result && result.success) {
        finish({
          ok: true,
          pythonVersion: result.python_version || null,
          pdf2docxVersion: result.pdf2docx_version || "installed",
          error: null,
        });
        return;
      }

      const stderrLine = stderr.trim().split(/\r?\n/).filter(Boolean).pop();
      finish({
        ok: false,
        error: result?.error || stderrLine || `interpreter exited with code ${code}`,
      });
    });
  });
}

checkPdfTooling().catch(() => {});

function convertPdfToDocx(inputPath, outputPath) {
  return new Promise((resolve, reject) => {
    const pythonProcess = managedSpawn(PDF_PYTHON_BIN, [PDF_SCRIPT_PATH, inputPath, outputPath], {
      env: { ...process.env, PYTHONUNBUFFERED: "1", PYTHONIOENCODING: "utf-8" },
    });
    
    let stdout = "";
    let stderr = "";
    
    pythonProcess.stdout.on("data", (data) => {
      stdout += data.toString();
    });
    
    pythonProcess.stderr.on("data", (data) => {
      stderr += data.toString();
    });
    
    pythonProcess.on("close", (code) => {
      if (pythonProcess.jobError) return reject(pythonProcess.jobError);
      if (code !== 0) {
        console.error("[PDF-to-DOCX] Python process exited with code:", code);
        console.error("[PDF-to-DOCX] stderr:", stderr);
        reject(new Error(`Conversion failed with code ${code}: ${stderr}`));
        return;
      }
      
      try {
        const result = lastJsonLine(stdout);
        if (!result) {
          throw new Error("Converter did not return JSON");
        }

        if (result.success) {
          resolve(result.output_path);
        } else {
          reject(new Error(result.error || "Unknown conversion error"));
        }
      } catch (parseError) {
        console.error("[PDF-to-DOCX] Failed to parse result:", stdout);
        reject(new Error("Conversion failed: invalid response from converter"));
      }
    });
    
    pythonProcess.on("error", (err) => {
      console.error("[PDF-to-DOCX] Failed to spawn Python process:", err);
      reject(new Error("Conversion service unavailable"));
    });
  });
}

app.post("/convert-pdf-to-docx", upload.single("file"), upload.wrap(async (req, res) => {
  // Apply concurrency limit for PDF to DOCX (memory intensive)
  const limiter = getLimiter('pdfToDocx');
  await limiter.run(async () => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: "No file uploaded" });
      }
      
      if (req.file.mimetype !== "application/pdf") {
        return res.status(400).json({ error: "File must be a PDF" });
      }
      
      await secureTempManager.withSecureWorkDir(async (workDir) => {
        const inputPath = req.file.path;
        const outputPath = path.join(workDir, `output-${Date.now()}.docx`);
        try {
          console.log("[PDF-to-DOCX] Starting conversion");
          await convertPdfToDocx(inputPath, outputPath);
          console.log("[PDF-to-DOCX] Conversion completed");
          
          const docxBuffer = fs.readFileSync(outputPath);
          
          const filename = req.file.originalname.replace(/\.pdf$/i, ".docx");
          
          res.set({
            "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "Content-Disposition": `attachment; filename="${filename}"`,
            "Content-Length": docxBuffer.length,
          });
          
          res.send(docxBuffer);
        } catch (convError) {
          throw convError;
        }
      });
    } catch (error) {
      console.error("[PDF-to-DOCX] Error:", error.message);
      if (!res.headersSent && !res.destroyed) res.status(error.status || 500).json({ error: error.message || "PDF conversion failed", code: error.code });
    }
  });
}));

/* --------------------------------
   Merge PDF
------------------------------- */

const pdfMerger = new PdfMerger();
require("./pdf-security")(app, () => pdfMerger.getPythonBin(), upload);
const pdfSplitter = new PdfSplitter();
const pdfOrganizer = new PdfOrganizer();

app.post("/pdf/merge", upload.array("files", MAX_FILE_COUNT), upload.wrap(async (req, res) => {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ error: "No files uploaded", code: "INVALID_INPUT" });
    }
    if (req.files.length < 2) {
      return res.status(400).json({
        error: "Please upload at least two PDF files to merge.",
        code: "INVALID_INPUT",
      });
    }

    const files = req.files.map((f) => ({
      buffer: f.buffer,
      originalName: f.originalname,
      size: f.size,
    }));

    const merged = await pdfMerger.merge(files);

    const filename = merged.filename;
    const stats = merged.stats || {};

    res.set({
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Content-Length": merged.buffer.length,
      "X-Success": "true",
      "X-Output-Filename": filename,
      "X-Input-Files": String(stats.inputFiles || files.length),
      "X-Page-Count": String(stats.pageCount || 0),
      "X-Original-Size": String(stats.originalTotalSize || 0),
      "X-Output-Size": String(stats.outputSize || merged.buffer.length),
    });

    res.send(merged.buffer);
  } catch (error) {
    console.error("[PDF Merge] Error:", error.message);
    const status = (error.status || (error.code === 'INVALID_INPUT' || error.code === 'EMPTY_FILE' || error.code === 'PASSWORD_PROTECTED' || error.code === 'CORRUPTED_FILE' ? 400 :
                   error.code === 'FILE_TOO_LARGE' ? 413 :
                   error.code === 'MISSING_DEPENDENCY' ? 503 : 500));
    res.status(status).json({
      error: error.message || "Merge failed",
      code: error.code,
    });
  }
}));

/* --------------------------------
   Split PDF
-------------------------------- */

app.post("/pdf/split", upload.single("file"), upload.wrap(async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded", code: "INVALID_INPUT" });
    }

    // Parse split configuration from the request body (JSON string or parsed object).
    let config = {};
    if (req.body.splitConfig) {
      try {
        config = typeof req.body.splitConfig === "string"
          ? JSON.parse(req.body.splitConfig)
          : req.body.splitConfig;
      } catch (err) {
        return res.status(400).json({
          error: "Invalid split configuration",
          code: "INVALID_INPUT",
        });
      }
    } else if (req.body.mode) {
      config = { ...req.body };
    }

    const result = await pdfSplitter.split(
      {
        buffer: req.file.buffer,
        originalName: req.file.originalname,
        size: req.file.size,
      },
      config,
    );

    res.set({
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${result.filename}"`,
      "Content-Length": result.buffer.length,
      "X-Success": "true",
      "X-Output-Filename": result.filename,
      "X-Input-Pages": String(result.stats.inputPages || 0),
      "X-Output-Files": String(result.stats.outputFiles || 0),
      "X-Split-Mode": result.stats.mode || "",
      "X-Split-Outputs": JSON.stringify(result.outputs || []),
      "X-Original-Size": String(result.stats.originalTotalSize || 0),
      "X-Output-Size": String(result.stats.outputSize || result.buffer.length),
    });

    res.send(result.buffer);
  } catch (error) {
    console.error("[PDF Split] Error:", error.message);
    const status = (error.status || (error.code === 'INVALID_INPUT' || error.code === 'EMPTY_FILE' || error.code === 'PASSWORD_PROTECTED' || error.code === 'CORRUPTED_FILE' ? 400 :
                   error.code === 'FILE_TOO_LARGE' ? 413 :
                   error.code === 'MISSING_DEPENDENCY' ? 503 : 500));
    res.status(status).json({
      error: error.message || "Split failed",
      code: error.code,
    });
  }
}));

/* --------------------------------
   Organize PDF Pages
-------------------------------- */

app.post("/pdf/organize", upload.single("file"), upload.wrap(async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded", code: "INVALID_INPUT" });
    }

    let config = {};
    if (req.body.organizeConfig) {
      try {
        config = typeof req.body.organizeConfig === "string"
          ? JSON.parse(req.body.organizeConfig)
          : req.body.organizeConfig;
      } catch (err) {
        return res.status(400).json({
          error: "Invalid organize configuration",
          code: "INVALID_INPUT",
        });
      }
    } else if (req.body.pages) {
      try {
        config = {
          pages: typeof req.body.pages === "string"
            ? JSON.parse(req.body.pages)
            : req.body.pages,
        };
      } catch (err) {
        return res.status(400).json({
          error: "Invalid organize configuration",
          code: "INVALID_INPUT",
        });
      }
    }

    const result = await pdfOrganizer.organize(
      {
        buffer: req.file.buffer,
        originalName: req.file.originalname,
        size: req.file.size,
      },
      config,
    );

    res.set({
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${result.filename}"`,
      "Content-Length": result.buffer.length,
      "X-Success": "true",
      "X-Output-Filename": result.filename,
      "X-Organize-Input-Pages": String(result.stats.inputPages || 0),
      "X-Organize-Output-Pages": String(result.stats.pageCount || 0),
      "X-Organize-Deleted-Pages": String(result.stats.deletedPages || 0),
      "X-Organize-Rotated-Pages": String(result.stats.rotatedPages || 0),
      "X-Original-Size": String(result.stats.originalTotalSize || 0),
      "X-Output-Size": String(result.stats.outputSize || result.buffer.length),
    });

    res.send(result.buffer);
  } catch (error) {
    console.error("[PDF Organize] Error:", error.message);
    const status = (error.status || (error.code === 'INVALID_INPUT' || error.code === 'EMPTY_FILE' || error.code === 'PASSWORD_PROTECTED' || error.code === 'CORRUPTED_FILE' ? 400 :
                   error.code === 'FILE_TOO_LARGE' ? 413 :
                   error.code === 'MISSING_DEPENDENCY' ? 503 :
                   format === 'pdf' && error.code === 'TIMEOUT' ? 504 : 500));
    res.status(status).json({
      error: status >= 500
        ? (status === 503
          ? "PDF organize service unavailable"
          : "PDF organization failed. Please try again.")
        : (error.message || "PDF organization failed"),
      code: error.code,
    });
  }
}));

/* --------------------------------
   PDF conversion health
------------------------------- */

app.get("/health/pdf-to-docx", (req, res) => {
  res.status(pdfTooling.ok ? 200 : 503).json({
    ok: pdfTooling.ok,
    checked: pdfTooling.checked,
    dependency: "pdf2docx",
    version: pdfTooling.pdf2docxVersion,
    python_version: pdfTooling.pythonVersion,
    interpreter: path.basename(PDF_PYTHON_BIN),
  });
});

/* --------------------------------
   Background Removal Worker (Persistent)
------------------------------- */

const BG_REMOVER_WORKER_SCRIPT = path.join(__dirname, "background_remover_worker.py");
const BG_REMOVER_FALLBACK_SCRIPT = path.join(__dirname, "background_remover.py");
const BG_REMOVER_VENV_PYTHON = path.join(
  __dirname,
  ".venv",
  process.platform === "win32" ? "Scripts" : "bin",
  process.platform === "win32" ? "python.exe" : "python"
);

function resolveBgRemoverPython() {
  if (process.env.BG_REMOVER_PYTHON_BIN) return process.env.BG_REMOVER_PYTHON_BIN;
  if (fs.existsSync(BG_REMOVER_VENV_PYTHON)) return BG_REMOVER_VENV_PYTHON;
  return process.platform === "win32" ? "python" : "python3";
}

const BG_REMOVER_PYTHON_BIN = resolveBgRemoverPython();

if (!process.env.BG_REMOVER_PYTHON_BIN && !fs.existsSync(BG_REMOVER_VENV_PYTHON)) {
  console.warn(
    "[Background Remover] backend/.venv is missing; falling back to system Python. Run `npm install` in backend to provision it."
  );
}

// Persistent worker process
let bgRemoverWorker = null;
let workerReady = false;
let workerStarting = false;
let workerRequestId = 0;
const workerPendingRequests = new Map();

const bgRemoverTooling = {
  checked: false,
  ok: false,
  pythonVersion: null,
  rembgVersion: null,
  pillowVersion: null,
  supportedModels: [],
  error: null,
};

function startBgRemoverWorker() {
  if (bgRemoverWorker || workerStarting) return;
  
  workerStarting = true;
  console.log("[Background Remover] Starting persistent worker...");
  
  const proc = spawn(BG_REMOVER_PYTHON_BIN, [BG_REMOVER_WORKER_SCRIPT], {
    env: { ...process.env, PYTHONUNBUFFERED: "1", PYTHONIOENCODING: "utf-8" },
    detached: process.platform !== 'win32', windowsHide: true,
  });
  
  bgRemoverWorker = proc;
  let stdout = "";
  let stderr = "";
  let workerReadyResolve = null;
  let workerReadyReject = null;
  const workerReadyPromise = new Promise((resolve, reject) => {
    workerReadyResolve = resolve;
    workerReadyReject = reject;
  });
  
  proc.stdout.on("data", (data) => {
    stdout += data.toString();
    const lines = stdout.split("\n");
    stdout = lines.pop() || "";
    
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const msg = JSON.parse(trimmed);
        handleWorkerMessage(msg);
      } catch (e) {
        // Ignore non-JSON output
      }
    }
  });
  
  proc.stderr.on("data", (data) => {
    stderr = (stderr + data.toString()).slice(-8192);
    console.error("[Background Remover Worker stderr]:", data.toString());
  });
  
  proc.on("error", (err) => {
    console.error("[Background Remover] Worker failed to start:", err.message);
    workerStarting = false;
    bgRemoverWorker = null;
    workerReady = false;
    if (workerReadyReject) workerReadyReject(err);
    // Reject all pending requests
    for (const [, { reject }] of workerPendingRequests) {
      reject(new Error("Background removal worker failed to start"));
    }
    workerPendingRequests.clear();
  });
  
  proc.on("close", (code, signal) => {
    console.log(`[Background Remover] Worker exited with code ${code}, signal ${signal}`);
    if (stderr) console.error("[Background Remover] Worker stderr:", stderr);
    bgRemoverWorker = null;
    workerReady = false;
    workerStarting = false;
    if (workerReadyReject) workerReadyReject(new Error(`Worker exited with code ${code}`));
    // Reject all pending requests
    for (const [, { reject }] of workerPendingRequests) {
      reject(new Error("Background removal worker crashed"));
    }
    workerPendingRequests.clear();
    // Auto-restart after a delay
    setTimeout(() => {
      console.log("[Background Remover] Attempting to restart worker...");
      startBgRemoverWorker();
    }, 5000);
  });
  
  // Pre-warm the model after worker signals ready
  workerReadyPromise.then(() => {
    console.log("[Background Remover] Pre-warming model...");
    const warmupRequestId = ++workerRequestId;
    const warmupRequest = {
      requestId: warmupRequestId,
      input_path: path.join(__dirname, "test_image.jpg"),
      output_path: secureTempManager.generateTempPath("png"),
      mode: "ai",
      model: "isnet-general-use",
    };
    
    // Ensure temp directory exists
    secureTempManager.ensureTempDir();
    
    // Copy test image if needed
    if (!fs.existsSync(warmupRequest.input_path)) {
      console.warn("[Background Remover] Test image not found for warmup, skipping");
      return;
    }
    
    return new Promise((resolve, reject) => {
      workerPendingRequests.set(warmupRequestId, { resolve, reject });
      bgRemoverWorker.stdin.write(JSON.stringify(warmupRequest) + "\n");
      
      // Longer timeout for warmup (model loading)
      setTimeout(() => {
        if (workerPendingRequests.has(warmupRequestId)) {
          workerPendingRequests.delete(warmupRequestId);
          console.log("[Background Remover] Model warmup completed (or timed out)");
          resolve(); // Don't reject, just continue
        }
      }, 120000); // 2 minutes for warmup
    });
  }).catch(() => {
    // Ignore warmup errors
  });
}

function handleWorkerMessage(msg) {
  // Handle timing messages from worker
  if (msg.type === "timing") {
    const stage = msg.stage;
    const details = msg.details || {};
    const requestId = msg.request_id;
    const logPrefix = requestId ? `[BG-${requestId}]` : "[BG]";
    console.log(`${logPrefix} ${stage}`, details);
    return;
  }

  if (msg.status === "ready") {
    workerReady = true;
    workerStarting = false;
    console.log(`[Background Remover] Worker ready (PID: ${msg.pid})`);
    return;
  }
  
  if (msg.status === "shutdown") {
    workerReady = false;
    return;
  }
  
  // Response to a request
  if (msg.requestId !== undefined) {
    const pending = workerPendingRequests.get(msg.requestId);
    if (pending) {
      workerPendingRequests.delete(msg.requestId);
      if (msg.success) {
        pending.resolve(msg.output_path);
      } else {
        pending.reject(new Error(msg.error || "Unknown worker error"));
      }
    }
  }
}

function checkBgRemoverTooling() {
  return new Promise((resolve) => {
    let settled = false;

    const finish = (status) => {
      if (settled) return;
      settled = true;
      Object.assign(bgRemoverTooling, status, { checked: true });

      console.log(`[Background Remover] Python interpreter: ${BG_REMOVER_PYTHON_BIN}`);
      if (bgRemoverTooling.ok) {
        console.log(
          `[Background Remover] rembg ${bgRemoverTooling.rembgVersion}, Pillow ${bgRemoverTooling.pillowVersion} import OK (Python ${bgRemoverTooling.pythonVersion})`
        );
        console.log(`[Background Remover] Supported models: ${bgRemoverTooling.supportedModels.join(", ")}`);
      } else {
        console.error(`[Background Remover] Dependency check failed: ${bgRemoverTooling.error}`);
      }
      resolve(bgRemoverTooling);
    };

    const proc = spawn(BG_REMOVER_PYTHON_BIN, [BG_REMOVER_WORKER_SCRIPT, "--check"], {
      env: { ...process.env, PYTHONUNBUFFERED: "1", PYTHONIOENCODING: "utf-8" },
    });

    let stdout = "";
    let stderr = "";

    proc.stdout.on("data", (data) => {
      stdout += data.toString();
    });

    proc.stderr.on("data", (data) => {
      stderr += data.toString();
    });

    proc.on("error", (err) => {
      finish({ ok: false, error: `could not start interpreter: ${err.message}` });
    });

    proc.on("close", (code) => {
      const result = lastJsonLine(stdout);
      if (result && result.success) {
        finish({
          ok: true,
          pythonVersion: result.python_version || null,
          rembgVersion: result.rembg_version || "installed",
          pillowVersion: result.pillow_version || "installed",
          supportedModels: result.supported_models || [],
          error: null,
        });
        return;
      }

      const stderrLine = stderr.trim().split(/\r?\n/).filter(Boolean).pop();
      finish({
        ok: false,
        error: result?.error || stderrLine || `interpreter exited with code ${code}`,
      });
    });
  });
}

checkBgRemoverTooling().catch(() => {});

// Start worker on server startup
startBgRemoverWorker();

function removeBackground(inputPath, outputPath, options = {}) {
  return new Promise((resolve, reject) => {
    const totalStart = Date.now();
    const requestId = ++workerRequestId;
    const logPrefix = `[BG-${requestId}]`;
    
    console.log(`${logPrefix} Request received`, { inputPath, outputPath, mode: options.mode || "auto" });
    
    if (!workerReady || !bgRemoverWorker) {
      // Fallback to spawning a new process if worker not ready
      console.warn(`${logPrefix} Worker not ready, falling back to spawn`);
      const fallbackStart = Date.now();
      return removeBackgroundFallback(inputPath, outputPath, options)
        .then((result) => {
          console.log(`${logPrefix} Fallback completed`, { durationMs: Date.now() - fallbackStart });
          resolve(result);
        })
        .catch((err) => {
          console.error(`${logPrefix} Fallback failed`, { durationMs: Date.now() - fallbackStart, error: err.message });
          reject(err);
        });
    }
    
    const request = {
      requestId,
      input_path: inputPath,
      output_path: outputPath,
      mode: options.mode || "auto",
    };
    
    // For "auto" mode, no additional parameters needed - worker handles everything
    if (options.mode === "logo") {
      request.tolerance = options.tolerance;
      request.feather_radius = options.featherRadius;
      request.erode_size = options.erodeSize;
      request.submode = options.submode;
      request.background_color = options.backgroundColorCustom;
    } else if (options.mode === "ai") {
      request.model = options.model;
      request.alpha_matting = options.alphaMatting;
      request.alpha_matting_foreground_threshold = options.alphaMattingForegroundThreshold;
      request.alpha_matting_background_threshold = options.alphaMattingBackgroundThreshold;
      request.alpha_matting_erode_size = options.alphaMattingErodeSize;
    }
    // For "auto" mode, no extra params needed
    
    const worker = bgRemoverWorker;
    const signal = jobs.getStore()?.signal;
    let timer, termination;
    const abort = () => { workerReady = false; termination ||= stopTree(worker); };
    const cleanup = () => { clearTimeout(timer); signal?.removeEventListener('abort', abort); };
    workerPendingRequests.set(requestId, {
      resolve: async value => { cleanup(); await termination; signal?.aborted ? reject(signal.reason) : resolve(value); },
      reject: async error => { cleanup(); await termination; reject(signal?.aborted ? signal.reason : error); },
    });
    signal?.addEventListener('abort', abort, { once: true });
    if (signal?.aborted) abort();
    
    const sendStart = Date.now();
    // Send request to worker
    worker.stdin.write(JSON.stringify(request) + "\n", error => { if (error) abort(); });
    console.log(`${logPrefix} Request sent to worker`, { sendDurationMs: Date.now() - sendStart });
    
    // Timeout fallback
    timer = setTimeout(() => {
      if (workerPendingRequests.has(requestId)) {
        // Pending job rejection is performed by the worker's CLOSE handler.
        // Keep its processing slot and files until the worker has really stopped.
        abort();
      }
    }, 300000); // 5 minutes
  });
}

function removeBackgroundFallback(inputPath, outputPath, options = {}) {
  return new Promise((resolve, reject) => {
    const fallbackStart = Date.now();
    const requestId = `fb-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const logPrefix = `[${requestId}]`;
    
    const mode = options.mode || "auto";
    const args = [BG_REMOVER_FALLBACK_SCRIPT, inputPath, outputPath, mode];
    
    if (mode === "logo") {
      if (options.submode !== undefined) args.push(options.submode);
      if (options.tolerance !== undefined) args.push(options.tolerance.toString());
      if (options.featherRadius !== undefined) args.push(options.featherRadius.toString());
      if (options.erodeSize !== undefined) args.push(options.erodeSize.toString());
      if (options.backgroundColorPreset !== undefined) args.push(options.backgroundColorPreset);
      if (options.backgroundColorCustom !== null && options.backgroundColorCustom !== undefined) {
        const customStr = JSON.stringify(options.backgroundColorCustom);
        console.log("[DEBUG] backgroundColorCustom:", customStr);
        args.push(customStr);
      }
    } else if (mode === "ai") {
      if (options.model) args.push(options.model);
      if (options.alphaMatting !== undefined) args.push(options.alphaMatting.toString());
      if (options.alphaMattingForegroundThreshold !== undefined) args.push(options.alphaMattingForegroundThreshold.toString());
      if (options.alphaMattingBackgroundThreshold !== undefined) args.push(options.alphaMattingBackgroundThreshold.toString());
      if (options.alphaMattingErodeSize !== undefined) args.push(options.alphaMattingErodeSize.toString());
    }
    // For "auto" mode, no extra args needed
    
    console.log(`${logPrefix} Fallback: Spawning Python process`, { mode, args: args.slice(0, 5) });
    
    const spawnStart = Date.now();
    const pythonProcess = managedSpawn(BG_REMOVER_PYTHON_BIN, args, {
      env: { ...process.env, PYTHONUNBUFFERED: "1", PYTHONIOENCODING: "utf-8" },
    });
    console.log(`${logPrefix} Fallback: Process spawned`, { spawnDurationMs: Date.now() - spawnStart, pid: pythonProcess.pid });
    
    let stdout = "";
    let stderr = "";
    
    pythonProcess.stdout.on("data", (data) => {
      stdout += data.toString();
    });
    
    pythonProcess.stderr.on("data", (data) => {
      stderr += data.toString();
    });
    
    pythonProcess.on("close", (code) => {
      if (pythonProcess.jobError) return reject(pythonProcess.jobError);
      const totalDuration = Date.now() - fallbackStart;
      if (code !== 0) {
        console.error(`${logPrefix} Fallback: Python process exited with code`, { code, totalDurationMs: totalDuration });
        console.error(`${logPrefix} Fallback: stderr:`, stderr);
        reject(new Error(`Background removal failed with code ${code}: ${stderr}`));
        return;
      }
      
      try {
        const result = lastJsonLine(stdout);
        if (!result) {
          throw new Error("Background remover did not return JSON");
        }

        if (result.success) {
          console.log(`${logPrefix} Fallback: Completed successfully`, { totalDurationMs: totalDuration });
          resolve(result.output_path);
        } else {
          console.error(`${logPrefix} Fallback: Failed`, { error: result.error, totalDurationMs: totalDuration });
          reject(new Error(result.error || "Unknown background removal error"));
        }
      } catch (parseError) {
        console.error(`${logPrefix} Fallback: Failed to parse result`, { stdout: stdout.slice(-500), totalDurationMs: totalDuration });
        reject(new Error("Background removal failed: invalid response from processor"));
      }
    });
    
    pythonProcess.on("error", (err) => {
      console.error(`${logPrefix} Fallback: Failed to spawn Python process`, { error: err.message });
      reject(new Error("Background removal service unavailable"));
    });
  });
}

/* --------------------------------
   Background Removal Health Check
------------------------------- */

app.get("/health/background-remover", (req, res) => {
  res.status(bgRemoverTooling.ok ? 200 : 503).json({
    ok: bgRemoverTooling.ok,
    checked: bgRemoverTooling.checked,
    dependency: "rembg",
    version: bgRemoverTooling.rembgVersion,
    pillow_version: bgRemoverTooling.pillowVersion,
    python_version: bgRemoverTooling.pythonVersion,
    interpreter: path.basename(BG_REMOVER_PYTHON_BIN),
    supported_models: bgRemoverTooling.supportedModels,
    worker: {
      ready: workerReady,
      starting: workerStarting,
      pid: bgRemoverWorker?.pid || null,
    },
  });
});

/* --------------------------------
   Background Removal Endpoint
------------------------------- */

app.post("/image-tools/remove-background", upload.single("file"), upload.wrap(async (req, res) => {
  // Apply concurrency limit for background removal (memory intensive)
  const limiter = getLimiter('backgroundRemoval');
  const endpointStart = Date.now();
  const requestId = `req-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  const logPrefix = `[${requestId}]`;
  
  await limiter.run(async () => {
    const limiterStart = Date.now();
    try {
      if (!req.file) {
        return res.status(400).json({ error: "No file uploaded" });
      }

      // Validate image file type
      const allowedMimeTypes = ["image/jpeg", "image/png", "image/webp"];
      if (!allowedMimeTypes.includes(req.file.mimetype)) {
        return res.status(400).json({ error: "Unsupported file type. Supported: JPG, PNG, WEBP" });
      }

      // Validate file size (20MB max)
      const MAX_FILE_SIZE = BACKGROUND_UPLOAD_BYTES;
      if (req.file.size > MAX_FILE_SIZE) {
        return res.status(413).json({ error: "File too large. Maximum size is 20 MB." });
      }

      // Parse optional parameters (mode defaults to "auto" for automatic detection)
      const options = {
        mode: req.body.mode || "auto",
      };

      const inputPath = req.file.path;
      const outputPath = secureTempManager.generateTempPath("png");
      
      secureTempManager.ensureTempDir();
      
      console.log(`${logPrefix} Image received in temp storage`, { fileSize: req.file.size });
      
      try {
        console.log(`${logPrefix} Starting background removal`, { 
          fileName: req.file.originalname, 
          fileSize: req.file.size,
          mode: options.mode,
          limiterWaitMs: limiterStart - endpointStart
        });
        await removeBackground(inputPath, outputPath, options);
        console.log(`${logPrefix} Background removal completed`, { totalDurationMs: Date.now() - endpointStart });
        
        const readStart = Date.now();
        const outputBuffer = fs.readFileSync(outputPath);
        console.log(`${logPrefix} Output read`, { outputSize: outputBuffer.length, readDurationMs: Date.now() - readStart });
        
        // Clean up temp files
        fs.unlinkSync(inputPath);
        fs.unlinkSync(outputPath);
        
        // Generate output filename
        const baseName = req.file.originalname.replace(/\.[^.]+$/, "");
        const filename = `${baseName}_nobg.png`;
        
        res.set({
          "Content-Type": "image/png",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Content-Length": outputBuffer.length,
          "X-Original-Width": req.body.originalWidth || "",
          "X-Original-Height": req.body.originalHeight || "",
          "X-Model-Used": "auto",
          "X-Processing-Mode": "auto",
        });
        
        res.send(outputBuffer);
      } catch (convError) {
        // Clean up temp files on error
        if (fs.existsSync(inputPath)) fs.unlinkSync(inputPath);
        if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
        throw convError;
      }
    } catch (error) {
      console.error(`${logPrefix} Error:`, { error: error.message, totalDurationMs: Date.now() - endpointStart });
      const status = (error.status || (error.code === 'INVALID_INPUT' || error.code === 'UNSUPPORTED_FORMAT' ? 400 :
                     error.code === 'FILE_TOO_LARGE' ? 413 :
                     error.code === 'MISSING_DEPENDENCY' ? 503 : 500));
      res.status(status).json({ 
        error: error.message || "Background removal failed",
        code: error.code,
      });
    }
  });
}));

/* --------------------------------
   Conversion Router & Endpoints
------------------------------- */

const { getRouter } = require("./converters");
const libreoffice = require("./converters/libreoffice");
const router = getRouter();

/* LibreOffice startup diagnostics (non-fatal) */
libreoffice.logDiagnostics().catch((error) => {
  console.error("[LibreOffice] Diagnostic check failed:", error.message);
});

/* Health check for all conversions */
app.get("/health/conversions", (req, res) => {
  const conversions = router.getSupportedConversions();
  res.json({
    conversions: conversions.map(c => ({
      key: c.key,
      input: c.inputFormat,
      output: c.outputFormat,
      category: c.category,
    })),
    categories: router.getCategories(),
  });
});

/* Path-safe LibreOffice health check */
app.get("/health/word-to-pdf", (req, res) => {
  const status = libreoffice.getStatus();
  const healthy = status.available && status.conversionOk !== false;
  res.status(healthy ? 200 : 503).json({
    ok: healthy,
    dependency: "libreoffice",
    version: status.version,
    version_ok: status.versionOk,
    conversion_ok: status.conversionOk,
    conversion_error: status.conversionError,
    detected_via: status.source,
    portable: status.portable,
  });
});

/* LibreOffice diagnostic - runs smoke conversion on demand */
app.get("/health/word-to-pdf-diagnostic", processingGuard.wrap(async (req, res) => {
  const startTime = process.hrtime.bigint();
  try {
    const result = await libreoffice.verifyConversion();
    const durationMs = Number(process.hrtime.bigint() - startTime) / 1_000_000;
    
    const status = libreoffice.getStatus();
    res.json({
      ok: result.ok,
      dependency: "libreoffice",
      version: status.version,
      version_ok: status.versionOk,
      conversion_ok: result.ok,
      conversion_error: result.error,
      detected_via: status.source,
      portable: status.portable,
      diagnostic_duration_ms: Math.round(durationMs * 100) / 100,
    });
  } catch (error) {
    const durationMs = Number(process.hrtime.bigint() - startTime) / 1_000_000;
    res.status(500).json({
      ok: false,
      dependency: "libreoffice",
      error: error.message,
      diagnostic_duration_ms: Math.round(durationMs * 100) / 100,
    });
  }
}));

/* LibreOffice font diagnostics - runs fc-list and fc-cache on demand */
app.get("/health/word-to-pdf-font-diagnostic", processingGuard.wrap(async (req, res) => {
  const startTime = process.hrtime.bigint();
  try {
    const fontInfo = await libreoffice.investigateFonts(
      libreoffice.requireLibreOffice('font-diagnostic'),
      console
    );
    const durationMs = Number(process.hrtime.bigint() - startTime) / 1_000_000;
    
    const status = libreoffice.getStatus();
    res.json({
      ok: true,
      dependency: "libreoffice",
      version: status.version,
      version_ok: status.versionOk,
      font_diagnostics: fontInfo,
      diagnostic_duration_ms: Math.round(durationMs * 100) / 100,
    });
  } catch (error) {
    const durationMs = Number(process.hrtime.bigint() - startTime) / 1_000_000;
    res.status(500).json({
      ok: false,
      dependency: "libreoffice",
      error: error.message,
      diagnostic_duration_ms: Math.round(durationMs * 100) / 100,
    });
  }
}));

/* Generic conversion endpoint */
async function handleConversion(req, res, conversionKey) {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded" });
    }

    // Parse conversion key to get input/output formats
    const match = conversionKey.match(/^(.+)-to-(.+)$/);
    if (!match) {
      return res.status(400).json({ error: "Invalid conversion key" });
    }

    const [, inputFormat, outputFormat] = match;
    const options = { ...req.body };
    
    // Convert string options to proper types
    if (options.dpi) options.dpi = parseInt(options.dpi);
    if (options.quality) options.quality = parseInt(options.quality);
    if (options.grayscale) options.grayscale = options.grayscale === 'true';
    if (options.printBackground) options.printBackground = options.printBackground === 'true';
    if (options.pages) options.pages = options.pages;
    if (options.mode) options.mode = options.mode;

    const outputBuffer = await router.convert({
      inputBuffer: req.file.buffer,
      inputFormat,
      outputFormat,
      options,
    });

    // Detect if result is a ZIP file (PK header) - but exclude Office formats which are ZIP-based
    const isZipFormat = ['xlsx', 'docx', 'pptx'].includes(outputFormat);
    const isZip = !isZipFormat && outputBuffer.length >= 4 && 
      outputBuffer[0] === 0x50 && outputBuffer[1] === 0x4B && 
      (outputBuffer[2] === 0x03 || outputBuffer[2] === 0x05 || outputBuffer[2] === 0x07);

    let filename, mimeType;
    
    if (isZip) {
      // Multi-file output (e.g., HTML with assets, multiple CSV sheets)
      const baseName = req.file.originalname.replace(
        new RegExp(`\\.${inputFormat}$`, 'i'),
        ''
      );
      filename = `${baseName}_${outputFormat}.zip`;
      mimeType = 'application/zip';
    } else {
      // Single file output
      filename = req.file.originalname.replace(
        new RegExp(`\\.${inputFormat}$`, 'i'),
        `.${outputFormat}`
      );
      mimeType = router.getConverter(conversionKey).getMimeType(outputFormat);
    }

    res.set({
      "Content-Type": mimeType,
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Content-Length": outputBuffer.length,
    });

    res.send(outputBuffer);
  } catch (error) {
    console.error(`[${conversionKey}] Error:`, error.message);
    const status = (error.status || (error.code === 'INVALID_INPUT' || error.code === 'UNSUPPORTED_FORMAT' ? 400 :
                   error.code === 'FILE_TOO_LARGE' ? 413 :
                   error.code === 'MISSING_DEPENDENCY' ? 503 : 500));
    res.status(status).json({ 
      error: error.message || "Conversion failed",
      code: error.code,
      ...(error.details && error.details.safeDetail
        ? { detail: error.details.safeDetail }
        : {})
    });
  }
}

/* Phase 1 Conversion Endpoints */

// PDF to Word (with mode option)
app.post("/convert/pdf-to-word", upload.single("file"), upload.wrap(async (req, res) => {
  await handleConversion(req, res, 'pdf-to-docx');
}));

// Word to PDF
app.post("/convert/word-to-pdf", upload.single("file"), upload.wrap(async (req, res) => {
  await handleConversion(req, res, 'docx-to-pdf');
}));

// Excel to PDF
app.post("/convert/excel-to-pdf", upload.single("file"), upload.wrap(async (req, res) => {
  await handleConversion(req, res, 'xlsx-to-pdf');
}));

// PowerPoint to PDF
app.post("/convert/powerpoint-to-pdf", upload.single("file"), upload.wrap(async (req, res) => {
  await handleConversion(req, res, 'pptx-to-pdf');
}));

// PDF to JPG
app.post("/convert/pdf-to-jpg", upload.single("file"), upload.wrap(async (req, res) => {
  await handleConversion(req, res, 'pdf-to-jpg');
}));

// PDF to PNG
app.post("/convert/pdf-to-png", upload.single("file"), upload.wrap(async (req, res) => {
  await handleConversion(req, res, 'pdf-to-png');
}));

// PDF to Excel
app.post("/convert/pdf-to-excel", upload.single("file"), upload.wrap(async (req, res) => {
  await handleConversion(req, res, 'pdf-to-xlsx');
}));

// PDF to PowerPoint
app.post("/convert/pdf-to-powerpoint", upload.single("file"), upload.wrap(async (req, res) => {
  await handleConversion(req, res, 'pdf-to-pptx');
}));

// PDF to Text
app.post("/convert/pdf-to-text", upload.single("file"), upload.wrap(async (req, res) => {
  await handleConversion(req, res, 'pdf-to-txt');
}));

// PDF to HTML
app.post("/convert/pdf-to-html", upload.single("file"), upload.wrap(async (req, res) => {
  await handleConversion(req, res, 'pdf-to-html');
}));

// PDF to PDF/A
app.post("/convert/pdf-to-pdfa", upload.single("file"), upload.wrap(async (req, res) => {
  await handleConversion(req, res, 'pdf-to-pdfa');
}));

// Word to Text
app.post("/convert/word-to-text", upload.single("file"), upload.wrap(async (req, res) => {
  await handleConversion(req, res, 'docx-to-txt');
}));

// Word to HTML
app.post("/convert/word-to-html", upload.single("file"), upload.wrap(async (req, res) => {
  await handleConversion(req, res, 'docx-to-html');
}));

// Excel to CSV
app.post("/convert/excel-to-csv", upload.single("file"), upload.wrap(async (req, res) => {
  await handleConversion(req, res, 'xlsx-to-csv');
}));

// Text to PDF
app.post("/convert/text-to-pdf", upload.single("file"), upload.wrap(async (req, res) => {
  await handleConversion(req, res, 'txt-to-pdf');
}));

// HTML to PDF
app.post("/convert/html-to-pdf", upload.single("file"), upload.wrap(async (req, res) => {
  await handleConversion(req, res, 'html-to-pdf');
}));

// CSV to Excel
app.post("/convert/csv-to-excel", upload.single("file"), upload.wrap(async (req, res) => {
  await handleConversion(req, res, 'csv-to-xlsx');
}));

// RTF to Word
app.post("/convert/rtf-to-word", upload.single("file"), upload.wrap(async (req, res) => {
  await handleConversion(req, res, 'rtf-to-docx');
}));

// JPG to PDF
app.post("/convert/jpg-to-pdf", upload.single("file"), upload.wrap(async (req, res) => {
  await handleConversion(req, res, 'jpg-to-pdf');
}));

// PNG to PDF
app.post("/convert/png-to-pdf", upload.single("file"), upload.wrap(async (req, res) => {
  await handleConversion(req, res, 'png-to-pdf');
}));

// Multiple images to PDF
app.post("/convert/images-to-pdf", upload.array("files", 20), upload.wrap(async (req, res) => {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ error: "No files uploaded" });
    }

    const options = { ...req.body };
    if (options.pageSize) options.pageSize = options.pageSize;
    if (options.orientation) options.orientation = options.orientation;
    if (options.margin) options.margin = parseFloat(options.margin);

    const buffers = req.files.map(f => f.buffer);
    const formats = req.files.map(f => {
      const ext = f.originalname.split('.').pop().toLowerCase();
      return ext === 'jpeg' ? 'jpg' : ext;
    });

    const outputBuffer = await router.convertMultiple({
      inputBuffers: buffers,
      inputFormats: formats,
      outputFormat: 'pdf',
      options,
    });

    const filename = 'converted.pdf';

    res.set({
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Content-Length": outputBuffer.length,
    });

    res.send(outputBuffer);
  } catch (error) {
    console.error("[images-to-pdf] Error:", error.message);
    const status = (error.status || (error.code === 'INVALID_INPUT' || error.code === 'UNSUPPORTED_FORMAT' ? 400 :
                   error.code === 'FILE_TOO_LARGE' ? 413 :
                   error.code === 'MISSING_DEPENDENCY' ? 503 : 500));
    res.status(status).json({ 
      error: error.message || "Conversion failed",
      code: error.code 
    });
  }
}));

/* Image to Image Conversion Endpoints */

// JPG to PNG
app.post("/convert/jpg-to-png", upload.single("file"), upload.wrap(async (req, res) => {
  await handleConversion(req, res, 'jpg-to-png');
}));

// PNG to JPG
app.post("/convert/png-to-jpg", upload.single("file"), upload.wrap(async (req, res) => {
  await handleConversion(req, res, 'png-to-jpg');
}));

// WEBP to JPG
app.post("/convert/webp-to-jpg", upload.single("file"), upload.wrap(async (req, res) => {
  await handleConversion(req, res, 'webp-to-jpg');
}));

// JPG to WEBP
app.post("/convert/jpg-to-webp", upload.single("file"), upload.wrap(async (req, res) => {
  await handleConversion(req, res, 'jpg-to-webp');
}));

// PNG to WEBP
app.post("/convert/png-to-webp", upload.single("file"), upload.wrap(async (req, res) => {
  await handleConversion(req, res, 'png-to-webp');
}));

// SVG to PNG
app.post("/convert/svg-to-png", upload.single("file"), upload.wrap(async (req, res) => {
  await handleConversion(req, res, 'svg-to-png');
}));

/* --------------------------------
   Compression Router & Endpoints
------------------------------ */

const { getCompressionRouter } = require("./compression");
const compressionRouter = getCompressionRouter();

/* Compression health check */
app.get("/health/compression", processingGuard.wrap(async (req, res) => {
  try {
    // Check PDF compressor
    const pdfCompressor = compressionRouter.getCompressor('pdf');
    await pdfCompressor.checkPDFCompressorToolingCached();
    
    // Check image compressor
    const jpgCompressor = compressionRouter.getCompressor('jpg');
    await jpgCompressor.checkImageCompressorToolingCached();

    res.json({
      ok: true,
      pdf: { ok: true },
      image: { ok: true },
      bulk: { ok: true },
    });
  } catch (error) {
    res.status(503).json({
      ok: false,
      error: error.message,
    });
  }
}));

/* Generic compression endpoint */
function setSafeCompressionHeader(res, name, value, { preserveUnicode = false } = {}) {
  if (value === undefined || value === null) return;
  const original = String(value);
  const safe = original
    .replace(/[\r\n\u0000-\u001F\u007F-\uFFFF]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  // Fail closed before Express writes a response: this catches every dynamic
  // compression header in tests and prevents another late HTTP 500.
  require("http").validateHeaderValue(name, safe);
  res.set(name, safe);
  if (preserveUnicode && safe !== original) {
    const metadataName = `${name}-Base64`;
    const encoded = Buffer.from(original, "utf8").toString("base64");
    require("http").validateHeaderValue(metadataName, encoded);
    res.set(metadataName, encoded);
  }
}

async function handleCompression(req, res, format) {
  const controller = format === 'pdf' ? new AbortController() : undefined;
  const abort = () => { if (!res.writableFinished) controller?.abort(); };
  if (controller) {
    req.once?.('aborted', abort);
    res.once?.('close', abort);
    if (req.aborted || res.destroyed) abort();
  }
  try {
    controller?.signal.throwIfAborted();
    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded" });
    }

    const options = { ...req.body };
    
    // Convert string options to proper types
    if (options.quality) options.quality = options.quality; // Keep as string for preset handling
    if (options.level) options.level = options.level;
    if (options.mode) options.mode = options.mode;
    if (options.progressive) options.progressive = options.progressive === 'true';
    if (options.useOxipng) options.useOxipng = options.useOxipng === 'true';
    if (options.allowAnimated) options.allowAnimated = options.allowAnimated === 'true';
    if (options.width) options.width = parseInt(options.width);
    if (options.height) options.height = parseInt(options.height);

    const result = await compressionRouter.compress({
      inputBuffer: req.file.buffer,
      inputFormat: format,
      options,
      signal: controller?.signal,
    });
    controller?.signal.throwIfAborted();

    // Determine filename
    const baseName = req.file.originalname.replace(
      new RegExp(`\\.${format}$`, 'i'),
      ''
    );
    const filename = `${baseName}_compressed.${format === 'jpeg' ? 'jpg' : format}`;
    const mimeType = compressionRouter.getCompressor(format).getMimeType(format);

    // Send compressed file with stats in headers
    res.set({
      "Content-Type": mimeType,
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Content-Length": result.buffer.length,
      "X-Original-Size": result.stats.originalSize,
      "X-Compressed-Size": result.stats.compressedSize,
      "X-Bytes-Saved": result.stats.bytesSaved,
      "X-Reduction-Percent": result.stats.reductionPercent,
    });

    // Add format-specific headers
    if (result.stats.pageCount) {
      res.set("X-Page-Count", result.stats.pageCount);
    }
    if (result.stats.width && result.stats.height) {
      res.set("X-Width", result.stats.width);
      res.set("X-Height", result.stats.height);
    }
    if (result.stats.level) {
      setSafeCompressionHeader(res, "X-Compression-Level", result.stats.level);
    }
    if (result.stats.mode) {
      setSafeCompressionHeader(res, "X-Compression-Mode", result.stats.mode);
    }
    if (result.stats.quality) {
      setSafeCompressionHeader(res, "X-Quality", result.stats.quality);
    }
    if (result.stats.progressive !== undefined) {
      res.set("X-Progressive", String(result.stats.progressive));
    }
    if (result.stats.engine) {
      setSafeCompressionHeader(res, "X-Compression-Engine", result.stats.engine);
    }
    if (result.stats.method) {
      setSafeCompressionHeader(res, "X-Compression-Method", result.stats.method, { preserveUnicode: true });
    }
    if (result.stats.validation && result.stats.validation.valid !== undefined) {
      res.set("X-Validation-Valid", String(result.stats.validation.valid));
    }
    if (result.stats.warning) {
      setSafeCompressionHeader(res, "X-Warning", result.stats.warning, { preserveUnicode: true });
    }
    if (result.stats.targetAchieved !== undefined) {
      res.set("X-Target-Achieved", String(result.stats.targetAchieved));
    }
    if (result.stats.targetStatus) {
      setSafeCompressionHeader(res, "X-Target-Status", result.stats.targetStatus);
    }
    if (format === 'pdf') {
      setSafeCompressionHeader(res, "X-Target-Priority", String(result.stats.targetPriority));
      setSafeCompressionHeader(res, "X-PDF-Signed", String(result.stats.signedPdf));
      setSafeCompressionHeader(res, "X-PDF-Peak-Memory-Bytes", result.stats.peakMemoryBytes);
    }
    if (result.stats.targetSizeBytes != null) {
      res.set("X-Target-Size-Bytes", String(result.stats.targetSizeBytes));
    }
    if (result.stats.attempts != null) {
      res.set("X-Attempts", String(result.stats.attempts));
    }
    if (result.stats.processingTimeMs != null) {
      res.set("X-Processing-Time-Ms", String(result.stats.processingTimeMs));
    }
    if (result.stats.qualityWarning) {
      setSafeCompressionHeader(res, "X-Quality-Warning", result.stats.qualityWarning, { preserveUnicode: true });
    }
    if (result.stats.tierUsed) {
      setSafeCompressionHeader(res, "X-Compression-Tier", result.stats.tierUsed);
    }
    if (result.stats.selectableTextPreserved !== undefined) {
      res.set("X-Selectable-Text-Preserved", String(result.stats.selectableTextPreserved));
    }

    res.send(result.buffer);
  } catch (error) {
    if (controller?.signal.aborted) return;
    console.error(`[compress/${format}] Error:`, error.message);
    const status = (error.status || (error.code === 'INVALID_INPUT' || error.code === 'UNSUPPORTED_FORMAT' ? 400 :
                   error.code === 'FILE_TOO_LARGE' ? 413 :
                   error.code === 'PASSWORD_PROTECTED' ? 400 :
                   error.code === 'CORRUPTED_FILE' ? 400 :
                   error.code === 'MISSING_DEPENDENCY' ? 503 :
                   error.code === 'TIMEOUT' ? 504 : 500));
    res.status(status).json({ 
      error: error.message || "Compression failed",
      code: error.code,
      ...(error.details && { detail: error.details })
    });
  } finally {
    if (controller) {
      req.removeListener?.('aborted', abort);
      res.removeListener?.('close', abort);
    }
  }
}

/* Compression Endpoints */

// PDF Compression
app.post("/compress/pdf", upload.single("file"), upload.wrap(async (req, res) => {
  await handleCompression(req, res, 'pdf');
}));

// JPG Compression
app.post("/compress/jpg", upload.single("file"), upload.wrap(async (req, res) => {
  await handleCompression(req, res, 'jpg');
}));

// PNG Compression
app.post("/compress/png", upload.single("file"), upload.wrap(async (req, res) => {
  await handleCompression(req, res, 'png');
}));

// WEBP Compression
app.post("/compress/webp", upload.single("file"), upload.wrap(async (req, res) => {
  await handleCompression(req, res, 'webp');
}));

/* Bulk Image Compression */
app.post("/compress/images/bulk", upload.array("files", 50), upload.wrap(async (req, res) => {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ error: "No files uploaded" });
    }

    const options = { ...req.body };
    if (options.quality) options.quality = options.quality;
    if (options.mode) options.mode = options.mode;
    if (options.progressive) options.progressive = options.progressive === 'true';
    if (options.useOxipng) options.useOxipng = options.useOxipng === 'true';
    if (options.allowAnimated) options.allowAnimated = options.allowAnimated === 'true';

    // Prepare files array for bulk compressor
    const files = req.files.map(f => {
      const ext = f.originalname.split('.').pop().toLowerCase();
      const format = ext === 'jpeg' ? 'jpg' : ext;
      return {
        buffer: f.buffer,
        originalName: f.originalname,
        format,
      };
    });

    // Validate formats
    const supportedFormats = compressionRouter.getBulkSupportedFormats();
    const invalidFiles = files.filter(f => !supportedFormats.includes(f.format));
    if (invalidFiles.length > 0) {
      return res.status(400).json({
        error: `Unsupported file formats: ${invalidFiles.map(f => f.originalName).join(', ')}`,
        code: 'UNSUPPORTED_FORMAT',
        unsupportedFiles: invalidFiles.map(f => f.originalName),
      });
    }

    const result = await compressionRouter.compressBulk({ files, options });

    // Send ZIP file with stats in headers
    res.set({
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="compressed_images.zip"`,
      "Content-Length": result.zipBuffer.length,
      "X-Total-Files": result.stats.totalFiles,
      "X-Successful": result.stats.successful,
      "X-Failed": result.stats.failed,
      "X-Total-Original-Size": result.stats.totalOriginalSize,
      "X-Total-Compressed-Size": result.stats.totalCompressedSize,
      "X-Total-Bytes-Saved": result.stats.totalBytesSaved,
      "X-Total-Reduction-Percent": result.stats.totalReductionPercent,
    });

    res.send(result.zipBuffer);
  } catch (error) {
    console.error("[compress/images/bulk] Error:", error.message);
    const status = (error.status || (error.code === 'INVALID_INPUT' || error.code === 'UNSUPPORTED_FORMAT' ? 400 :
                   error.code === 'FILE_TOO_LARGE' ? 413 :
                   error.code === 'MISSING_DEPENDENCY' ? 503 :
                   error.code === 'ZIP_CREATION_FAILED' ? 500 : 500));
    res.status(status).json({ 
      error: error.message || "Bulk compression failed",
      code: error.code,
      ...(error.details && { detail: error.details })
    });
  }
}));

/* --------------------------------
   Rate Limiter for Receive Endpoint (Brute-Force Protection)
------------------------------ */

/* --------------------------------
   Receive Data
------------------------------ */

app.get("/receive/:code", async (req, res) => {
  try {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const code = req.params.code;
    
    // Validate code format (4 alphanumeric characters)
    if (!isExistingShareCode(code)) {
      return res.status(400).json({ error: "Invalid code format", code: "INVALID_CODE_FORMAT" });
    }
    
    // A direct-transfer code is discoverable only after the sender's WebSocket
    // has registered with this same backend process. The HTTP session-create
    // response alone is not enough: exposing it earlier creates a receiver race
    // where no signalling peer exists yet.
    const p2pSession = p2pSessions.get(code);
    if (p2pSession?.sender) {
      return res.status(200).json({ type: "p2p", mode: "p2p", code, signalingPath: "/ws/p2p", receiverCount: p2pSession.receivers.size, maxReceivers: P2P_MAX_RECEIVERS });
    }

    const file = await store.findOne({ file_id: code });

    if (!file) {
      return res.status(404).json({ message: "Invalid code" });
    }
    
    // Check if file has expired
    if (file.expiry_time && new Date(file.expiry_time) < new Date()) {
      return res.status(410).json({ error: "File has expired", code: "EXPIRED" });
    }
    
    if (file.file_name === "text") {
      if (isE2EERecord(file) && file.encryption_version === 2 && file.enc_file_url) {
        const storageKey = (await decrypt(Buffer.from(file.enc_file_url, "base64"), textAad(file.file_id, "url"))).toString("utf8");
        const raw = await fs.promises.readFile(getStoragePath(storageKey));
        const encrypted = JSON.parse(raw.toString("utf8"));
        return res.json({
          type: "encrypted-text",
          e2ee: true,
          encrypted: {
            version: encrypted.version,
            nonce: encrypted.nonce,
            ciphertext: encrypted.ciphertext,
            authTag: encrypted.authTag,
            originalLength: encrypted.originalLength,
          },
        });
      }

      let text = file.file_url;
      if (file.is_encrypted && file.file_url) {
        try {
          const isLocalKey = /^[a-f0-9]{64}$/.test(file.file_url);
          if (isLocalKey) {
            const { stream } = await readStream(file.file_url);
            const chunks = [];
            for await (const chunk of stream) {
              chunks.push(chunk);
            }
            text = await decryptTextRecord(file, Buffer.concat(chunks));
          } else {
            text = await decryptTextRecord(file, Buffer.from(file.file_url, "base64"));
          }
        } catch (error) {
          console.error("[Receive] Text decryption failed:", error.message);
          return res.status(500).json({ error: "Failed to decrypt text", code: "DECRYPTION_FAILED" });
        }
      }
      return res.json({
        type: "text",
        text,
      });
    }

    const decryptedFiles = [];
    for (let index = 0; index < file.files.length; index++) {
      const f = file.files[index];
      let fileName = f.enc_file_name || f.file_name;
      let mimeType = f.mime_type || "application/octet-stream";
      let fileUrl = f.file_url;

      if (file.is_encrypted && f.enc_file_name && f.enc_file_url) {
        try {
          const metadata = await decryptFileMetadata(file, f);
          fileName = metadata.fileName;
          fileUrl = isE2EERecord(file) ? metadata.storageKey : `/download/${code}/${index}`;
        } catch (error) {
          console.error("[Receive] File metadata decryption failed:", error.message);
          return res.status(500).json({ error: "Failed to decrypt file metadata", code: "DECRYPTION_FAILED" });
        }
      } else if (fileUrl && /^[a-f0-9]{64}$/.test(fileUrl)) {
        fileUrl = `/download/${code}/${index}`;
      }

      decryptedFiles.push({
        file_name: fileName,
        file_url: fileUrl,
        file_size: f.file_size,
        mime_type: mimeType,
      });
    }

    return res.json({
      type: "files",
      e2ee: isE2EERecord(file),
      files: decryptedFiles,
    });
  } catch (error) {
    console.error(error);
    if (error instanceof EncryptionError) {
      return res.status(500).json({ error: "Decryption failed", code: error.code });
    }
    res.status(500).send("Error retrieving data");
  }
});

/* --------------------------------
   Download File (Decrypt and Stream)
------------------------------ */


/* --------------------------------
   Contact and Feedback submissions
   These endpoints validate user input, optionally verify Turnstile, then
   forward only the normalized fields to the private Google Apps Script
   integration. Secrets and form contents are never written to logs.
------------------------------ */
const submissionReplayCache = new Map();
const SUBMISSION_REPLAY_WINDOW_MS = 10 * 60 * 1000;
const SUBMISSION_MAX_BODY_BYTES = 32 * 1024;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FEEDBACK_CATEGORIES = new Set(["suggestion", "feature", "bug", "ui", "general"]);
const CONTACT_CATEGORIES = new Set(["general", "support", "bug", "privacy", "security", "other"]);
const checkFeedbackRateLimit = createRateLimiter(60 * 1000, Number(process.env.FEEDBACK_RATE_LIMIT_MAX || 5), 15 * 60 * 1000);
const checkContactRateLimit = createRateLimiter(60 * 1000, Number(process.env.CONTACT_RATE_LIMIT_MAX || 5), 15 * 60 * 1000);
const checkFeedbackAttemptRateLimit = createRateLimiter(60 * 1000, 30, 5 * 60 * 1000);
const checkContactAttemptRateLimit = createRateLimiter(60 * 1000, 30, 5 * 60 * 1000);
const TURNSTILE_TEST_SECRET_KEY = "1x0000000000000000000000000000000AA";

function requestIp(req) {
  return req.ip || req.socket?.remoteAddress || "unknown";
}

function cleanSubmissionText(value, { required = false, max = 200 } = {}) {
  if (typeof value !== "string") return required ? null : "";
  const normalized = value.trim();
  if (required && !normalized) return null;
  if (normalized.length > max) return null;
  return normalized;
}

function cleanSubmissionEmail(value, { required = false } = {}) {
  const normalized = cleanSubmissionText(value, { required, max: 254 });
  if (normalized === null) return null;
  if (!normalized) return "";
  return EMAIL_PATTERN.test(normalized) ? normalized : null;
}

function validateFeedbackSubmission(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { error: "Invalid request body" };
  const rating = Number(body.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return { error: "Please choose a rating from 1 to 5" };
  const category = cleanSubmissionText(body.category, { required: true, max: 32 });
  if (!category || !FEEDBACK_CATEGORIES.has(category)) return { error: "Please choose a valid feedback category" };
  const message = cleanSubmissionText(body.message, { required: true, max: 5000 });
  if (!message) return { error: "Feedback message is required" };
  const email = cleanSubmissionEmail(body.email);
  if (email === null) return { error: "Please enter a valid email address" };
  const name = cleanSubmissionText(body.name, { required: true, max: 120 });
  if (!name) return { error: "Name is required" };
  const tool = cleanSubmissionText(body.tool, { max: 120 });
  if (name === null || tool === null) return { error: "One or more fields are too long" };
  return { data: { rating, category, tool, name, email, message } };
}

function validateContactSubmission(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { error: "Invalid request body" };
  const name = cleanSubmissionText(body.name, { required: true, max: 120 });
  const email = cleanSubmissionEmail(body.email, { required: true });
  const subject = cleanSubmissionText(body.subject, { required: true, max: 200 });
  const category = cleanSubmissionText(body.category, { required: true, max: 32 });
  const message = cleanSubmissionText(body.message, { required: true, max: 5000 });
  if (!name || !subject || !message || !category || email === null || !email) return { error: "Please complete all required fields" };
  if (!CONTACT_CATEGORIES.has(category)) return { error: "Please choose a valid contact category" };
  return { data: { name, email, category, subject, message } };
}

function isLocalDevelopmentRequest(req) {
  if (process.env.NODE_ENV === "production") return false;
  const origin = req?.headers?.origin || req?.headers?.referer;
  // A production deployment may omit NODE_ENV but still require Turnstile.
  // Only treat origin-less requests as local when verification is not forced.
  if (!origin) return process.env.REQUIRE_TURNSTILE !== "true";
  try {
    const hostname = new URL(origin).hostname;
    return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
  } catch {
    return false;
  }
}

async function verifyTurnstileSubmission(token, remoteIp, req) {
  const localDevelopment = isLocalDevelopmentRequest(req);
  const production = !localDevelopment && (process.env.NODE_ENV === "production" || process.env.REQUIRE_TURNSTILE === "true");
  const required = process.env.REQUIRE_TURNSTILE === "true" || production;
  const secret = localDevelopment
    ? (process.env.TURNSTILE_TEST_SECRET_KEY || TURNSTILE_TEST_SECRET_KEY)
    : process.env.TURNSTILE_SECRET_KEY;
  if (production && (!secret || secret === TURNSTILE_TEST_SECRET_KEY)) {
    return { ok: false, status: 503, error: "Human verification is not configured" };
  }
  if (!secret) {
    return required
      ? { ok: false, status: 503, error: "Human verification is not configured" }
      : { ok: true };
  }
  if (typeof token !== "string" || !token.trim()) return { ok: false, status: 400, error: "Please complete the human verification" };
  try {
    const body = new URLSearchParams({ secret, response: token.trim() });
    if (remoteIp && remoteIp !== "unknown") body.set("remoteip", remoteIp);
    const result = await axios.post("https://challenges.cloudflare.com/turnstile/v0/siteverify", body, {
      timeout: 5000,
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      validateStatus: () => true,
    });
    if (result.status >= 200 && result.status < 300 && result.data?.success === true) return { ok: true };
    return { ok: false, status: 400, error: "Human verification failed" };
  } catch {
    return { ok: false, status: 502, error: "Human verification is temporarily unavailable" };
  }
}

async function forwardSubmissionToAppsScript(type, data) {
  const scriptUrl = process.env.GOOGLE_APPS_SCRIPT_URL;
  const secret = process.env.GOOGLE_APPS_SCRIPT_SECRET;
  if (!scriptUrl || !secret) {
    const error = new Error("Google Apps Script integration is not configured");
    error.code = "APPS_SCRIPT_NOT_CONFIGURED";
    throw error;
  }
  const result = await axios.post(scriptUrl, { secret, type, ...data }, {
    timeout: 10000,
    maxRedirects: 5,
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    validateStatus: () => true,
  });
  let responseData = result.data;
  if (typeof responseData === "string") {
    try { responseData = JSON.parse(responseData); } catch { responseData = null; }
  }
  if (result.status < 200 || result.status >= 300 || responseData?.success !== true) {
    const error = new Error("Google Apps Script rejected the submission");
    error.code = "APPS_SCRIPT_REJECTED";
    error.status = result.status;
    throw error;
  }
}

async function handlePublicSubmission(req, res, type, validator, limiter, attemptLimiter) {
  const ip = requestIp(req);
  const attemptLimit = attemptLimiter(ip);
  if (!attemptLimit.allowed) {
    res.set("Retry-After", String(attemptLimit.retryAfter));
    return res.status(429).json({ error: "Too many verification attempts. Please try again later.", code: "VERIFICATION_RATE_LIMITED", retryAfter: attemptLimit.retryAfter });
  }
  if (Buffer.byteLength(JSON.stringify(req.body || {}), "utf8") > SUBMISSION_MAX_BODY_BYTES) {
    return res.status(413).json({ error: "Submission is too large", code: "SUBMISSION_TOO_LARGE" });
  }
  const validation = validator(req.body);
  if (validation.error) return res.status(400).json({ error: validation.error, code: "INVALID_SUBMISSION" });
  const turnstile = await verifyTurnstileSubmission(req.body?.turnstileToken, ip, req);
  if (!turnstile.ok) return res.status(turnstile.status).json({ error: turnstile.error, code: "TURNSTILE_FAILED" });
  const limit = limiter(ip);
  if (!limit.allowed) {
    res.set("Retry-After", String(limit.retryAfter));
    return res.status(429).json({ error: "Too many submissions. Please try again later.", code: "SUBMISSION_RATE_LIMITED", retryAfter: limit.retryAfter });
  }

  const idempotencyHeader = typeof req.get("Idempotency-Key") === "string" ? req.get("Idempotency-Key").trim().slice(0, 200) : "";
  const contentFingerprint = crypto.createHash("sha256").update(`${type}:${ip}:${JSON.stringify(validation.data)}`).digest("hex");
  const idempotencyFingerprint = idempotencyHeader
    ? crypto.createHash("sha256").update(`${type}:${ip}:idempotency:${idempotencyHeader}`).digest("hex")
    : null;
  const fingerprints = idempotencyFingerprint ? [contentFingerprint, idempotencyFingerprint] : [contentFingerprint];
  const now = Date.now();
  for (const [key, expiresAt] of submissionReplayCache.entries()) if (expiresAt <= now) submissionReplayCache.delete(key);
  if (fingerprints.some(fingerprint => submissionReplayCache.has(fingerprint))) return res.status(409).json({ error: "This submission was already received", code: "DUPLICATE_SUBMISSION" });
  fingerprints.forEach(fingerprint => submissionReplayCache.set(fingerprint, now + SUBMISSION_REPLAY_WINDOW_MS));

  try {
    await forwardSubmissionToAppsScript(type, validation.data);
    return res.json({ success: true });
  } catch (error) {
    fingerprints.forEach(fingerprint => submissionReplayCache.delete(fingerprint));
    if (error?.code === "APPS_SCRIPT_NOT_CONFIGURED") {
      return res.status(503).json({ error: "Submission service is not configured", code: "SUBMISSION_SERVICE_UNAVAILABLE" });
    }
    return res.status(502).json({ error: "Submission service is temporarily unavailable", code: "SUBMISSION_UPSTREAM_FAILED" });
  }
}

app.post("/feedback", (req, res) => handlePublicSubmission(req, res, "feedback", validateFeedbackSubmission, checkFeedbackRateLimit, checkFeedbackAttemptRateLimit));
app.post("/contact", (req, res) => handlePublicSubmission(req, res, "contact", validateContactSubmission, checkContactRateLimit, checkContactAttemptRateLimit));

async function createDecryptedDownloadStream(storageKey, associatedData) {
  const storagePath = getStoragePath(storageKey);
  const handle = await fs.promises.open(storagePath, "r");

  try {
    const stat = await handle.stat();
    const prefix = Buffer.alloc(15);
    await handle.read(prefix, 0, prefix.length, 0);

    if (prefix[0] !== 1) {
      throw new EncryptionError("Unsupported encryption version", "VERSION_UNSUPPORTED");
    }

    const nonceLength = prefix.readUInt32BE(1);
    const ciphertextLength = prefix.readUInt32BE(5);
    const wrappedKeyLength = prefix.readUInt32BE(9);
    const keyIdLength = prefix.readUInt16BE(13);
    const ciphertextStart = 15 + keyIdLength + nonceLength;
    const tailLength = wrappedKeyLength + TAG_SIZE;

    if (nonceLength !== 12 || wrappedKeyLength < 32 + TAG_SIZE || ciphertextStart + ciphertextLength + tailLength !== stat.size) {
      throw new EncryptionError("Invalid encrypted file format", "FORMAT_INVALID");
    }

    const keyIdBuffer = Buffer.alloc(keyIdLength);
    await handle.read(keyIdBuffer, 0, keyIdLength, 15);
    const nonce = Buffer.alloc(nonceLength);
    await handle.read(nonce, 0, nonceLength, 15 + keyIdLength);
    const tail = Buffer.alloc(tailLength);
    await handle.read(tail, 0, tailLength, stat.size - tailLength);

    const dataKey = await unwrapDataKey(tail.subarray(TAG_SIZE), getMasterKey(), keyIdBuffer.toString("utf8"));
    const decipher = crypto.createDecipheriv("aes-256-gcm", dataKey, nonce);
    decipher.setAuthTag(tail.subarray(0, TAG_SIZE));
    if (associatedData) decipher.setAAD(Buffer.from(associatedData));

    const decryptor = new Transform({
      transform(chunk, _encoding, callback) {
        try {
          const plain = decipher.update(chunk);
          callback(null, plain.length > 0 ? plain : null);
        } catch (error) {
          callback(error);
        }
      },
      flush(callback) {
        try {
          const plain = decipher.final();
          callback(null, plain.length > 0 ? plain : null);
        } catch {
          callback(new EncryptionError("Decryption failed - authentication tag verification failed", "DECRYPT_AUTH_FAILED"));
        }
      },
    });

    const source = ciphertextLength > 0
      ? fs.createReadStream(storagePath, { start: ciphertextStart, end: ciphertextStart + ciphertextLength - 1 })
      : Readable.from([]);

    return { stream: source.pipe(decryptor), size: ciphertextLength };
  } finally {
    await handle.close();
  }
}

app.get("/download-zip/:code", async (req, res) => {
  let downloadSlotAcquired = false;
  const controller = new AbortController();
  const { signal } = controller;
  const onClose = () => { if (!res.writableFinished) controller.abort(); };
  res.on("close", onClose);
  let archive;
  try {
    if (!acquireDownloadSlot()) {
      res.set("Retry-After", "15");
      return res.status(429).json({ error: "Too many concurrent downloads", code: "DOWNLOAD_CONCURRENCY_LIMIT", retryAfter: 15 });
    }
    downloadSlotAcquired = true;
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';

    const code = req.params.code;
    if (!isExistingShareCode(code)) {
      return res.status(400).json({ error: "Invalid code format", code: "INVALID_CODE_FORMAT" });
    }

    const file = await store.findOne({ file_id: code });
    if (!file) {
      return res.status(404).json({ message: "Invalid code" });
    }
    if (file.expiry_time && new Date(file.expiry_time) < new Date()) {
      return res.status(410).json({ error: "File has expired", code: "EXPIRED" });
    }
    if (file.file_name === "text") {
      return res.status(400).json({ error: "Text shares cannot be downloaded as zip", code: "NOT_ZIPPABLE" });
    }
    if (isE2EERecord(file)) {
      return res.status(400).json({ error: "E2EE shares must be decrypted client-side", code: "E2EE_DOWNLOAD_REQUIRED" });
    }

    const requestedFolder = typeof req.query.folder === "string" ? sanitizeFilename(req.query.folder).replace(/\/+$/, "") : "";
    const folderPrefix = requestedFolder ? `${requestedFolder}/` : "";
    const entries = requestedFolder
      ? file.files.filter((entry) => String(entry.file_name || "").replace(/\\/g, "/").startsWith(folderPrefix))
      : file.files;
    if (requestedFolder && entries.length === 0) {
      return res.status(404).json({ error: "Folder not found", code: "FOLDER_NOT_FOUND" });
    }

    archive = archiver("zip", { zlib: { level: 1 } });
    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", `attachment; filename="zipdrop-${code}.zip"`);
    archive.on("error", (error) => controller.abort(error));
    archive.pipe(res);

    for (let index = 0; index < entries.length; index++) {
      signal.throwIfAborted();
      const fileEntry = entries[index];
      let storageKey;
      let fileName = fileEntry.file_name || `file-${index + 1}`;
      if (file.is_encrypted && fileEntry.enc_file_url && fileEntry.enc_file_name) {
        const metadata = await decryptFileMetadata(file, fileEntry);
        storageKey = metadata.storageKey;
        fileName = metadata.fileName;
      } else {
        storageKey = fileEntry.file_url;
      }
      fileName = sanitizeFilename(fileName);
      if (!storageKey || !(await fileExists(storageKey))) throw new Error("A shared file is no longer available");
      let verified, reservationId, stream;
      try {
        if (file.is_encrypted) {
          reservationId = await reserveStorageQuota(fileEntry.file_size, { purpose: 'verified-download' });
          verified = await prepareVerifiedDownload(storageKey, file, { signal });
          stream = fs.createReadStream(verified.tempPath);
        } else {
          ({ stream } = await readStream(storageKey));
        }
        addAbortSignal(signal, stream);
        const ready = Promise.all([once(archive, "entry", { signal }), finished(stream, { cleanup: true })]);
        archive.append(stream, { name: fileName });
        await ready;
      } finally {
        stream?.destroy();
        if (verified) await fs.promises.rm(verified.tempPath, { force: true }).catch(() => {});
        if (reservationId) releaseStorageReservation(reservationId);
      }
    }

    await Promise.all([archive.finalize(), finished(res, { signal, cleanup: true })]);
    FileModel.updateOne({ file_id: code }, { $inc: { download_count: 1 } }).catch(() => {});
  } catch (error) {
    if (archive) { archive.unpipe(res); archive.abort(); }
    if (res.destroyed) return;
    console.error("[Download ZIP] Error:", error);
    if (res.headersSent) { res.destroy(); return; }
    res.removeHeader("Content-Disposition");
    res.removeHeader("Content-Type");
    if (error instanceof QuotaExceededError) { res.set("Retry-After", "30"); return res.status(507).json({ error: "Storage quota exceeded", code: error.code }); }
    if (error instanceof DiskSpaceError) { res.set("Retry-After", "30"); return res.status(507).json({ error: "Insufficient disk space", code: error.code }); }
    res.status(500).json({ error: "ZIP download failed" });
  } finally {
    res.off("close", onClose);
    if (downloadSlotAcquired) releaseDownloadSlot();
  }
});

app.get("/download/:code/:index", async (req, res) => {
  let downloadSlotAcquired = false;
  let verifiedReservationId = null;
  let verifiedTempPath = null;
  let resourcesReleased = false;
  const releaseResources = () => {
    if (resourcesReleased) return;
    resourcesReleased = true;
    if (verifiedReservationId) { releaseStorageReservation(verifiedReservationId); verifiedReservationId = null; }
    if (downloadSlotAcquired) { downloadSlotAcquired = false; releaseDownloadSlot(); }
  };
  try {
    if (!acquireDownloadSlot()) {
      res.set("Retry-After", "15");
      return res.status(429).json({ error: "Too many concurrent downloads", code: "DOWNLOAD_CONCURRENCY_LIMIT", retryAfter: 15 });
    }
    downloadSlotAcquired = true;
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    
    const code = req.params.code;
    
    // Validate code format (4 alphanumeric characters)
    if (!isExistingShareCode(code)) {
      return res.status(400).json({ error: "Invalid code format", code: "INVALID_CODE_FORMAT" });
    }
    
    const file = await store.findOne({ file_id: code });

    if (!file) {
      return res.status(404).json({ message: "Invalid code" });
    }
    
    // Check if file has expired
    if (file.expiry_time && new Date(file.expiry_time) < new Date()) {
      return res.status(410).json({ error: "File has expired", code: "EXPIRED" });
    }
    
    const index = parseInt(req.params.index, 10);
    if (isNaN(index) || index < 0 || index >= file.files.length) {
      return res.status(400).json({ error: "Invalid file index" });
    }

    const fileEntry = file.files[index];
    let storageKey;
    let fileName;
    let mimeType;

    if (isE2EERecord(file) && file.file_name !== "text") {
      return res.status(400).json({ error: "Use /download-e2ee for client-encrypted files", code: "E2EE_DOWNLOAD_REQUIRED" });
    }

    if (file.is_encrypted && fileEntry.enc_file_url && fileEntry.enc_file_name) {
      const metadata = await decryptFileMetadata(file, fileEntry);
      fileName = metadata.fileName;
      storageKey = metadata.storageKey;
      mimeType = fileEntry.mime_type || "application/octet-stream";
    } else {
      fileName = fileEntry.file_name;
      const fileUrl = fileEntry.file_url;
      storageKey = fileUrl.split("/").pop();
      mimeType = fileEntry.mime_type || "application/octet-stream";
    }

    if (!(await fileExists(storageKey))) {
      return res.status(404).json({ error: "File not found in storage" });
    }
    
    let responseStream;
    let contentLength;

    if (file.is_encrypted) {
      try {
        const verified = await prepareVerifiedDownload(storageKey, file);
        verifiedTempPath = verified.tempPath;
        verifiedReservationId = await reserveStorageQuota(verified.size, { purpose: 'verified-download' });
        responseStream = fs.createReadStream(verifiedTempPath);
        contentLength = verified.size;
      } catch (error) {
        console.error("[Download] Decryption failed:", error.message);
        return res.status(500).json({ error: "Failed to decrypt file", code: "DECRYPTION_FAILED" });
      }
    } else {
      const { stream, size } = await readStream(storageKey);
      responseStream = stream;
      contentLength = size;
    }

    res.set({
      "Content-Type": mimeType,
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Content-Length": contentLength,
    });

    res.on("finish", () => { removeVerifiedDownload(verifiedTempPath); releaseResources(); });
    res.on("close", () => { removeVerifiedDownload(verifiedTempPath); releaseResources(); });
    responseStream.on('error', (err) => {
      console.error("[Download] Stream error:", err);
      removeVerifiedDownload(verifiedTempPath);
      releaseResources();
      if (!res.headersSent) {
        res.status(500).json({ error: "Download failed" });
      } else {
        res.destroy(err);
      }
    });
    responseStream.pipe(res);
  } catch (error) {
    removeVerifiedDownload(verifiedTempPath);
    releaseResources();
    console.error("[Download] Error:", error);
    if (error instanceof QuotaExceededError) { res.set("Retry-After", "30"); return res.status(507).json({ error: "Storage quota exceeded", code: error.code }); }
    if (error instanceof DiskSpaceError) { res.set("Retry-After", "30"); return res.status(507).json({ error: "Insufficient disk space", code: error.code }); }
    if (error instanceof EncryptionError) {
      return res.status(500).json({ error: "Decryption failed", code: error.code });
    }
    if (error instanceof StorageError) {
      return res.status(404).json({ error: "File not found", code: error.code });
    }
    res.status(500).json({ error: "Download failed" });
  }
});

/* --------------------------------
   Global Error Handler
   Ensures CORS headers are present on all error responses for allowed origins.
   Must be registered after all routes.
------------------------------- */
app.use((err, req, res, next) => {
  operationalLog('request_failed', 'backend');
  if (res.headersSent || res.destroyed) return next(err);

  // Ensure CORS headers are set for allowed origins even on errors
  const origin = req.headers.origin;
  if (origin) {
    const normalized = normalizeOrigin(origin);
    if (allowedOriginSet.has(normalized)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Access-Control-Allow-Credentials", "true");
      res.setHeader("Access-Control-Expose-Headers", corsOptions.exposedHeaders.join(", "));
    }
  }

  const status = err.status || err.statusCode || 500;
  const message = err.message || "Internal Server Error";
  if (err.retryAfter) res.set('Retry-After', String(err.retryAfter));
  res.status(status).json({ error: message, code: err.code, ...(err.retryAfter && { retryAfter: err.retryAfter }) });
});

/* --------------------------------
   404 Handler
   Ensures CORS headers on not-found responses.
------------------------------- */
app.use((req, res) => {
  const origin = req.headers.origin;
  if (origin) {
    const normalized = normalizeOrigin(origin);
    if (allowedOriginSet.has(normalized)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Access-Control-Allow-Credentials", "true");
      res.setHeader("Access-Control-Expose-Headers", corsOptions.exposedHeaders.join(", "));
    }
  }

  res.status(404).json({ error: "Not found", code: "NOT_FOUND" });
});
