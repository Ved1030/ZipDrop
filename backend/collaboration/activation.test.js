const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { enabled } = require('./workspaces');

test('production activation requires explicit acknowledgement, key and HTTPS origins', () => {
  const names = ['NODE_ENV', 'COLLABORATION_ENABLED', 'COLLABORATION_ENCRYPTED_ENABLED',
    'COLLABORATION_PRODUCTION_SERVER_READABLE_ACKNOWLEDGED', 'COLLABORATION_ALLOWED_ORIGINS', 'ENCRYPTION_MASTER_KEY'];
  const previous = Object.fromEntries(names.map(name => [name, process.env[name]]));
  try {
    Object.assign(process.env, { NODE_ENV: 'production', COLLABORATION_ENABLED: 'true',
      COLLABORATION_ENCRYPTED_ENABLED: 'false', COLLABORATION_PRODUCTION_SERVER_READABLE_ACKNOWLEDGED: 'false',
      COLLABORATION_ALLOWED_ORIGINS: 'https://www.getzipdrop.com', ENCRYPTION_MASTER_KEY: randomBytes(32).toString('base64') });
    assert.equal(enabled(), false);
    process.env.COLLABORATION_PRODUCTION_SERVER_READABLE_ACKNOWLEDGED = 'true';
    assert.equal(enabled(), true);
    process.env.COLLABORATION_ENCRYPTED_ENABLED = 'true';
    assert.equal(enabled(), false, 'encrypted mode must not fall back to the readable relay');
    process.env.COLLABORATION_ENCRYPTED_ENABLED = 'false';
    for (const origin of ['', 'http://www.getzipdrop.com', 'https://www.getzipdrop.com/path', '*']) {
      process.env.COLLABORATION_ALLOWED_ORIGINS = origin;
      assert.equal(enabled(), false);
    }
    process.env.COLLABORATION_ALLOWED_ORIGINS = 'https://www.getzipdrop.com';
    process.env.ENCRYPTION_MASTER_KEY = 'invalid';
    assert.equal(enabled(), false);
  } finally {
    for (const name of names) {
      if (previous[name] === undefined) delete process.env[name];
      else process.env[name] = previous[name];
    }
  }
});
