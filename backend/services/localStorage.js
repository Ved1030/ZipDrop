const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { promisify } = require('util');

const mkdirAsync = promisify(fs.mkdir);
const statAsync = promisify(fs.stat);
const unlinkAsync = promisify(fs.unlink);
const rmdirAsync = promisify(fs.rmdir);
const readdirAsync = promisify(fs.readdir);
const writeFileAsync = promisify(fs.writeFile);
const readFileAsync = promisify(fs.readFile);
const renameAsync = promisify(fs.rename);
const accessAsync = promisify(fs.access);
const openAsync = promisify(fs.open);
const closeAsync = promisify(fs.close);
const writeAsync = promisify(fs.write);
const realpathAsync = promisify(fs.realpath);

const STORAGE_ROOT = process.env.STORAGE_ROOT || '/var/lib/zipdrop/storage';
const MAX_FILE_SIZE = parseInt(process.env.MAX_FILE_SIZE || '1000000000', 10); // 1 GB
const STORAGE_QUOTA = parseInt(process.env.STORAGE_QUOTA || '100000000000', 10); // 100 GB
const UPLOAD_TIMEOUT = parseInt(process.env.UPLOAD_TIMEOUT || '3600000', 10); // 1 hour
const DOWNLOAD_TIMEOUT = parseInt(process.env.DOWNLOAD_TIMEOUT || '3600000', 10); // 1 hour
const MAX_CONCURRENT_UPLOADS = parseInt(process.env.MAX_CONCURRENT_UPLOADS || '3', 10);
const MAX_CONCURRENT_DOWNLOADS = parseInt(process.env.MAX_CONCURRENT_DOWNLOADS || '5', 10);
const MAX_CONCURRENT_PROCESSING_JOBS = parseInt(process.env.MAX_CONCURRENT_PROCESSING_JOBS || '2', 10);
const CLEANUP_INTERVAL = parseInt(process.env.CLEANUP_INTERVAL || process.env.CLEANUP_INTERVAL_MS || '30000', 10);
const PARTIAL_UPLOAD_MAX_AGE = parseInt(process.env.PARTIAL_UPLOAD_MAX_AGE || '3600000', 10); // 1 hour
const TEMP_FILE_MAX_AGE = parseInt(process.env.TEMP_FILE_MAX_AGE || '3600000', 10); // 1 hour
const MIN_FREE_DISK_BYTES = parseInt(process.env.MIN_FREE_DISK_BYTES || '20000000000', 10); // 20 GB

const UPLOAD_DIR = path.join(STORAGE_ROOT, 'uploads');
const PARTIAL_DIR = path.join(STORAGE_ROOT, 'partial');
const METADATA_DIR = path.join(STORAGE_ROOT, 'metadata');
const TEMP_DIR = path.join(STORAGE_ROOT, 'temp');
const RESERVATION_FILE = path.join(METADATA_DIR, 'reservations.json');
const RESERVATION_TMP_FILE = path.join(METADATA_DIR, 'reservations.json.tmp');

// Durable reservation tracking; all check+reserve operations are serialized.
const reservations = new Map(); // id -> { bytes, createdAt, storageKey, purpose }
const RESERVATION_TTL = UPLOAD_TIMEOUT + 5 * 60 * 1000;
let quotaLock = Promise.resolve();
let persistChain = Promise.resolve();
let reservationsLoaded = false;

class StorageError extends Error {
  constructor(message, code = 'STORAGE_ERROR') {
    super(message);
    this.name = 'StorageError';
    this.code = code;
  }
}

class QuotaExceededError extends StorageError {
  constructor(message) {
    super(message, 'QUOTA_EXCEEDED');
  }
}

class FileTooLargeError extends StorageError {
  constructor(message) {
    super(message, 'FILE_TOO_LARGE');
  }
}

class PathTraversalError extends StorageError {
  constructor(message) {
    super(message, 'PATH_TRAVERSAL');
  }
}

class ReservationError extends StorageError {
  constructor(message) {
    super(message, 'RESERVATION_ERROR');
  }
}

class DiskSpaceError extends StorageError {
  constructor(message) {
    super(message, 'DISK_SPACE_ERROR');
  }
}

/**
 * Validate a local storage key - must be exactly 64 lowercase hex characters
 */
function validateStorageKey(key) {
  if (!key || typeof key !== 'string') {
    throw new StorageError('Invalid storage key', 'INVALID_KEY');
  }
  if (!/^[a-f0-9]{64}$/.test(key)) {
    throw new StorageError('Storage key must be 64 lowercase hex characters', 'INVALID_KEY');
  }
  return true;
}

/**
 * Validate a legacy Supabase reference key (base64 URL or similar)
 * Used only for reading legacy files during migration
 */
function validateLegacyKey(key) {
  if (!key || typeof key !== 'string') {
    throw new StorageError('Invalid legacy key', 'INVALID_KEY');
  }
  // Legacy keys are base64 URLs or similar - allow alphanumeric, dash, underscore, equals
  if (key.length > 512) {
    throw new StorageError('Legacy key too long', 'INVALID_KEY');
  }
  if (!/^[A-Za-z0-9+/=_-]+$/.test(key)) {
    throw new StorageError('Legacy key contains invalid characters', 'INVALID_KEY');
  }
  if (key.includes('..') || key.includes('/') || key.includes('\\')) {
    throw new PathTraversalError('Path traversal attempt detected in legacy key');
  }
  return true;
}

/**
 * Resolve a path safely, ensuring it's within the allowed directory
 */
async function resolveSafePath(baseDir, key, validateFn) {
  validateFn(key);
  const requestedPath = path.join(baseDir, key);
  
  // Resolve any symlinks to get the real path
  const realBaseDir = await realpathAsync(baseDir);
  const realRequestedPath = await realpathAsync(requestedPath).catch(() => requestedPath);
  
  // Ensure the resolved path is within the base directory
  if (!realRequestedPath.startsWith(realBaseDir + path.sep) && realRequestedPath !== realBaseDir) {
    throw new PathTraversalError('Path traversal attempt detected');
  }
  
  return realRequestedPath;
}

function getStoragePath(key) {
  return path.join(UPLOAD_DIR, key);
}

function getPartialPath(key) {
  return path.join(PARTIAL_DIR, key);
}

function getMetadataPath(key) {
  return path.join(METADATA_DIR, `${key}.meta`);
}

async function ensureDirectories() {
  await mkdirAsync(UPLOAD_DIR, { recursive: true, mode: 0o700 });
  await mkdirAsync(PARTIAL_DIR, { recursive: true, mode: 0o700 });
  await mkdirAsync(METADATA_DIR, { recursive: true, mode: 0o700 });
  await mkdirAsync(TEMP_DIR, { recursive: true, mode: 0o700 });
}

/**
 * Get available disk space in bytes
 */
async function getFreeDiskSpace() {
  try {
    if (fs.promises.statfs) {
      const stats = await fs.promises.statfs(STORAGE_ROOT);
      const available = stats.bavail * stats.bsize;
      if (Number.isFinite(available) && available >= 0) return available;
    }
  } catch (e) {
    // Fall back to df on platforms without statfs support
  }

  try {
    const { execFile } = require('child_process');
    const { promisify } = require('util');
    const execFileAsync = promisify(execFile);
    const { stdout } = await execFileAsync('df', ['--output=avail', '-B1', STORAGE_ROOT], { timeout: 5000, maxBuffer: 8192, windowsHide: true });
    const lines = stdout.trim().split('\n');
    const available = lines.length >= 2 ? Number(lines[1].trim()) : NaN;
    if (Number.isFinite(available) && available >= 0) return available;
  } catch (e) {
    // The operation below fails closed if both probes fail.
  }
  require('./backendSecurity').operationalLog('disk_probe_failed', 'storage');
  throw new DiskSpaceError('Free disk space could not be determined');
}

/**
 * Check if there's enough disk space for the required bytes
 */
async function checkDiskSpace(requiredBytes) {
  const freeSpace = await getFreeDiskSpace();
  if (freeSpace < requiredBytes + MIN_FREE_DISK_BYTES) {
    throw new DiskSpaceError(
      `Insufficient disk space. Available: ${freeSpace}, Required: ${requiredBytes}, Minimum reserve: ${MIN_FREE_DISK_BYTES}`
    );
  }
}

function withQuotaLock(fn) {
  const next = quotaLock.then(fn, fn);
  quotaLock = next.catch(() => {});
  return next;
}

function reservedBytes() {
  return Array.from(reservations.values()).reduce((sum, r) => sum + Number(r.bytes || 0), 0);
}

async function evaluateQuota(bytes) {
  if (!Number.isSafeInteger(bytes) || bytes < 0) throw new StorageError('Invalid storage reservation size', 'INVALID_STORAGE_SIZE');
  await checkDiskSpace(bytes);
  const currentUsage = await getCurrentStorageUsage();
  const reservedTotal = reservedBytes();
  let accountedPartialBytes = 0;
  for (const r of reservations.values()) {
    if (!r || !r.storageKey) continue;
    try {
      const st = await statAsync(getPartialPath(r.storageKey));
      if (st.isFile()) accountedPartialBytes += Math.min(Number(r.bytes || 0), st.size);
    } catch (_) {}
  }
  const effectiveUsage = Math.max(0, currentUsage - accountedPartialBytes);
  if (effectiveUsage + reservedTotal + bytes > STORAGE_QUOTA) {
    throw new QuotaExceededError(
      `Storage quota exceeded. Used: ${currentUsage}, Reserved: ${reservedTotal}, AccountedPartial: ${accountedPartialBytes}, Quota: ${STORAGE_QUOTA}, Required: ${bytes}`
    );
  }
  return { currentUsage, reservedTotal, accountedPartialBytes, effectiveUsage };
}

async function checkQuota(bytes) {
  return withQuotaLock(() => evaluateQuota(bytes));
}

async function loadReservations() {
  if (reservationsLoaded) return;
  reservationsLoaded = true;
  try {
    const raw = await readFileAsync(RESERVATION_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      for (const entry of parsed) {
        if (entry && typeof entry.id === 'string' && Number.isFinite(entry.bytes)) {
          reservations.set(entry.id, {
            bytes: entry.bytes,
            createdAt: entry.createdAt || Date.now(),
            storageKey: entry.storageKey || null,
            purpose: entry.purpose || 'unknown',
          });
        }
      }
    }
  } catch (e) {
    // No journal yet, or it is incomplete; start with an empty set.
  }
}

function persistReservations() {
  const operation = persistChain.catch(() => {}).then(async () => {
    await mkdirAsync(METADATA_DIR, { recursive: true, mode: 0o700 });
    const entries = Array.from(reservations.entries()).map(([id, r]) => ({ id, ...r }));
    await writeFileAsync(RESERVATION_TMP_FILE, JSON.stringify(entries), { mode: 0o600 });
    await renameAsync(RESERVATION_TMP_FILE, RESERVATION_FILE);
  });
  persistChain = operation;
  return operation;
}

// Await journal updates for standard streaming uploads.
async function settleUploadReservation(id) {
  if (!id) return;
  return withQuotaLock(async () => {
    const previous = reservations.get(id);
    if (!previous) return;
    reservations.delete(id);
    try { await persistReservations(); }
    catch (e) { reservations.set(id, previous); throw e; }
  });
}

/**
 * Reserve storage quota for an upload.
 * The journal is persisted before returning so restart recovery can reclaim it.
 */
async function reserveQuota(bytes, meta = {}) {
  return withQuotaLock(async () => {
    await loadReservations();
    await evaluateQuota(bytes);
    const reservationId = crypto.randomBytes(16).toString('hex');
    reservations.set(reservationId, {
      bytes,
      createdAt: Date.now(),
      storageKey: meta.storageKey || null,
      purpose: meta.purpose || 'unknown',
    });
    try { await persistReservations(); }
    catch (e) { reservations.delete(reservationId); throw e; }
    return reservationId;
  });
}

function removeReservation(reservationId) {
  if (!reservationId || !reservations.delete(reservationId)) return false;
  persistReservations().catch(e => console.error("[Storage] Journal update failed", e));
  return true;
}

/**
 * Get storage keys of all active reservations (for orphan cleanup protection)
 * Returns a read-only snapshot to prevent external mutation.
 */
function getActiveReservationStorageKeys() {
  const keys = new Set();
  for (const reservation of reservations.values()) {
    if (reservation.storageKey) {
      keys.add(reservation.storageKey);
    }
  }
  return keys;
}

/**
 * Release a quota reservation (operation failed or was aborted)
 */
function releaseReservation(reservationId) {
  return removeReservation(reservationId);
}

/**
 * Commit a reservation (convert to actual usage)
 */
function commitReservation(reservationId) {
  return removeReservation(reservationId);
}

/**
 * Remove stale reservations and their abandoned partial files.
 */
async function recoverStaleReservations() {
  await loadReservations();
  const now = Date.now();
  let recovered = 0;
  for (const [id, reservation] of reservations.entries()) {
    if (now - Number(reservation.createdAt || 0) <= RESERVATION_TTL) continue;
    if (reservation.storageKey) {
      try { await abortUpload(reservation.storageKey); }
      catch (e) { console.error("[Storage] Stale cleanup failed", e); continue; }
    }
    reservations.delete(id);
    recovered++;
  }
  if (recovered > 0) await persistReservations();
  return recovered;
}

async function cleanupReservations() {
  return recoverStaleReservations();
}

async function getDirectorySize(dir) {
  let totalSize = 0;
  try {
    const entries = await readdirAsync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (fullPath === RESERVATION_FILE || fullPath === RESERVATION_TMP_FILE) continue;
      try {
        const stat = await statAsync(fullPath);
        if (stat.isDirectory()) {
          totalSize += await getDirectorySize(fullPath);
        } else {
          totalSize += stat.size;
        }
      } catch (e) {
        // Ignore inaccessible files
      }
    }
  } catch (e) {
    // Directory doesn't exist
  }
  return totalSize;
}

async function getCurrentStorageUsage() {
  return getDirectorySize(STORAGE_ROOT);
}

function generateStorageKey() {
  return crypto.randomBytes(32).toString('hex');
}

async function writePartial(key, chunk, offset) {
  const partialPath = getPartialPath(key);
  const metaPath = getMetadataPath(key);
  
  await mkdirAsync(PARTIAL_DIR, { recursive: true, mode: 0o700 });
  await mkdirAsync(METADATA_DIR, { recursive: true, mode: 0o700 });
  
  // Use O_EXCL equivalent for exclusive creation on first chunk
  const flags = offset === 0 ? 'wx' : 'a';
  const fd = await openAsync(partialPath, flags, 0o600);
  try {
    await writeAsync(fd, chunk, 0, chunk.length, offset);
  } finally {
    await closeAsync(fd);
  }
  
  const meta = { updatedAt: Date.now(), size: offset + chunk.length };
  await writeFileAsync(metaPath, JSON.stringify(meta), { mode: 0o600 });
}

async function finalizeUpload(key, expectedSize, associatedData = null) {
  const partialPath = getPartialPath(key);
  const storagePath = getStoragePath(key);
  const metaPath = getMetadataPath(key);
  
  // Verify partial file exists and resolve real path
  const realPartialPath = await realpathAsync(partialPath).catch(() => {
    throw new StorageError('Partial upload not found', 'NOT_FOUND');
  });
  
  // Ensure the real path is still within our partial directory
  const realPartialDir = await realpathAsync(PARTIAL_DIR);
  if (!realPartialPath.startsWith(realPartialDir + path.sep)) {
    throw new PathTraversalError('Partial file path traversal detected');
  }
  
  const stat = await statAsync(realPartialPath);
  if (stat.size !== expectedSize) {
    await unlinkAsync(realPartialPath).catch(() => {});
    await unlinkAsync(metaPath).catch(() => {});
    throw new StorageError(
      `Upload size mismatch: expected ${expectedSize}, got ${stat.size}`,
      'SIZE_MISMATCH'
    );
  }
  
  // Ensure upload directory exists
  await mkdirAsync(UPLOAD_DIR, { recursive: true, mode: 0o700 });
  
  // Atomic rename - this is atomic on POSIX
  await renameAsync(realPartialPath, storagePath);
  await unlinkAsync(metaPath).catch(() => {});
  
  // Set restrictive permissions
  await promisify(fs.chmod)(storagePath, 0o600);
  
  return storagePath;
}

async function unlinkIfPresent(filePath) {
  try { await unlinkAsync(filePath); return true; }
  catch (e) { if (e.code === 'ENOENT') return false; throw e; }
}

async function abortUpload(key) {
  validateStorageKey(key);
  await unlinkIfPresent(getPartialPath(key));
  await unlinkIfPresent(getMetadataPath(key));
}

async function readStream(key, options = {}) {
  const storagePath = getStoragePath(key);
  
  // Resolve real path to prevent symlink attacks
  const realStoragePath = await realpathAsync(storagePath).catch(() => {
    throw new StorageError('File not found', 'NOT_FOUND');
  });
  
  // Ensure the real path is within our upload directory
  const realUploadDir = await realpathAsync(UPLOAD_DIR);
  if (!realStoragePath.startsWith(realUploadDir + path.sep)) {
    throw new PathTraversalError('File path traversal detected');
  }
  
  const stat = await statAsync(realStoragePath);
  const start = options.start || 0;
  const end = options.end !== undefined ? options.end : stat.size - 1;
  
  if (start > end || start >= stat.size) {
    throw new StorageError('Invalid range', 'INVALID_RANGE');
  }
  
  const readStream = fs.createReadStream(realStoragePath, { start, end });
  return { stream: readStream, size: stat.size, rangeStart: start, rangeEnd: end };
}

async function deleteFile(key) {
  if (process.env.NODE_ENV === 'test') {
    try {
      await accessAsync(path.join(METADATA_DIR, `fail-delete-${key}`), fs.constants.F_OK);
      return false;
    } catch (e) {
      // No injected failure for this key
    }
  }

  validateStorageKey(key);
  for (const filePath of [getStoragePath(key), getPartialPath(key), getMetadataPath(key)]) {
    await unlinkIfPresent(filePath);
  }
  return true; // All associated paths are absent, including already-deleted files.
}

async function fileExists(key) {
  const storagePath = getStoragePath(key);
  try {
    const realPath = await realpathAsync(storagePath);
    const realUploadDir = await realpathAsync(UPLOAD_DIR);
    if (!realPath.startsWith(realUploadDir + path.sep)) {
      return false;
    }
    await accessAsync(realPath, fs.constants.R_OK);
    return true;
  } catch (e) {
    return false;
  }
}

async function getFileInfo(key) {
  const storagePath = getStoragePath(key);
  try {
    const realPath = await realpathAsync(storagePath);
    const realUploadDir = await realpathAsync(UPLOAD_DIR);
    if (!realPath.startsWith(realUploadDir + path.sep)) {
      return { exists: false };
    }
    const stat = await statAsync(realPath);
    return {
      exists: true,
      size: stat.size,
      modifiedAt: stat.mtimeMs,
      createdAt: stat.birthtimeMs,
    };
  } catch (e) {
    return { exists: false };
  }
}

async function cleanupPartialUploads() {
  let cleaned = 0;
  try {
    const entries = await readdirAsync(PARTIAL_DIR, { withFileTypes: true });
    const now = Date.now();
    
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      
      const partialPath = path.join(PARTIAL_DIR, entry.name);
      const metaPath = path.join(METADATA_DIR, `${entry.name}.meta`);
      
      try {
        const metaContent = await readFileAsync(metaPath, 'utf8');
        const meta = JSON.parse(metaContent);
        
        if (now - meta.updatedAt > PARTIAL_UPLOAD_MAX_AGE) {
          await unlinkAsync(partialPath);
          await unlinkAsync(metaPath);
          cleaned++;
        }
      } catch (e) {
        // No metadata or corrupted, clean up anyway if old
        try {
          const stat = await statAsync(partialPath);
          if (now - stat.mtimeMs > PARTIAL_UPLOAD_MAX_AGE) {
            await unlinkAsync(partialPath);
            await unlinkAsync(metaPath).catch(() => {});
            cleaned++;
          }
        } catch (e2) {
          // Ignore
        }
      }
    }
  } catch (e) {
    // Partial directory doesn't exist
  }
  
  return cleaned;
}

async function cleanupTempFiles() {
  let cleaned = 0;
  try {
    const entries = await readdirAsync(TEMP_DIR, { withFileTypes: true });
    const now = Date.now();
    
    for (const entry of entries) {
      const fullPath = path.join(TEMP_DIR, entry.name);
      try {
        const stat = await statAsync(fullPath);
        if (now - stat.mtimeMs > TEMP_FILE_MAX_AGE) {
          if (stat.isDirectory()) {
            await fs.promises.rm(fullPath, { recursive: true, force: true });
          } else {
            await unlinkAsync(fullPath);
          }
          cleaned++;
        }
      } catch (e) {
        if (e.code !== 'ENOENT') require('./backendSecurity').operationalLog('cleanup_failed', 'storage-temp');
      }
    }
  } catch (e) {
    // Temp directory doesn't exist
  }
  
  return cleaned;
}

async function listFiles() {
  try {
    const entries = await readdirAsync(UPLOAD_DIR, { withFileTypes: true });
    return entries
      .filter(e => e.isFile())
      .map(e => e.name);
  } catch (e) {
    return [];
  }
}

/**
 * Get storage stats - internal use only, not exposed publicly
 */
async function getStorageStats() {
  const usage = await getCurrentStorageUsage();
  const files = await listFiles();
  const reservedTotal = Array.from(reservations.values()).reduce((sum, r) => sum + r.bytes, 0);
  const freeDisk = await getFreeDiskSpace();
  
  return {
    totalFiles: files.length,
    usedBytes: usage,
    reservedBytes: reservedTotal,
    quotaBytes: STORAGE_QUOTA,
    availableBytes: Math.max(0, STORAGE_QUOTA - usage - reservedTotal),
    usagePercent: ((usage + reservedTotal) / STORAGE_QUOTA) * 100,
    freeDiskBytes: freeDisk,
  };
}

async function initializeStorage() {
  await ensureDirectories();
  await loadReservations();
  const recovered = await recoverStaleReservations();
  if (recovered > 0) console.log(`[Storage] Recovered ${recovered} stale reservations after restart`);
  
  // Cleanup intervals
  setInterval(async () => {
    try {
      const cleaned = await cleanupPartialUploads();
      if (cleaned > 0) {
        console.log(`[Storage] Cleaned up ${cleaned} abandoned partial uploads`);
      }
      const tempCleaned = await cleanupTempFiles();
      if (tempCleaned > 0) {
        console.log(`[Storage] Cleaned up ${tempCleaned} abandoned temp files`);
      }
      await cleanupReservations();
    } catch (e) {
      console.error('[Storage] Cleanup error:', e.message);
    }
  }, CLEANUP_INTERVAL);
  
  console.log('[Storage] Local storage service initialized');
  console.log(`[Storage] Root: ${STORAGE_ROOT}`);
  console.log(`[Storage] Quota: ${(STORAGE_QUOTA / 1024 / 1024 / 1024).toFixed(1)} GB`);
  console.log(`[Storage] Max file size: ${(MAX_FILE_SIZE / 1024 / 1024).toFixed(0)} MB`);
  console.log(`[Storage] Min free disk: ${(MIN_FREE_DISK_BYTES / 1024 / 1024 / 1024).toFixed(1)} GB`);
  console.log(`[Storage] Max concurrent uploads: ${MAX_CONCURRENT_UPLOADS}`);
  console.log(`[Storage] Max concurrent downloads: ${MAX_CONCURRENT_DOWNLOADS}`);
  console.log(`[Storage] Max concurrent processing jobs: ${MAX_CONCURRENT_PROCESSING_JOBS}`);
}

module.exports = {
  STORAGE_ROOT,
  MAX_FILE_SIZE,
  STORAGE_QUOTA,
  UPLOAD_TIMEOUT,
  DOWNLOAD_TIMEOUT,
  MAX_CONCURRENT_UPLOADS,
  MAX_CONCURRENT_DOWNLOADS,
  MAX_CONCURRENT_PROCESSING_JOBS,
  MIN_FREE_DISK_BYTES,
  TEMP_DIR,
  TEMP_FILE_MAX_AGE,
  
  StorageError,
  QuotaExceededError,
  FileTooLargeError,
  PathTraversalError,
  ReservationError,
  DiskSpaceError,
  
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
  getCurrentStorageUsage,
  listFiles,
  getStorageStats,
  initializeStorage,
  cleanupPartialUploads,
  cleanupTempFiles,
  recoverStaleReservations,
  getStoragePath,
  getPartialPath,
  getMetadataPath,
  validateStorageKey,
  validateLegacyKey,
  getActiveReservationStorageKeys,
  settleUploadReservation,
};
