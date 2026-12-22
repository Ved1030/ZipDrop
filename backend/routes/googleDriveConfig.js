const express = require('express');
const { createRateLimiter, rateMiddleware, integer } = require('../services/backendSecurity');

const router = express.Router();
const configWindowMs = integer('RATE_WINDOW_MS', 60000);
const configLimiter = createRateLimiter(
  configWindowMs,
  integer('GOOGLE_DRIVE_CONFIG_RATE_LIMIT_MAX', 60),
);

function readGoogleDriveConfig(env = process.env) {
  const clientId = typeof env.GOOGLE_DRIVE_CLIENT_ID === 'string' ? env.GOOGLE_DRIVE_CLIENT_ID.trim() : '';
  const apiKey = typeof env.GOOGLE_DRIVE_API_KEY === 'string' ? env.GOOGLE_DRIVE_API_KEY.trim() : '';
  const projectNumber = typeof env.GOOGLE_DRIVE_PROJECT_NUMBER === 'string' ? env.GOOGLE_DRIVE_PROJECT_NUMBER.trim() : '';
  const enabled = Boolean(clientId && apiKey && /^\d+$/.test(projectNumber));
  return {
    enabled,
    clientId: enabled ? clientId : '',
    apiKey: enabled ? apiKey : '',
    projectNumber: enabled ? projectNumber : '',
  };
}

router.get('/', rateMiddleware(configLimiter, 'GOOGLE_DRIVE_CONFIG'), (_req, res) => {
  res.set('Cache-Control', 'no-store');
  return res.json(readGoogleDriveConfig());
});

module.exports = { router, readGoogleDriveConfig };
