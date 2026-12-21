const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const { EncryptionError } = require('./encryption');
const { TEMP_DIR } = require('./localStorage');

class SecureTempFileManager {
  constructor(baseDir = null) {
    this.baseDir = baseDir || TEMP_DIR;
    this.ensureTempDir();
    this.cleanupOnStartup();
  }

  ensureTempDir() {
    if (!fs.existsSync(this.baseDir)) {
      fs.mkdirSync(this.baseDir, { recursive: true, mode: 0o700 });
    } else {
      try {
        fs.chmodSync(this.baseDir, 0o700);
      } catch (e) {
        // Windows may not support chmod
      }
    }
  }

  cleanupOnStartup() {
    try {
      const entries = fs.readdirSync(this.baseDir, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(this.baseDir, entry.name);
        try {
          const stat = fs.statSync(fullPath);
          const ageMs = Date.now() - stat.mtimeMs;
          const maxAgeMs = 24 * 60 * 60 * 1000;
          
          if (ageMs > maxAgeMs) {
            if (entry.isDirectory()) {
              fs.rmSync(fullPath, { recursive: true, force: true });
            } else {
              fs.unlinkSync(fullPath);
            }
            console.log(`[SecureTemp] Cleaned up abandoned file: ${entry.name}`);
          }
        } catch (e) {
          console.warn(`[SecureTemp] Failed to clean ${entry.name}:`, e.message);
        }
      }
    } catch (e) {
      console.warn('[SecureTemp] Startup cleanup failed:', e.message);
    }
  }

  generateTempPath(extension = null) {
    const randomName = uuidv4();
    return path.join(this.baseDir, extension ? `${randomName}.${extension}` : randomName);
  }

  generateTempWorkDir() {
    const workDir = path.join(this.baseDir, `work-${uuidv4()}`);
    fs.mkdirSync(workDir, { recursive: true, mode: 0o700 });
    return workDir;
  }

  async writeEncryptedTemp(plaintext, extension = null, associatedData = null) {
    const { encrypt } = require('./encryption');
    const tempPath = this.generateTempPath(extension);
    const encrypted = await encrypt(plaintext, associatedData);
    fs.writeFileSync(tempPath, encrypted, { mode: 0o600 });
    return tempPath;
  }

  async readDecryptedTemp(tempPath, associatedData = null) {
    const { decrypt } = require('./encryption');
    const encrypted = fs.readFileSync(tempPath);
    return decrypt(encrypted, associatedData);
  }

  writePlaintextTemp(plaintext, extension = null) {
    const tempPath = this.generateTempPath(extension);
    fs.writeFileSync(tempPath, plaintext, { mode: 0o600 });
    return tempPath;
  }

  readPlaintextTemp(tempPath) {
    return fs.readFileSync(tempPath);
  }

  cleanupTempFiles(...paths) {
    for (const filePath of paths) {
      if (!filePath) continue;
      try {
        if (fs.existsSync(filePath)) {
          const stat = fs.statSync(filePath);
          if (stat.isDirectory()) {
            this.secureDeleteDirectory(filePath);
          } else {
            this.secureDeleteFile(filePath);
          }
        }
      } catch (err) {
        require('./backendSecurity').operationalLog('cleanup_failed', 'temporary-files');
      }
    }
  }

  secureDeleteFile(filePath) {
    try {
      const stat = fs.statSync(filePath);
      const fileSize = stat.size;
      
      if (fileSize > 0 && fileSize < 10 * 1024 * 1024) {
        const passes = 3;
        for (let pass = 0; pass < passes; pass++) {
          const randomData = require('crypto').randomBytes(fileSize);
          fs.writeFileSync(filePath, randomData, { mode: 0o600 });
          const fd = fs.openSync(filePath, 'r+');
          try { fs.fdatasyncSync(fd); } finally { fs.closeSync(fd); }
        }
      }
      
      fs.unlinkSync(filePath);
    } catch (e) {
      try {
        fs.unlinkSync(filePath);
      } catch (e2) {
        require('./backendSecurity').operationalLog('cleanup_failed', 'temporary-files');
      }
    }
  }

  secureDeleteDirectory(dirPath) {
    try {
      const entries = fs.readdirSync(dirPath, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(dirPath, entry.name);
        if (entry.isDirectory()) {
          this.secureDeleteDirectory(fullPath);
        } else {
          this.secureDeleteFile(fullPath);
        }
      }
      fs.rmdirSync(dirPath);
    } catch (e) {
      try {
        fs.rmSync(dirPath, { recursive: true, force: true });
      } catch (e2) {
        require('./backendSecurity').operationalLog('cleanup_failed', 'temporary-directories');
      }
    }
  }

  async withSecureWorkDir(callback) {
    const workDir = this.generateTempWorkDir();
    try {
      return await callback(workDir);
    } finally {
      this.cleanupTempFiles(workDir);
    }
  }

  async withEncryptedTempFile(plaintext, extension, callback, associatedData = null) {
    const tempPath = await this.writeEncryptedTemp(plaintext, extension, associatedData);
    try {
      return await callback(tempPath);
    } finally {
      this.cleanupTempFiles(tempPath);
    }
  }

  async withPlaintextTempFile(plaintext, extension, callback) {
    const tempPath = this.writePlaintextTemp(plaintext, extension);
    try {
      return await callback(tempPath);
    } finally {
      this.cleanupTempFiles(tempPath);
    }
  }
}

const secureTempManager = new SecureTempFileManager();

module.exports = {
  SecureTempFileManager,
  secureTempManager,
};
