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
const CLEANUP_INTERVAL = parseInt(process.env.CLEANUP_INTERVAL || '30000', 10); // 30 seconds
const PARTIAL_UPLOAD_MAX_AGE = parseInt(process.env.PARTIAL_UPLOAD_MAX_AGE || '3600000', 10); // 1 hour
const MIN_FREE_DISK_BYTES = parseInt(process.env.MIN_FREE_DISK_BYTES || '20000000000', 10); // 20 GB

const UPLOAD_DIR = path.join(STORAGE_ROOT, 'uploads');
const PARTIAL_DIR = path.join(STORAGE_ROOT, 'partial');
const METADATA_DIR = path.join(STORAGE_ROOT, 'metadata');

// In-memory reservation tracking for atomic quota management
const reservations = new Map(); // key -> { bytes, timestamp }
const RESERVATION_TTL = 5 * 60 * 1000; // 5 minutes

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
}

/**
 * Get available disk space in bytes
 */
async function getFreeDiskSpace() {
  const { execFile } = require('child_process');
  const { promisify } = require('util');
  const execFileAsync = promisify(execFile);
  
  try {
    const { stdout } = await execFileAsync('df', ['--output=avail', '-B1', STORAGE_ROOT]);
    const lines = stdout.trim().split('\n');
    if (lines.length >= 2) {
      return parseInt(lines[1].trim(), 10);
    }
  } catch (e) {
    // Fallback: use a large number if df fails
    console.warn('[Storage] Could not determine free disk space:', e.message);
  }
  return Number.MAX_SAFE_INTEGER;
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

async function checkQuota(bytes) {
  await checkDiskSpace(bytes);

  const currentUsage = await getCurrentStorageUsage();
  const reservedTotal = Array.from(reservations.values()).reduce((sum, r) => sum + r.bytes, 0);

  if (currentUsage + reservedTotal + bytes > STORAGE_QUOTA) {
    throw new QuotaExceededError(
      `Storage quota exceeded. Used: ${currentUsage}, Reserved: ${reservedTotal}, Quota: ${STORAGE_QUOTA}, Required: ${bytes}`
    );
  }
}

/**
 * Reserve storage quota for an upload
 * Returns a reservation ID that must be released or committed
 */
async function reserveQuota(bytes) {
  await checkDiskSpace(bytes);
  
  const currentUsage = await getCurrentStorageUsage();
  const reservedTotal = Array.from(reservations.values()).reduce((sum, r) => sum + r.bytes, 0);
  
  if (currentUsage + reservedTotal + bytes > STORAGE_QUOTA) {
    throw new QuotaExceededError(
      `Storage quota exceeded. Used: ${currentUsage}, Reserved: ${reservedTotal}, Quota: ${STORAGE_QUOTA}, Required: ${bytes}`
    );
  }
  
  const reservationId = crypto.randomBytes(16).toString('hex');
  reservations.set(reservationId, { bytes, timestamp: Date.now() });
  
  return reservationId;
}

/**
 * Release a quota reservation
 */
function releaseReservation(reservationId) {
  reservations.delete(reservationId);
}

/**
 * Commit a reservation (convert to actual usage)
 */
function commitReservation(reservationId) {
  reservations.delete(reservationId);
}

/**
 * Clean up expired reservations
 */
function cleanupReservations() {
  const now = Date.now();
  for (const [id, reservation] of reservations.entries()) {
    if (now - reservation.timestamp > RESERVATION_TTL) {
      reservations.delete(id);
    }
  }
}

async function getDirectorySize(dir) {
  let totalSize = 0;
  try {
    const entries = await readdirAsync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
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
  return getDirectorySize(UPLOAD_DIR);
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

async function abortUpload(key) {
  const partialPath = getPartialPath(key);
  const metaPath = getMetadataPath(key);
  
  await unlinkAsync(partialPath).catch(() => {});
  await unlinkAsync(metaPath).catch(() => {});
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
  readStream.on('error', (err) => {
    // Don't throw here, emit error event instead
    readStream.emit('error', new StorageError(`Read error: ${err.message}`, 'READ_ERROR'));
  });
  
  return { stream: readStream, size: stat.size, rangeStart: start, rangeEnd: end };
}

async function deleteFile(key) {
  const storagePath = getStoragePath(key);
  const partialPath = getPartialPath(key);
  const metaPath = getMetadataPath(key);
  
  let deleted = false;
  
  for (const filePath of [storagePath, partialPath, metaPath]) {
    try {
      const realPath = await realpathAsync(filePath);
      
      // Ensure the real path is within our allowed directories
      const realUploadDir = await realpathAsync(UPLOAD_DIR);
      const realPartialDir = await realpathAsync(PARTIAL_DIR);
      const realMetadataDir = await realpathAsync(METADATA_DIR);
      
      const isAllowed = realPath.startsWith(realUploadDir + path.sep) ||
                       realPath.startsWith(realPartialDir + path.sep) ||
                       realPath.startsWith(realMetadataDir + path.sep);
      
      if (!isAllowed) {
        console.warn(`[Storage] Refusing to delete file outside allowed directories: ${realPath}`);
        continue;
      }
      
      await accessAsync(realPath, fs.constants.F_OK);
      await unlinkAsync(realPath);
      deleted = true;
    } catch (e) {
      // File doesn't exist, continue
    }
  }
  
  return deleted;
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
  
  // Cleanup intervals
  setInterval(async () => {
    try {
      const cleaned = await cleanupPartialUploads();
      if (cleaned > 0) {
        console.log(`[Storage] Cleaned up ${cleaned} abandoned partial uploads`);
      }
      cleanupReservations();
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
  getStoragePath,
  getPartialPath,
  getMetadataPath,
  validateStorageKey,
  validateLegacyKey,
};