# Files to Commit for VPS Staging

## Core Application Changes

### Backend
- `backend/server.js` - MongoDB fallback blocked in production; cleanup fixes; memory store improvements
- `backend/services/aad.js` - Added `textAadCandidatesForIds` for text sharing compatibility
- `backend/services/localStorage.js` - Durable reservations with journal persistence; restart recovery; quota lock
- `backend/services/streamingUpload.js` - Worst-case quota reservation upfront; removed per-chunk reservation

### Frontend
- `frontend/components/FileUpload.tsx` - Button label "Upload & Share" (was "Upload Files")
- `frontend/components/ZDReceivedFileCard.tsx` - Forward popover now functional (uploads file via /resend)
- `frontend/components/SiteFooter.tsx` - Unique keys for link lists (hydration fix #418, #423)
- `frontend/components/seo/ProcessedFileShareCta.tsx` - Fixed API URL regex escaping

### Dependencies
- `package.json` - Root: added adm-zip for test scripts
- `frontend/package.json` - Added adm-zip for ZIP verification tests
- `package-lock.json` / `frontend/package-lock.json` - Updated lockfiles

### Configuration & Documentation
- `NGINX_1GB_UPLOAD_CONFIG.md` - Nginx config for exact 1 GB multipart streaming
- `scripts/vps-integration-lib.js` - Shared library for VPS integration tests
- `scripts/vps-integration-tests.js` - 11 test scenarios for VPS validation
- `scripts/vps-integration.js` - Test runner with Docker launch, production URL refusal

## Files NOT to Commit (Test Artifacts / Local Only)
- `FINAL_VERIFICATION_REPORT.md` - Local test report (regenerate on VPS)
- `tmp-test/` - Entire test storage directory
- `verify-*.js` - Local verification scripts
- `frontend/test-results/` - Playwright artifacts
- `frontend/tests/` - Playwright test specs (run on VPS if needed)
- `docs/VPS_INTEGRATION.md` - Documentation (optional)

## Production Environment Variables (Not in Git)
```
NODE_ENV=production
PORT=5000
MONGO_URI=mongodb://...
ENCRYPTION_MASTER_KEY=<production 32-byte base64 key>
STORAGE_ROOT=/var/lib/zipdrop/storage
MAX_FILE_SIZE=1000000000
STORAGE_QUOTA=100000000000
MAX_CONCURRENT_UPLOADS=3
MAX_CONCURRENT_DOWNLOADS=5
MAX_CONCURRENT_PROCESSING_JOBS=2
CLEANUP_INTERVAL=30000
PARTIAL_UPLOAD_MAX_AGE=3600000
MIN_FREE_DISK_BYTES=20000000000
SHARE_EXPIRY_MS=900000
CODE_ACCESS_PER_IP_LIMIT=24
CODE_ACCESS_GLOBAL_LIMIT=240
RECEIVE_RATE_LIMIT_MAX_REQUESTS=10
DOWNLOAD_RATE_LIMIT_MAX_REQUESTS=20
```

## Production Rate Limits (Secure Defaults)
- Code access: 24/min/IP, 240/min global
- Receive (brute force): 10/min/IP, 15-min block
- Download: 20/min/IP, 15-min block
- Upload: Handled by concurrency slots (3)

## CLEANUP_INTERVAL Compatibility
- Code reads: `process.env.CLEANUP_INTERVAL || process.env.CLEANUP_INTERVAL_MS || '30000'`
- Supports both `CLEANUP_INTERVAL=30000` (existing) and `CLEANUP_INTERVAL_MS=30000`
- No migration needed - backward compatible

## Encryption Compatibility
- Existing records use AAD version 1 (FILE_AAD_VERSION = 1)
- New records use same version
- `textAadCandidatesForIds` and `fileContentAadCandidatesForIds` try both `internal_id` and `file_id`
- Legacy E2EE records (version 2) remain on their original retrieval path
- No decryption secrets, QR codes, or E2EE badges in code-only flow

## MongoDB Fallback Blocked in Production
```javascript
const isProduction = process.env.NODE_ENV === 'production';
if (isProduction) {
  console.error("MongoDB query failed in production — refusing to fall back to in-memory store");
  throw err;
}
```
- In production, any MongoDB failure throws immediately
- No silent fallback to in-memory store

## Staging Test Commands (Run on VPS)

### 1. Quick API Health Check
```bash
curl -s https://staging-api.getzipdrop.com/health
```

### 2. Run VPS Integration Tests (Auto-provisions Docker)
```bash
cd /opt/zipdrop
node scripts/vps-integration.js --launch --port 18080
```

### 3. Run Specific Tests Only
```bash
# 1 GB upload/download (requires loopback throughput)
node scripts/vps-integration.js --launch --test exact-1gb

# Concurrency enforcement
node scripts/vps-integration.js --launch --test upload-concurrency,download-concurrency,processing-concurrency

# Quota & disk space
node scripts/vps-integration.js --launch --test quota,min-free-disk

# Expiry & cleanup
node scripts/vps-integration.js --launch --test expiry-deletion,interrupted-upload

# Restart recovery (requires --restart-container)
node scripts/vps-integration.js --launch --test restart-recovery --restart-container zipdrop-it-xxxx-main

# Encryption tampering (requires storage dir)
node scripts/vps-integration.js --launch --test encryption-tamper --storage-dir /var/lib/zipdrop/storage
```

### 4. Run Against Existing Staging (No Docker)
```bash
# Set environment variables
export API_URL=https://staging-api.getzipdrop.com
export STORAGE_DIR=/var/lib/zipdrop/storage
export ALLOW_PRODUCTION=1  # Only for authorized staging!

node scripts/vps-integration.js --test zip-integrity,upload-concurrency,download-concurrency,rate-limit
```

### 5. Verify 1 GB Upload Manually
```bash
# Generate 1 GB test file
dd if=/dev/urandom of=/tmp/1gb.bin bs=1M count=1000

# Upload via multipart
curl -X POST -F "files=@/tmp/1gb.bin" https://staging-api.getzipdrop.com/api/upload

# Download and verify SHA-256
curl -o /tmp/1gb-download.bin "https://staging-api.getzipdrop.com/api/download/<CODE>/0"
sha256sum /tmp/1gb.bin /tmp/1gb-download.bin
```

### 6. Test Nginx Config
```bash
# Test config syntax
nginx -t

# Reload
systemctl reload nginx

# Verify 1 GB upload works
# (Check /var/log/nginx/error.log for "client intended to send too large body" if misconfigured)
```

## Verification Checklist Before Push
- [ ] All core API tests pass locally (22/22)
- [ ] No production credentials in any file
- [ ] Synthetic test key never used in production config
- [ ] vps-integration-tests.js refuses production URLs by default
- [ ] Disk quota tests use small isolated limits (not filling VPS disk)
- [ ] Concurrency tests exceed limits: 4th upload, 6th download, 3rd processing
- [ ] Forward functionality tested end-to-end
- [ ] Production rate limits secure (24/min IP, 10/min receive, 20/min download)
- [ ] Nginx config scoped to /api/upload only (1g, buffering off)
- [ ] CLEANUP_INTERVAL=30000 compatible
- [ ] Existing encrypted records compatible
- [ ] MongoDB failures don't silently fall back in production
- [ ] All runtime deps in package.json