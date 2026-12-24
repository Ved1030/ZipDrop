# Download reliability release review

## Decision

Local verification passed. A controlled release is conditional on the production checks below. No production deployment or restart was performed.

## Verified locally

- Chromium with the unpacked test extension received HTTP 503 as `SERVER_FAILED` with zero bytes and HTTP 404 as `SERVER_BAD_CONTENT`. Two capacity failures were followed by a successful bounded retry with matching bytes. The native browser link made a request without an application-managed retry.
- Chrome does not expose HTTP status or Retry-After through the downloads API. The extension retries generic zero-byte server failures twice at most, with a delay and jitter. It does not retry partial downloads or cancellations. The native browser's direct download remains subject to browser behavior and may require a manual retry.
- The built Next.js website and unpacked Chromium extension exchanged share codes in both directions against an isolated local backend. Native browser and extension downloads matched the source bytes.
- A 96 MiB synthetic file was uploaded in chunks, encrypted by the server, streamed back, and verified by SHA-256. Temporary partial storage was empty afterward. Real expiration and deletion were also checked in isolated storage.
- HTTP and unit tests cover queue saturation, expiry, disconnect, shared-IP limits, fairness, timeout, range handling and eventual slot recovery. The earlier 1,000-recipient test is described in [the implementation report](download-reliability.md).
- Extension type check, lint, 17 tests and production build passed. Website type check, targeted lint and production build passed. Repository-wide website lint still reports 127 existing errors and 4,905 warnings, mainly in unrelated files. Backend regression tests passed locally.

The browser test build points only to a disposable localhost server. Rebuild without `ZIPDROP_TEST_BUILD` for release. No production file transfers were tested.

To repeat the browser checks, build the extension with `ZIPDROP_TEST_BUILD=1`, then run `node scripts/download-browser-test.mjs` and `node scripts/transfer-compat-test.mjs` from `extension/`. Set `CHROME_PATH` to an installed Chromium executable supporting unpacked extensions. Set `ZIPDROP_WEBSITE_UI_TEST=1` for the full website UI test after building the website. The latter test starts a disposable backend on port 18765 and, when enabled, the website on 18766. External browser requests are blocked during the website test. Rebuild normally afterward.

## Production read-only review

One GET to the public concurrency health endpoint succeeded. Its response did not include the new downloads counters, so it does not establish the deployed download limit, available disk, effective environment variables or proxy timeouts. No host, container, database or proxy access was supplied for independent inspection.

Before approval, an operator should inspect the running configuration without publishing secrets.

1. Confirm the deployed backend version, replica count and effective download settings. Keep the existing active limit. Compare the intended queue, preparation and inactivity settings against the source defaults in the implementation report.
2. Check free space and quota on the actual storage mount. Each active server-encrypted download may need a temporary plaintext copy as large as the file. At the default five slots and 1 GB maximum, budget up to roughly 5 GB of additional temporary data, alongside stored files and the configured free-space reserve. Actual concurrent use can be lower.
3. Inspect the effective proxy configuration and upstream idle timeouts. The repository Nginx example uses 3,600-second read/send timeouts and disables download buffering. This is a source configuration, not a verified live setting. Check CDN timeouts separately, especially during the period before response headers are sent.
4. Verify trusted-proxy handling with real forwarded headers. The backend accepts a single IP from a trusted proxy; the checked-in Nginx example appends to X-Forwarded-For. A chain can be rejected when trusted, while an untrusted proxy can make all visitors share one IP allowance. Confirm the live arrangement preserves validated client identity before release. Do not change proxy settings as part of this verification.
5. Confirm sufficient disk and CPU headroom for verified decryption, and verify the production MongoDB connection and cancellation behavior in an authorized staging environment. Record results without exposing credentials or filenames.

These checks are release gates. Production capacity and timeout compatibility remain unverified until an operator supplies the effective settings.

## Controlled release procedure

1. Review the branch diff, regression results and outstanding gates. Capture the previous backend image, website build and extension package versions for rollback. Obtain release approval.
2. Build the backend image and website using the existing release pipeline. Build the extension without the test flag. No database migration or new environment value is required by this change.
3. In the approved release window, deploy the backend using the established procedure and confirm health and idle download counters. Then release the website. Distribute the updated extension through its normal review channel. Older clients can still use the download endpoints; their native downloads may need manual retries.
4. Use an authorized synthetic share for a small smoke test in both website and extension directions. Check encrypted file integrity, expiry and deletion. Do not load test production.

## Monitoring

- Watch active, queued and available slots, rejection rate, cancellation and timeout counts, and cleanup failures.
- Watch storage free space, quota, temporary file growth, CPU, memory, proxy errors and response latency.
- Investigate sustained queue growth, unexpected 400/429/503 rates, or slots that do not return to idle. Avoid logging codes, filenames or credentials.

## Rollback

Stop the rollout if smoke tests or monitoring fail. Restore the previous backend image and website build through the existing release process, and withdraw the extension release if necessary. Drain active downloads where possible before replacing the backend. Preserve the storage mount and database; do not delete user files or alter encryption keys. Confirm health and test a synthetic share after rollback.

No production configuration, services, limits, storage or Cloudflare settings were changed during this review.
