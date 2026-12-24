# Final production readiness audit

## Scope and decision

Read-only production inspection and local verification on `codex/download-reliability`. No production deployment, restart, configuration change, database or storage operation was performed. No commits or pushes were made.

**Release is blocked pending authorized host inspection.** The public endpoints cannot establish storage headroom, effective proxy behavior or runtime settings. The existing local SSH key was rejected for the attempted account on the trusted host matching the API DNS record. No alternate account was guessed. An operator must provide an authorized read-only session or the sanitized results below.

## Readiness

| Check | Verified result | Evidence | Status | Blocks release |
| --- | --- | --- | --- | --- |
| Storage capacity | Live disk, quota, mount permissions and usage unknown | No authorized host session | NOT VERIFIED | Yes |
| Temporary headroom | Up to roughly 5 GB extra at source default five active 1 GB downloads, plus other operations and reserve | Source `localStorage.js` and verified-download lifecycle; live free space unknown | NOT VERIFIED | Yes |
| Runtime configuration | Public health reports Node v22.24.0 on Linux, no commit; uptime about 145,569 s, RSS 276,967,424 bytes at observation | Public `/health`; no download counters in `/health/concurrency` | NOT VERIFIED | Yes |
| Backend image and replicas | Image ID, version, replica count, restart count, CPU/memory limits unknown | Checked-in Compose specifies one named container, 3 CPUs and 5 GiB memory, not proof of live settings | NOT VERIFIED | Yes |
| Proxy configuration | API response advertised nginx/1.20.1 with no CF-Ray; effective forwarding and trusted CIDRs unknown | Public API health response, source `backendSecurity.js`, checked-in Nginx example | NOT VERIFIED | Yes |
| Timeout compatibility | Example Nginx uses 60 s connect, 3,600 s read/send, buffering off and 1,200M request limit. Live upstream and CDN settings unknown | `nginx-zipdrop.conf` only | NOT VERIFIED | Yes |
| Backend tests | 52 other tests passed; 1,000-recipient test passed separately, with all SHA-256 checks and five slots recovered | Local isolated processes; combined run had one timeout under concurrent build load, then isolated rerun passed | PASS | No |
| Maximum file | 1,000,000,000-byte encrypted chunked upload and streamed download matched SHA-256; zero partial files remained | Local synthetic transfer test | PASS | No |
| Website | Type-check, Next production build and OpenNext Cloudflare build passed; local website and extension exchanged codes | Local builds and Chromium integration | PASS | No |
| Extension | Type-check, lint, 17 tests and production build passed; 11 generated JS/JSON/HTML files had zero test flag or test endpoint matches | Local WXT build and artifact scan | PASS | No |
| Changed-file lint | No errors; seven existing warnings in frontend `utils/api.ts`. Backend uses a focused ESLint rule set because it has no configured lint script | Targeted ESLint on changed frontend, extension and backend files | PASS | No |
| Global website lint | 127 existing errors and 4,905 warnings in the full run | `npm run lint`; mostly unrelated files | FAIL | Yes if the release gate requires global lint; confirm gate policy |
| Release artifacts | Frontend/extension scans found no test endpoint, test flag or literal master-key pattern. Backend image was not built or scanned because Docker is unavailable locally | Scoped source and output scans; `backend/.dockerignore` excludes environment files | NOT VERIFIED | Yes |
| Pipeline | No GitHub deployment workflow found in the repository. Compose and OpenNext scripts exist. Changes include untracked files and are not committed | Git status, `compose.yaml`, `frontend/package.json`, `wrangler.jsonc` | NOT VERIFIED | Yes |
| Rollback | Procedure prepared; previous image ID, Worker version and extension release package not confirmed | Commands below; no live rollback executed | NOT VERIFIED | Yes |

## Runtime settings

No effective production values were available. The following are **new branch source defaults**, not verified production values.

| Setting | Source default |
| --- | --- |
| MAX_CONCURRENT_DOWNLOADS | 5 |
| DOWNLOAD_QUEUE_CAPACITY | 100 |
| DOWNLOAD_QUEUE_WAIT_MS | 15000 |
| DOWNLOAD_PER_CLIENT_CONCURRENCY | max(1, active limit minus 1) |
| DOWNLOAD_PREPARE_TIMEOUT_MS | 300000 |
| DOWNLOAD_TIMEOUT | 3600000, inactivity |
| DOWNLOAD_MAX_DURATION_MS | 0, no overall deadline |
| TRUSTED_PROXY_CIDRS | empty unless configured |

The public concurrency response lacked the new download fields. It does not establish which code or configuration is running. The public API response had no CF-Ray, while the website response did. This suggests different ingress paths; it does not prove the API has no upstream intermediary.

## Required operator inspection

Run only in an authorized session. These commands read metadata and do not restart services. Keep results within the operations team. Do not print full container environments or full Nginx configuration.

```bash
docker ps --filter label=com.docker.compose.service=backend \
  --format '{{.ID}} {{.Image}} {{.Status}}'
docker inspect --format '{{.Image}} {{.State.StartedAt}} {{.RestartCount}} {{.HostConfig.NanoCpus}} {{.HostConfig.Memory}}' zipdrop-backend
docker stats --no-stream --format '{{.Name}} {{.CPUPerc}} {{.MemUsage}} {{.PIDs}}' zipdrop-backend
docker inspect --format '{{range .Mounts}}{{if eq .Destination "/var/lib/zipdrop/storage"}}{{.Source}} {{.Destination}} {{.RW}}{{end}}{{end}}' zipdrop-backend
docker exec zipdrop-backend sh -c 'p="${STORAGE_ROOT:-/var/lib/zipdrop/storage}"; df -B1 "$p"; stat -c "%a %u:%g %n" "$p" "$p/partial"; test -w "$p/partial" && echo partial-writable || echo partial-not-writable'
docker exec zipdrop-backend node -e '
for (const k of ["MAX_CONCURRENT_DOWNLOADS","DOWNLOAD_QUEUE_CAPACITY","DOWNLOAD_QUEUE_WAIT_MS","DOWNLOAD_PER_CLIENT_CONCURRENCY","DOWNLOAD_PREPARE_TIMEOUT_MS","DOWNLOAD_TIMEOUT","DOWNLOAD_MAX_DURATION_MS","STORAGE_QUOTA","MIN_FREE_DISK_BYTES"]) {
  const v=process.env[k]; console.log(k, v===undefined?"unset":/^\d+$/.test(v)?v:"set-non-numeric");
}
console.log("TRUSTED_PROXY_CIDRS", process.env.TRUSTED_PROXY_CIDRS?.trim()?"set":"unset");
'
```

Confirm the configured storage root if it differs from the example mount, the actual container user and permissions, quota-accounted usage and reservations using existing operational metrics. Check free space after allowing for other uploads and processing. Source defaults are a 100 GB quota and a 20 GB minimum free-disk reserve. The quota must also accommodate temporary plaintext. Do not create test files in production.

For Nginx, inspect only the relevant API server block privately. A filtered read-only view can help:

```bash
sudo -n nginx -T 2>&1 | grep -E '^[[:space:]]*(proxy_(connect|read|send)_timeout|proxy_buffering|proxy_request_buffering|client_max_body_size|real_ip_header|set_real_ip_from|proxy_set_header[[:space:]]+X-Forwarded-For)[[:space:]]'
```

Check the immediate socket peer from the backend network and compare it to the effective trusted CIDRs. Verify the API's DNS/CDN configuration in the authorized provider console. Do not rely on a client-supplied forwarding header.

The backend rejects comma-separated forwarded addresses from a trusted peer. The checked-in Nginx example appends `X-Forwarded-For`, so an upstream chain could be rejected. With no trusted proxy, all users may share the proxy's allowance. If live inspection confirms a mismatch, propose a separate reviewed change that overwrites the forwarded header with the validated client address and trusts only the actual immediate proxy. If a CDN is present, first validate its source ranges and origin protection before using its client-address header. Broad trust permits IP spoofing. No such change was made.

Check effective upstream and CDN idle deadlines against queue wait and preparation time. Encrypted downloads verify the entire file before response bytes are sent. A slow preparation can exceed an intermediary's response-header timeout even when the Node preparation deadline has not expired.

## Release procedure — commands for later approval only

These commands are **not executed**. First close the gates above, confirm the approved source includes every currently untracked implementation file, and record the currently running image ID and Worker version. Do not deploy an uncommitted working tree or a test extension build. Set the variables below to the actual approved paths and identifiers. Confirm the Compose project name from the running container's labels.

```bash
# On the authorized release host, after approval and staging the reviewed source
: "${RELEASE_DIR:?approved checkout required}" "${DEPLOY_DIR:?existing Compose directory required}" "${COMPOSE_PROJECT:?existing project required}" "${RELEASE_TAG:?unique tag required}"
OLD_IMAGE_ID=$(docker inspect --format '{{.Image}}' zipdrop-backend)
ROLLBACK_IMAGE="zipdrop-backend:rollback-$RELEASE_TAG"
NEW_IMAGE="zipdrop-backend:release-$RELEASE_TAG"
docker image tag "$OLD_IMAGE_ID" "$ROLLBACK_IMAGE"
docker build -t "$NEW_IMAGE" "$RELEASE_DIR/backend"
# Scan the built image for secrets and verify the reviewed version before continuing.
# After draining active downloads where possible:
docker image tag "$NEW_IMAGE" zipdrop-backend:v5
docker compose -p "$COMPOSE_PROJECT" -f "$DEPLOY_DIR/compose.yaml" up -d --no-deps --force-recreate backend
docker compose -p "$COMPOSE_PROJECT" -f "$DEPLOY_DIR/compose.yaml" ps
curl -fsS https://api.getzipdrop.com/health
```

For the configured Cloudflare frontend, record the current Worker version before the approved release. Confirm that this is the actual production deployment target.

```bash
cd "$RELEASE_DIR/frontend"
npm run cf:build
npx --no-install wrangler versions list
# After approval, with the verified production build and account
npm run cf:deploy
cd "$RELEASE_DIR/extension"
npm run build
npm run zip
# Submit the reviewed production package through the existing extension release channel.
```

Use a small authorized synthetic smoke test after release. Monitor active/queued slots, capacity rejections, timeouts, cleanup failures, CPU, memory, disk and proxy errors. Do not load test production.

## Rollback procedure — commands for later approval only

Use the recorded image tag and Worker version. Preserve the storage mount, database and encryption keys. Rollback can interrupt active downloads; drain where possible. No database migration is required by this branch.

```bash
: "${ROLLBACK_IMAGE:?recorded previous image tag required}" "${COMPOSE_PROJECT:?required}" "${DEPLOY_DIR:?required}"
docker image tag "$ROLLBACK_IMAGE" zipdrop-backend:v5
docker compose -p "$COMPOSE_PROJECT" -f "$DEPLOY_DIR/compose.yaml" up -d --no-deps --force-recreate backend
docker compose -p "$COMPOSE_PROJECT" -f "$DEPLOY_DIR/compose.yaml" ps
curl -fsS https://api.getzipdrop.com/health
cd "$RELEASE_DIR/frontend"
npx --no-install wrangler rollback "$PREVIOUS_WORKER_VERSION"
```

Confirm the prior extension package and store rollback or replacement procedure with the publisher. Store review may delay replacement. Verify health and a synthetic share after rollback.
