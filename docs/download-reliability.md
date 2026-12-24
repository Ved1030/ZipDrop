# Download reliability

## Findings and changes

The original individual and E2EE handlers acquired a global slot before validation and returned early for missing or invalid records without releasing it. A local reproduction of the original individual handler left five slots occupied after five missing-share responses; the next request received 429. The ZIP handler already had a finally block, but shared cancellation and preparation cleanup needed stronger coordination. These are source and local reproduction findings.

The new shared lifecycle validates code syntax before admission, registers disconnect handling before asynchronous work, and releases an idempotent lease in finally after work and cleanup settle. Individual, E2EE and ZIP routes share this lifecycle. Preparation uses an abort signal for decryption pipelines; streaming uses backpressure and abortable pipelines. Verified plaintext is written to a quota-reserved temporary file and removed after use or failure. Authentication completes before plaintext is served.

Valid shares are read without consuming the code or decrementing an allowance. Existing expiry, owner deletion, access checks and encryption remain in effect. Successful ZIP downloads still update the existing count for reporting only. No lifetime recipient cap was added.

## Admission and settings

The in-process queue is bounded and rotates among eligible client IPs. One client cannot occupy all active slots by default when the active limit exceeds one. Clients behind a shared NAT share this allowance. Existing rate limits remain in place. Queue saturation or expiry returns 503 with code `DOWNLOAD_CONCURRENCY_LIMIT` and Retry-After; client rate limiting remains separate. Website fetch-based downloads retry this response at most twice before consuming bytes. Native website downloads retain their browser behavior. The extension retries at most twice for Chrome's generic zero-byte `SERVER_FAILED` state. Chrome's downloads API does not expose the HTTP status or Retry-After, so other server failures with that same state may also be retried. Partial downloads, user cancellations and missing files are never automatically retried.

Source defaults, not verified production settings

| Setting | Default | Purpose |
| --- | --- | --- |
| MAX_CONCURRENT_DOWNLOADS | 5 | Existing active limit |
| DOWNLOAD_QUEUE_CAPACITY | 100 | Maximum waiting requests |
| DOWNLOAD_QUEUE_WAIT_MS | 15000 | Maximum queue wait |
| DOWNLOAD_PER_CLIENT_CONCURRENCY | max(1, active limit − 1) | Per-IP active limit |
| DOWNLOAD_PREPARE_TIMEOUT_MS | 300000 | Preparation deadline |
| DOWNLOAD_TIMEOUT | 3600000 | Transfer inactivity deadline in milliseconds, refreshed on output |
| DOWNLOAD_MAX_DURATION_MS | 0 | Optional overall deadline, disabled by default |

HEAD uses a separate bounded metadata gate. Byte ranges are supported for directly readable plaintext and E2EE ciphertext. Authenticated server-encrypted downloads ignore Range and return a full verified response with Accept-Ranges: none. ZIP is generated as a stream and does not offer ranges. The metadata gate is separate from streaming capacity.

Periodic aggregate logs record active and queued counts, available capacity, outcomes, bytes, admitted wait time, elapsed duration, release reasons, rejections and cleanup failures. The existing concurrency health endpoint also reports current download capacity. Metrics are process-local and reset on restart. Transfer byte counts measure bytes passing through the response pipeline.

## Local verification

The isolated HTTP integration test uses generated data, a temporary storage directory, a synthetic encryption key and the local in-memory metadata fallback. It verifies full-file SHA-256, ZIP content, E2EE ciphertext, HEAD, invalid requests, encrypted range behavior and idle counters. Separate HTTP and unit tests cover plaintext ranges, expiry, cancellation during preparation and streaming, queue fairness, saturation, timeout, cleanup and idempotent release.

A local run delivered 1,000 logical downloads of the same 64 KiB file using three concurrent clients. All checksums matched. Transfer time was 88.303 seconds, 65,536,000 bytes total, approximately 742,172 bytes/second. The final active and queued counts were zero and all five slots were available. Sampled peak backend working set was 166,105,088 bytes, peak Windows handles 269, and sampled backend CPU time 236.875 seconds since process start. Harness CPU time was 3.453 seconds. Nine resource samples were collected. Windows handles are not file descriptors; Linux runs additionally sample /proc file descriptors. These figures include preparation overhead and are not a production capacity estimate.

The backend regression suite and frontend type check and production build were run locally. Repository-wide frontend lint reports existing errors in unrelated files, including tmp-test scripts. Targeted lint on the changed frontend files reported no errors.

## Nginx feasibility

The checked-in Compose configuration mounts the storage directory into the backend container. The checked-in Nginx configuration proxies requests. The repository does not establish the live host's mounts, permissions or active Nginx configuration.

An internal X-Accel-Redirect can serve directly readable files only after Node authorization, using an internal-only location and a path derived from validated storage keys. The Nginx worker would need read access to the same storage path. Server-encrypted shares require authenticated decryption first, so redirecting to stored ciphertext would break downloads and serving unverified plaintext would weaken integrity. Redirecting verified temporary files also requires a protected shared mount, coordinated cleanup after Nginx finishes, transfer accounting and capacity leases across both processes. E2EE ciphertext and dynamic ZIPs have distinct handling. This change retains Node streaming. No Nginx configuration is deployed or changed.

## Limitations and operations

This is a single-process admission mechanism. Multiple backend replicas would each have their own limit and queue. The local load test does not establish production throughput or support for 100,000 simultaneous connections. Existing rate limits, disk space, decryption CPU, per-download verified temporary copies and storage I/O can constrain throughput. Upload processing, chunk handling and P2P capacity remain separate bottlenecks and were left unchanged. See [the pre-release checklist](download-release-checklist.md) for subsequent browser testing and outstanding production checks.

For a reviewed release, build and deploy the backend and website through the existing release process. No database migration or required environment change is introduced. Before rollout, check available temporary disk space, proxy idle timeouts, and effective concurrency settings. Monitor queue depth, timeouts, cleanup failures and free space. Roll back to the previous backend image and website build if needed. Drain active downloads before replacing a process where possible. Keep existing storage and database contents intact.

No production deployment, VPS restart, live configuration change, production load test or production data modification was performed.
