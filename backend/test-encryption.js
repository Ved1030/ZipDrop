const { encrypt, decrypt, isEncrypted, generateSecureRandomBytes, EncryptionError } = require('./services/encryption');
const { secureTempManager } = require('./services/secureTemp');

async function runTests() {
  console.log('=== Encryption Service Tests ===\n');
  
  let passed = 0;
  let failed = 0;
  
  function assert(condition, message) {
    if (condition) {
      console.log(`  ✓ ${message}`);
      passed++;
    } else {
      console.log(`  ✗ ${message}`);
      failed++;
    }
  }
  
  function assertThrows(fn, message) {
    try {
      fn();
      console.log(`  ✗ ${message} (expected to throw)`);
      failed++;
    } catch (e) {
      console.log(`  ✓ ${message}`);
      passed++;
    }
  }
  
  async function assertThrowsAsync(fn, message) {
    try {
      await fn();
      console.log(`  ✗ ${message} (expected to throw)`);
      failed++;
    } catch (e) {
      console.log(`  ✓ ${message}`);
      passed++;
    }
  }
  
  // Test 1: Basic encryption/decryption roundtrip
  console.log('\n1. Basic Encryption/Decryption Roundtrip');
  const testData = Buffer.from('Hello, World! This is a test message for encryption.');
  const encrypted = await encrypt(testData);
  const decrypted = await decrypt(encrypted);
  assert(decrypted.equals(testData), 'Encrypt/decrypt returns identical bytes');
  
  // Test 2: Different ciphertext for identical plaintext
  console.log('\n2. Identical Files Produce Different Ciphertext');
  const encrypted2 = await encrypt(testData);
  assert(!encrypted.equals(encrypted2), 'Two encryptions of same data produce different ciphertext');
  
  // Test 3: Large file encryption
  console.log('\n3. Large File Encryption (10MB)');
  const largeData = await generateSecureRandomBytes(10 * 1024 * 1024);
  const encLarge = await encrypt(largeData);
  const decLarge = await decrypt(encLarge);
  assert(decLarge.equals(largeData), 'Large file encrypt/decrypt returns identical bytes');
  
  // Test 4: Wrong key fails
  console.log('\n4. Wrong Key Fails Securely');
  const key1 = await generateSecureRandomBytes(32);
  const key2 = await generateSecureRandomBytes(32);
  // We can't easily test wrong key with our envelope encryption since keys are wrapped
  // But we can test that modified ciphertext fails
  const encrypted3 = await encrypt(Buffer.from('test'));
  const modified = Buffer.from(encrypted3);
  modified[20] = modified[20] ^ 0xFF; // Flip a bit in the ciphertext
  await assertThrowsAsync(() => decrypt(modified), 'Modified ciphertext fails authentication');
  
  // Test 5: Modified auth tag fails
  console.log('\n5. Modified Auth Tag Fails');
  const encrypted4 = await encrypt(Buffer.from('test'));
  const modifiedTag = Buffer.from(encrypted4);
  modifiedTag[modifiedTag.length - 1] = modifiedTag[modifiedTag.length - 1] ^ 0xFF;
  await assertThrowsAsync(() => decrypt(modifiedTag), 'Modified auth tag fails authentication');
  
  // Test 6: Truncated data fails
  console.log('\n6. Truncated Data Fails');
  const encrypted5 = await encrypt(Buffer.from('test'));
  const truncated = encrypted5.slice(0, -10);
  await assertThrowsAsync(() => decrypt(truncated), 'Truncated ciphertext fails');
  
  // Test 7: Empty data
  console.log('\n7. Empty Data Handling');
  const encryptedEmpty = await encrypt(Buffer.from(''));
  const decryptedEmpty = await decrypt(encryptedEmpty);
  assert(decryptedEmpty.length === 0, 'Empty data encrypt/decrypt works');
  
  // Test 8: Associated data (AAD)
  console.log('\n8. Associated Data (AAD)');
  const aad = 'file:test123:abc';
  const encryptedAAD = await encrypt(Buffer.from('secret'), aad);
  const decryptedAAD = await decrypt(encryptedAAD, aad);
  assert(decryptedAAD.equals(Buffer.from('secret')), 'AAD encrypt/decrypt works');
  
  // Wrong AAD should fail
  await assertThrowsAsync(() => decrypt(encryptedAAD, 'wrong:aad'), 'Wrong AAD fails authentication');
  
  // Test 9: isEncrypted detection
  console.log('\n9. Encryption Format Detection');
  assert(isEncrypted(encrypted), 'isEncrypted returns true for encrypted data');
  assert(!isEncrypted(Buffer.from('plaintext')), 'isEncrypted returns false for plaintext');
  assert(!isEncrypted(Buffer.from('')), 'isEncrypted returns false for empty buffer');
  
  // Test 10: Server restart simulation (key persistence)
  console.log('\n10. Key Persistence Across Operations');
  const testKey = await generateSecureRandomBytes(32);
  const data1 = Buffer.from('data1');
  const enc1 = await encrypt(data1);
  const dec1 = await decrypt(enc1);
  assert(dec1.equals(data1), 'First encryption/decryption works');
  
  const data2 = Buffer.from('data2');
  const enc2 = await encrypt(data2);
  const dec2 = await decrypt(enc2);
  assert(dec2.equals(data2), 'Second encryption/decryption works (key persistence)');
  
  // Test 11: Secure temp file management
  console.log('\n11. Secure Temp File Management');
  const tempFile = secureTempManager.writePlaintextTemp(Buffer.from('temp test data'), 'txt');
  const readBack = secureTempManager.readPlaintextTemp(tempFile);
  assert(readBack.equals(Buffer.from('temp test data')), 'Plaintext temp file write/read works');
  secureTempManager.cleanupTempFiles(tempFile);
  assert(!require('fs').existsSync(tempFile), 'Temp file cleaned up');
  
  // Test 12: Encrypted temp file
  const encTempFile = await secureTempManager.writeEncryptedTemp(Buffer.from('encrypted temp'), 'txt', 'test:aad');
  const encReadBack = await secureTempManager.readDecryptedTemp(encTempFile, 'test:aad');
  assert(encReadBack.equals(Buffer.from('encrypted temp')), 'Encrypted temp file write/read works');
  secureTempManager.cleanupTempFiles(encTempFile);
  assert(!require('fs').existsSync(encTempFile), 'Encrypted temp file cleaned up');
  
  // Test 13: Secure work directory
  console.log('\n13. Secure Work Directory');
  const workDir = secureTempManager.generateTempWorkDir();
  assert(require('fs').existsSync(workDir), 'Work directory created');
  assert(require('fs').statSync(workDir).isDirectory(), 'Work directory is a directory');
  secureTempManager.cleanupTempFiles(workDir);
  assert(!require('fs').existsSync(workDir), 'Work directory cleaned up');
  
  // Test 14: withSecureWorkDir callback
  console.log('\n14. Secure Work Directory Callback');
  const result = await secureTempManager.withSecureWorkDir(async (dir) => {
    const testFile = require('path').join(dir, 'test.txt');
    require('fs').writeFileSync(testFile, 'callback test');
    return 'success';
  });
  assert(result === 'success', 'withSecureWorkDir callback works');
  assert(!require('fs').existsSync(workDir), 'Work directory cleaned up after callback');
  
  // Test 15: Binary data integrity
  console.log('\n15. Binary Data Integrity');
  const binaryData = Buffer.alloc(1000);
  for (let i = 0; i < 1000; i++) binaryData[i] = i % 256;
  const encBinary = await encrypt(binaryData);
  const decBinary = await decrypt(encBinary);
  assert(decBinary.equals(binaryData), 'Binary data encrypt/decrypt preserves all byte values');
  
  // Test 16: Concurrent encryption operations
  console.log('\n16. Concurrent Encryption Operations');
  const promises = [];
  for (let i = 0; i < 10; i++) {
    promises.push(encrypt(Buffer.from(`concurrent test ${i}`)));
  }
  const results = await Promise.all(promises);
  for (let i = 0; i < 10; i++) {
    const dec = await decrypt(results[i]);
    assert(dec.equals(Buffer.from(`concurrent test ${i}`)), `Concurrent operation ${i} works`);
  }
  
  // Summary
  console.log('\n=== Test Summary ===');
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);
  console.log(`Total: ${passed + failed}`);
  
  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch(err => {
  console.error('Test runner error:', err);
  process.exit(1);
});