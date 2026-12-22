const test = require('node:test');
const assert = require('node:assert/strict');
const {resolveTarget} = require('./urlImport');

test('rejects local and credential-bearing targets', async () => {
  for (const url of ['http://127.0.0.1/', 'http://2130706433/', 'http://169.254.169.254/', 'http://10.0.0.1/', 'http://192.168.1.1/', 'http://[::1]/', 'file:///etc/passwd', 'https://user:pass@example.com/']) {
    await assert.rejects(resolveTarget(url), undefined, url);
  }
});
