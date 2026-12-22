const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const http = require('node:http');
const { router, readGoogleDriveConfig } = require('./googleDriveConfig');

function withGoogleEnv(values, fn) {
  const previous = {
    GOOGLE_DRIVE_CLIENT_ID: process.env.GOOGLE_DRIVE_CLIENT_ID,
    GOOGLE_DRIVE_API_KEY: process.env.GOOGLE_DRIVE_API_KEY,
    GOOGLE_DRIVE_PROJECT_NUMBER: process.env.GOOGLE_DRIVE_PROJECT_NUMBER,
  };
  Object.assign(process.env, values);
  return Promise.resolve(fn()).finally(() => {
    for (const key of Object.keys(previous)) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  });
}

test('returns a disabled config without complete backend values', () => {
  const config = readGoogleDriveConfig({
    GOOGLE_DRIVE_CLIENT_ID: '',
    GOOGLE_DRIVE_API_KEY: 'key',
    GOOGLE_DRIVE_PROJECT_NUMBER: '123',
  });
  assert.deepEqual(config, { enabled: false, clientId: '', apiKey: '', projectNumber: '' });
});

test('exposes only the permitted public config through the endpoint', async () => {
  await withGoogleEnv({
    GOOGLE_DRIVE_CLIENT_ID: 'client-id',
    GOOGLE_DRIVE_API_KEY: 'api-key',
    GOOGLE_DRIVE_PROJECT_NUMBER: '852395423724',
    GOOGLE_DRIVE_CLIENT_SECRET: 'must-not-be-returned',
  }, async () => {
    const app = express();
    app.use('/api/config/google-drive', router);
    const server = http.createServer(app);
    await new Promise(resolve => server.listen(0, resolve));
    try {
      const response = await fetch(`http://127.0.0.1:${server.address().port}/api/config/google-drive`);
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), {
        enabled: true,
        clientId: 'client-id',
        apiKey: 'api-key',
        projectNumber: '852395423724',
      });
    } finally {
      await new Promise(resolve => server.close(resolve));
    }
  });
});
