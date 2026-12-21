const crypto = require('crypto');
const { promisify } = require('util');

const scryptAsync = promisify(crypto.scrypt);
const randomBytesAsync = promisify(crypto.randomBytes);

const ENCRYPTION_VERSION = 1;
const KEY_SIZE = 32;
const NONCE_SIZE = 12;
const TAG_SIZE = 16;
const SALT_SIZE = 32;
const KEK_DERIVATION_ITERATIONS = 16384;

class EncryptionError extends Error {
  constructor(message, code = 'ENCRYPTION_ERROR') {
    super(message);
    this.name = 'EncryptionError';
    this.code = code;
  }
}

class KeyManagementError extends Error {
  constructor(message, code = 'KEY_MANAGEMENT_ERROR') {
    super(message);
    this.name = 'KeyManagementError';
    this.code = code;
  }
}

function getMasterKey() {
  const masterKeyBase64 = process.env.ENCRYPTION_MASTER_KEY;
  if (!masterKeyBase64) {
    throw new KeyManagementError(
      'ENCRYPTION_MASTER_KEY environment variable is not set. Generate a secure 32-byte key and encode it in base64.',
      'MASTER_KEY_MISSING'
    );
  }
  
  try {
    const masterKey = Buffer.from(masterKeyBase64, 'base64');
    if (masterKey.length !== KEY_SIZE) {
      throw new KeyManagementError(
        `ENCRYPTION_MASTER_KEY must be exactly ${KEY_SIZE} bytes (base64-encoded), got ${masterKey.length} bytes`,
        'MASTER_KEY_INVALID_LENGTH'
      );
    }
    return masterKey;
  } catch (error) {
    if (error instanceof KeyManagementError) throw error;
    throw new KeyManagementError(
      'ENCRYPTION_MASTER_KEY must be valid base64 encoding of 32 bytes',
      'MASTER_KEY_INVALID_FORMAT'
    );
  }
}

async function deriveKeyEncryptionKey(masterKey, keyId) {
  const salt = Buffer.from(keyId, 'utf8');
  const kek = await scryptAsync(masterKey, salt, KEY_SIZE, { N: KEK_DERIVATION_ITERATIONS });
  return kek;
}

async function wrapDataKey(dataKey, masterKey, keyId) {
  const kek = await deriveKeyEncryptionKey(masterKey, keyId);
  const nonce = await randomBytesAsync(NONCE_SIZE);
  const cipher = crypto.createCipheriv('aes-256-gcm', kek, nonce);
  const wrappedKey = cipher.update(dataKey);
  const final = cipher.final();
  const authTag = cipher.getAuthTag();
  
  return Buffer.concat([nonce, wrappedKey, final, authTag]);
}

async function unwrapDataKey(wrappedKeyBuffer, masterKey, keyId) {
  const kek = await deriveKeyEncryptionKey(masterKey, keyId);
  
  if (wrappedKeyBuffer.length < NONCE_SIZE + KEY_SIZE + TAG_SIZE) {
    throw new EncryptionError('Wrapped key buffer too small', 'WRAPPED_KEY_INVALID');
  }
  
  const nonce = wrappedKeyBuffer.subarray(0, NONCE_SIZE);
  const authTag = wrappedKeyBuffer.subarray(wrappedKeyBuffer.length - TAG_SIZE);
  const encryptedKey = wrappedKeyBuffer.subarray(NONCE_SIZE, wrappedKeyBuffer.length - TAG_SIZE);
  
  const decipher = crypto.createDecipheriv('aes-256-gcm', kek, nonce);
  decipher.setAuthTag(authTag);
  
  try {
    const dataKey = Buffer.concat([decipher.update(encryptedKey), decipher.final()]);
    if (dataKey.length !== KEY_SIZE) {
      throw new EncryptionError('Unwrapped key has invalid length', 'UNWRAPPED_KEY_INVALID');
    }
    return dataKey;
  } catch (error) {
    throw new EncryptionError('Failed to unwrap data key - authentication failed', 'UNWRAP_AUTH_FAILED');
  }
}

function createEncryptionFormat(version, nonce, ciphertext, authTag, wrappedKey, keyId) {
  const header = Buffer.alloc(1 + 4 + 4 + 4);
  header[0] = version;
  header.writeUInt32BE(nonce.length, 1);
  header.writeUInt32BE(ciphertext.length, 5);
  header.writeUInt32BE(wrappedKey.length, 9);
  
  const keyIdBuffer = Buffer.from(keyId, 'utf8');
  const keyIdLengthBuffer = Buffer.alloc(2);
  keyIdLengthBuffer.writeUInt16BE(keyIdBuffer.length);
  
  return Buffer.concat([header, keyIdLengthBuffer, keyIdBuffer, nonce, ciphertext, authTag, wrappedKey]);
}

function parseEncryptionFormat(buffer) {
  if (buffer.length < 1 + 4 + 4 + 4 + 2) {
    throw new EncryptionError('Encrypted buffer too small to contain header', 'FORMAT_INVALID');
  }
  
  const version = buffer[0];
  if (version !== ENCRYPTION_VERSION) {
    throw new EncryptionError(`Unsupported encryption version: ${version}`, 'VERSION_UNSUPPORTED');
  }
  
  const nonceLength = buffer.readUInt32BE(1);
  const ciphertextLength = buffer.readUInt32BE(5);
  const wrappedKeyLength = buffer.readUInt32BE(9);
  
  let offset = 13;
  const keyIdLength = buffer.readUInt16BE(offset);
  offset += 2;
  
  if (buffer.length < offset + keyIdLength + nonceLength + ciphertextLength + TAG_SIZE + wrappedKeyLength) {
    throw new EncryptionError('Encrypted buffer truncated', 'FORMAT_TRUNCATED');
  }
  
  const keyId = buffer.subarray(offset, offset + keyIdLength).toString('utf8');
  offset += keyIdLength;
  
  const nonce = buffer.subarray(offset, offset + nonceLength);
  offset += nonceLength;
  
  const ciphertext = buffer.subarray(offset, offset + ciphertextLength);
  offset += ciphertextLength;
  
  const authTag = buffer.subarray(offset, offset + TAG_SIZE);
  offset += TAG_SIZE;
  
  const wrappedKey = buffer.subarray(offset, offset + wrappedKeyLength);
  
  return { version, nonce, ciphertext, authTag, wrappedKey, keyId };
}

async function encrypt(plaintext, associatedData = null) {
  const masterKey = getMasterKey();
  const keyId = crypto.randomBytes(16).toString('hex');
  const dataKey = await randomBytesAsync(KEY_SIZE);
  const nonce = await randomBytesAsync(NONCE_SIZE);
  
  const cipher = crypto.createCipheriv('aes-256-gcm', dataKey, nonce);
  
  if (associatedData) {
    cipher.setAAD(Buffer.from(associatedData));
  }
  
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();
  
  const wrappedKey = await wrapDataKey(dataKey, masterKey, keyId);
  
  return createEncryptionFormat(ENCRYPTION_VERSION, nonce, ciphertext, authTag, wrappedKey, keyId);
}

async function decrypt(encryptedBuffer, associatedData = null) {
  const masterKey = getMasterKey();
  const { nonce, ciphertext, authTag, wrappedKey, keyId } = parseEncryptionFormat(encryptedBuffer);
  
  const dataKey = await unwrapDataKey(wrappedKey, masterKey, keyId);
  
  const decipher = crypto.createDecipheriv('aes-256-gcm', dataKey, nonce);
  decipher.setAuthTag(authTag);
  
  if (associatedData) {
    decipher.setAAD(Buffer.from(associatedData));
  }
  
  try {
    const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return plaintext;
  } catch (error) {
    throw new EncryptionError('Decryption failed - authentication tag verification failed', 'DECRYPT_AUTH_FAILED');
  }
}

async function encryptStream(readableStream, writableStream, associatedData = null, plaintextLength = 0) {
  const write = chunk => new Promise((resolve, reject) => {
    writableStream.write(chunk, error => error ? reject(error) : resolve());
  });
  const masterKey = getMasterKey();
  const keyId = crypto.randomBytes(16).toString('hex');
  const dataKey = await randomBytesAsync(KEY_SIZE);
  const nonce = await randomBytesAsync(NONCE_SIZE);
  
  const wrappedKey = await wrapDataKey(dataKey, masterKey, keyId);
  
  const header = Buffer.alloc(1 + 4 + 4 + 4);
  header[0] = ENCRYPTION_VERSION;
  header.writeUInt32BE(nonce.length, 1);
  header.writeUInt32BE(plaintextLength, 5);
  header.writeUInt32BE(wrappedKey.length, 9);
  
  const keyIdBuffer = Buffer.from(keyId, 'utf8');
  const keyIdLengthBuffer = Buffer.alloc(2);
  keyIdLengthBuffer.writeUInt16BE(keyIdBuffer.length);
  
  const cipher = crypto.createCipheriv('aes-256-gcm', dataKey, nonce);
  
  if (associatedData) {
    cipher.setAAD(Buffer.from(associatedData));
  }
  
  await write(Buffer.concat([header, keyIdLengthBuffer, keyIdBuffer, nonce]));
  
  let ciphertextLength = 0;
  
  for await (const chunk of readableStream) {
    const encryptedChunk = cipher.update(chunk);
    ciphertextLength += encryptedChunk.length;
    await write(encryptedChunk);
  }
  
  const finalChunk = cipher.final();
  ciphertextLength += finalChunk.length;
  await write(finalChunk);
  if (plaintextLength && ciphertextLength !== plaintextLength) {
    throw new EncryptionError('Upload length changed during encryption', 'LENGTH_MISMATCH');
  }
  
  const authTag = cipher.getAuthTag();
  await write(authTag);
  await write(wrappedKey);
  
  return { keyId, ciphertextLength };
}

async function decryptStream(readableStream, writableStream, associatedData = null) {
  const masterKey = getMasterKey();
  
  const header = Buffer.alloc(13);
  let headerRead = 0;
  
  for await (const chunk of readableStream) {
    const toCopy = Math.min(chunk.length, header.length - headerRead);
    chunk.copy(header, headerRead, 0, toCopy);
    headerRead += toCopy;
    
    if (headerRead === header.length) {
      const remaining = chunk.subarray(toCopy);
      processRemaining(remaining);
      break;
    }
  }
  
  function processRemaining(remaining) {
    const version = header[0];
    if (version !== ENCRYPTION_VERSION) {
      throw new EncryptionError(`Unsupported encryption version: ${version}`, 'VERSION_UNSUPPORTED');
    }
    
    const nonceLength = header.readUInt32BE(1);
    const ciphertextLength = header.readUInt32BE(5);
    const wrappedKeyLength = header.readUInt32BE(9);
    
    let offset = 0;
    const keyIdLength = remaining.readUInt16BE(offset);
    offset += 2;
    
    const keyId = remaining.subarray(offset, offset + keyIdLength).toString('utf8');
    offset += keyIdLength;
    
    const nonce = remaining.subarray(offset, offset + nonceLength);
    offset += nonceLength;
    
    const wrappedKeyStart = remaining.length - wrappedKeyLength - TAG_SIZE;
    const ciphertextEnd = wrappedKeyStart;
    
    const wrappedKey = remaining.subarray(wrappedKeyStart, wrappedKeyStart + wrappedKeyLength);
    const authTag = remaining.subarray(wrappedKeyStart + wrappedKeyLength);
    
    const ciphertext = remaining.subarray(offset, ciphertextEnd);
    
    return { keyId, nonce, ciphertext, authTag, wrappedKey, ciphertextLength, wrappedKeyLength };
  }
  
  const parsed = processRemaining(remaining);
  const dataKey = await unwrapDataKey(parsed.wrappedKey, masterKey, parsed.keyId);
  
  const decipher = crypto.createDecipheriv('aes-256-gcm', dataKey, parsed.nonce);
  decipher.setAuthTag(parsed.authTag);
  
  if (associatedData) {
    decipher.setAAD(Buffer.from(associatedData));
  }
  
  let remainingCiphertext = parsed.ciphertextLength - parsed.ciphertext.length;
  
  for await (const chunk of readableStream) {
    if (remainingCiphertext > 0) {
      const toDecrypt = chunk.subarray(0, Math.min(chunk.length, remainingCiphertext));
      const decrypted = decipher.update(toDecrypt);
      writableStream.write(decrypted);
      remainingCiphertext -= toDecrypt.length;
      
      if (remainingCiphertext === 0 && chunk.length > toDecrypt.length) {
        const extra = chunk.subarray(toDecrypt.length);
        try {
          const finalDecrypted = decipher.final();
          writableStream.write(finalDecrypted);
        } catch (error) {
          throw new EncryptionError('Decryption failed - authentication tag verification failed', 'DECRYPT_AUTH_FAILED');
        }
      }
    }
  }
  
  return { keyId: parsed.keyId };
}

function generateSecureRandomBytes(length) {
  return randomBytesAsync(length);
}

function constantTimeEqual(a, b) {
  return crypto.timingSafeEqual(a, b);
}

function isEncrypted(buffer) {
  if (!buffer || buffer.length < 13) return false;
  return buffer[0] === ENCRYPTION_VERSION;
}

module.exports = {
  encrypt,
  decrypt,
  encryptStream,
  decryptStream,
  wrapDataKey,
  unwrapDataKey,
  generateSecureRandomBytes,
  constantTimeEqual,
  isEncrypted,
  getMasterKey,
  ENCRYPTION_VERSION,
  KEY_SIZE,
  NONCE_SIZE,
  TAG_SIZE,
  SALT_SIZE,
  EncryptionError,
  KeyManagementError,
};
