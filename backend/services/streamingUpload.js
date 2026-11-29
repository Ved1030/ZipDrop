const Busboy = require('busboy');
const crypto = require('crypto');
const { promisify } = require('util');
const pipeline = promisify(require('stream').pipeline);

const {
  generateStorageKey,
  writePartial,
  finalizeUpload,
  abortUpload,
  checkQuota,
  reserveQuota,
  releaseReservation,
  commitReservation,
  StorageError,
  QuotaExceededError,
  FileTooLargeError,
  MAX_FILE_SIZE,
} = require('./localStorage');

const { encrypt } = require('./encryption');

const UPLOAD_FIELD_NAME = 'files';
const MAX_FILES_PER_UPLOAD = 10;
const MAX_TOTAL_UPLOAD_SIZE = 1024 * 1024 * 1024 * 2; // 2 GB aggregate
const UPLOAD_TIMEOUT = parseInt(process.env.UPLOAD_TIMEOUT || '3600000', 10);
const CHUNK_SIZE = 1024 * 1024; // 1 MB chunks for encryption

class StreamingUploadError extends Error {
  constructor(message, code = 'STREAMING_UPLOAD_ERROR', statusCode = 400) {
    super(message);
    this.name = 'StreamingUploadError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

function sanitizeFilename(filename) {
  return filename.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 255);
}

async function encryptStream(readable, writable, associatedData) {
  const { generateSecureRandomBytes } = require('./encryption');
  const KEY_SIZE = 32;
  const NONCE_SIZE = 12;
  const TAG_SIZE = 16;
  
  const masterKey = require('./encryption').getMasterKey();
  const keyId = crypto.randomBytes(16).toString('hex');
  const dataKey = await generateSecureRandomBytes(KEY_SIZE);
  const nonce = await generateSecureRandomBytes(NONCE_SIZE);
  
  const { wrapDataKey } = require('./encryption');
  const wrappedKey = await wrapDataKey(dataKey, masterKey, keyId);
  
  const cipher = crypto.createCipheriv('aes-256-gcm', dataKey, nonce);
  if (associatedData) {
    cipher.setAAD(Buffer.from(associatedData));
  }
  
  const header = Buffer.alloc(1 + 4 + 4 + 4);
  header[0] = 1; // version
  header.writeUInt32BE(nonce.length, 1);
  header.writeUInt32BE(0, 5); // ciphertext length placeholder
  header.writeUInt32BE(wrappedKey.length, 9);
  
  const keyIdBuffer = Buffer.from(keyId, 'utf8');
  const keyIdLengthBuffer = Buffer.alloc(2);
  keyIdLengthBuffer.writeUInt16BE(keyIdBuffer.length);
  
  writable.write(Buffer.concat([header, keyIdLengthBuffer, keyIdBuffer, nonce]));
  
  let ciphertextLength = 0;
  
  for await (const chunk of readable) {
    const encryptedChunk = cipher.update(chunk);
    ciphertextLength += encryptedChunk.length;
    writable.write(encryptedChunk);
  }
  
  const finalChunk = cipher.final();
  ciphertextLength += finalChunk.length;
  writable.write(finalChunk);
  
  const authTag = cipher.getAuthTag();
  writable.write(authTag);
  writable.write(wrappedKey);
  
  return { keyId, ciphertextLength };
}

class StreamingUploadHandler {
  constructor(options = {}) {
    this.maxFileSize = options.maxFileSize || MAX_FILE_SIZE;
    this.maxFiles = options.maxFiles || MAX_FILES_PER_UPLOAD;
    this.maxTotalSize = options.maxTotalSize || MAX_TOTAL_UPLOAD_SIZE;
    this.fieldName = options.fieldName || UPLOAD_FIELD_NAME;
    this.timeout = options.timeout || UPLOAD_TIMEOUT;
  }
  
  async handle(req, res, onFileComplete) {
    const contentType = req.headers['content-type'] || '';
    if (!contentType.includes('multipart/form-data')) {
      throw new StreamingUploadError('Content-Type must be multipart/form-data', 'INVALID_CONTENT_TYPE', 400);
    }
    
    const busboy = Busboy({
      headers: req.headers,
      limits: {
        fileSize: this.maxFileSize,
        files: this.maxFiles,
        fields: 5,
        parts: this.maxFiles + 5,
      },
    });
    
    let totalUploadSize = 0;
    let fileCount = 0;
    let hasError = false;
    let timeoutHandle;
    
    const cleanup = () => {
      if (timeoutHandle) clearTimeout(timeoutHandle);
    };
    
    const abortWithError = (error) => {
      if (hasError) return;
      hasError = true;
      cleanup();
      
      if (!res.headersSent) {
        res.status(error.statusCode || 400).json({
          error: error.message,
          code: error.code,
        });
      }
      req.destroy();
    };
    
    timeoutHandle = setTimeout(() => {
      abortWithError(new StreamingUploadError('Upload timeout', 'UPLOAD_TIMEOUT', 408));
    }, this.timeout);
    
    // Wrap the file handler in an async function to handle async operations
    const handleFile = async (fieldname, fileStream, info) => {
      if (hasError) {
        fileStream.resume();
        return;
      }
      
      if (fieldname !== this.fieldName) {
        fileStream.resume();
        return;
      }
      
      if (fileCount >= this.maxFiles) {
        fileStream.resume();
        abortWithError(new StreamingUploadError(`Maximum ${this.maxFiles} files per upload`, 'TOO_MANY_FILES', 400));
        return;
      }
      
      const { filename, encoding, mimeType } = info;
      const sanitizedName = sanitizeFilename(filename);
      fileCount++;
      
      const storageKey = generateStorageKey();
      const partialKey = `partial-${storageKey}`;
      const associatedData = `streaming:${storageKey}`;
      
      let receivedBytes = 0;
      let writeError = null;
      
      const { getPartialPath } = require('./localStorage');
      const writeStream = require('fs').createWriteStream(
        getPartialPath(partialKey),
        { flags: 'w', mode: 0o600 }
      );
      
      let headerWritten = false;
      let cipher = null;
      let dataKey = null;
      let nonce = null;
      let keyId = null;
      let wrappedKey = null;
      let ciphertextLength = 0;
      let fileSize = 0;
      
      const initializeEncryption = async () => {
        const { generateSecureRandomBytes, getMasterKey, wrapDataKey } = require('./encryption');
        const KEY_SIZE = 32;
        const NONCE_SIZE = 12;
        
        dataKey = await generateSecureRandomBytes(KEY_SIZE);
        nonce = await generateSecureRandomBytes(NONCE_SIZE);
        keyId = crypto.randomBytes(16).toString('hex');
        const masterKey = getMasterKey();
        wrappedKey = await wrapDataKey(dataKey, masterKey, keyId);
        
        cipher = crypto.createCipheriv('aes-256-gcm', dataKey, nonce);
        if (associatedData) {
          cipher.setAAD(Buffer.from(associatedData));
        }
        
        const header = Buffer.alloc(1 + 4 + 4 + 4);
        header[0] = 1;
        header.writeUInt32BE(nonce.length, 1);
        header.writeUInt32BE(0, 5); // placeholder
        header.writeUInt32BE(wrappedKey.length, 9);
        
        const keyIdBuffer = Buffer.from(keyId, 'utf8');
        const keyIdLengthBuffer = Buffer.alloc(2);
        keyIdLengthBuffer.writeUInt16BE(keyIdBuffer.length);
        
        writeStream.write(Buffer.concat([header, keyIdLengthBuffer, keyIdBuffer, nonce]));
        headerWritten = true;
      };
      
      // Initialize encryption before processing file data
      try {
        await initializeEncryption();
      } catch (e) {
        writeError = new StreamingUploadError(`Encryption initialization failed: ${e.message}`, 'ENCRYPTION_INIT_FAILED', 500);
        fileStream.destroy(writeError);
        return;
      }
      
      fileStream.on('data', async (chunk) => {
        if (hasError) return;
        
        receivedBytes += chunk.length;
        totalUploadSize += chunk.length;
        fileSize += chunk.length;
        
        // Check per-file size limit
        if (fileSize > this.maxFileSize) {
          writeError = new StreamingUploadError(
            `File ${sanitizedName} exceeds maximum size of ${this.maxFileSize} bytes`,
            'FILE_TOO_LARGE',
            413
          );
          fileStream.destroy(writeError);
          return;
        }
        
        // Check total upload size limit
        if (totalUploadSize > this.maxTotalSize) {
          writeError = new StreamingUploadError(
            `Total upload size exceeds maximum of ${this.maxTotalSize} bytes`,
            'UPLOAD_TOO_LARGE',
            413
          );
          fileStream.destroy(writeError);
          return;
        }
        
        // Reserve quota for this chunk
        let reservationId;
        try {
          reservationId = await reserveQuota(chunk.length);
        } catch (e) {
          writeError = new StreamingUploadError('Storage quota exceeded', 'QUOTA_EXCEEDED', 507);
          fileStream.destroy(writeError);
          return;
        }
        
        if (cipher) {
          const encryptedChunk = cipher.update(chunk);
          ciphertextLength += encryptedChunk.length;
          writeStream.write(encryptedChunk);
        }
        
        // Commit reservation immediately
        if (reservationId) {
          commitReservation(reservationId);
        }
      });
      
      fileStream.on('end', async () => {
        if (hasError || writeError) return;
        
        try {
          if (cipher) {
            const finalChunk = cipher.final();
            ciphertextLength += finalChunk.length;
            writeStream.write(finalChunk);
            
            const authTag = cipher.getAuthTag();
            writeStream.write(authTag);
            writeStream.write(wrappedKey);
          }
          
          // Finalize the upload (atomic rename)
          await finalizeUpload(storageKey, ciphertextLength);
          
          // Update ciphertext length in the stored file header
          await this.updateHeaderCiphertextLength(storageKey, ciphertextLength);
          
          // Call completion callback
          if (onFileComplete) {
            await onFileComplete({
              storageKey,
              originalName: sanitizedName,
              mimeType,
              fileSize,
              ciphertextLength,
              keyId,
              associatedData,
            });
          }
        } catch (e) {
          await abortUpload(partialKey);
          abortWithError(new StreamingUploadError(`Finalization failed: ${e.message}`, 'FINALIZATION_FAILED', 500));
        }
      });
      
      fileStream.on('error', async (err) => {
        await abortUpload(partialKey);
        if (!writeError) {
          writeError = new StreamingUploadError(`Stream error: ${err.message}`, 'STREAM_ERROR', 500);
        }
      });
      
      writeStream.on('error', async (err) => {
        await abortUpload(partialKey);
        if (!writeError) {
          writeError = new StreamingUploadError(`Write error: ${err.message}`, 'WRITE_ERROR', 500);
        }
      });
    };
    
    busboy.on('file', (fieldname, fileStream, info) => {
      // Handle the file asynchronously
      handleFile(fieldname, fileStream, info).catch(err => {
        if (!hasError) {
          abortWithError(new StreamingUploadError(`File handler error: ${err.message}`, 'FILE_HANDLER_ERROR', 500));
        }
      });
    });
    
    busboy.on('field', (fieldname, val) => {
      // Ignore extra fields
    });
    
    busboy.on('filesLimit', () => {
      abortWithError(new StreamingUploadError(`Maximum ${this.maxFiles} files per upload`, 'TOO_MANY_FILES', 400));
    });
    
    busboy.on('finish', () => {
      cleanup();
      if (!hasError && !res.headersSent) {
        // Response will be sent by onFileComplete callback
      }
    });
    
    busboy.on('error', (err) => {
      cleanup();
      if (!hasError) {
        abortWithError(new StreamingUploadError(`Busboy error: ${err.message}`, 'MULTIPART_ERROR', 400));
      }
    });
    
    req.pipe(busboy);
  }
  
  async updateHeaderCiphertextLength(storageKey, ciphertextLength) {
    const fs = require('fs');
    const { getStoragePath } = require('./localStorage');
    const filePath = getStoragePath(storageKey);
    
    const fd = await promisify(fs.open)(filePath, 'r+');
    try {
      const header = Buffer.alloc(13);
      await promisify(fs.read)(fd, header, 0, 13, 0);
      header.writeUInt32BE(ciphertextLength, 5);
      await promisify(fs.write)(fd, header, 0, 13, 0);
    } finally {
      await promisify(fs.close)(fd);
    }
  }
}

module.exports = {
  StreamingUploadHandler,
  StreamingUploadError,
  sanitizeFilename,
};