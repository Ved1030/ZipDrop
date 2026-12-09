# Direct transfer configuration

ZipDrop keeps the existing encrypted `/api/upload` workflow for batches up to and including
1,000,000,000 bytes. Larger batches use a signalling-only WebSocket session at `/ws/p2p` and
send file bytes directly between browsers over an ordered WebRTC DataChannel; the signalling
server never receives file payloads.

Set these frontend variables when the signalling endpoint is not on the API origin:

```env
NEXT_PUBLIC_P2P_SIGNALING_URL=wss://api.example.com/ws/p2p
NEXT_PUBLIC_TURN_URL=turn:turn.example.com:3478
NEXT_PUBLIC_TURN_USERNAME=zipdrop
NEXT_PUBLIC_TURN_CREDENTIAL=replace-with-a-short-lived-credential
```

The production frontend must never be built with `NEXT_PUBLIC_API_URL` pointing to
`localhost`; every sender and receiver device must use the same public API origin.
The runtime client contains a safety fallback for a checked-in development value, but
production builds should still set `NEXT_PUBLIC_API_URL=https://api.getzipdrop.com`.
The signalling registry is process-local, so run one backend instance behind the
WebSocket proxy (or add a shared signalling broker and sticky routing before scaling
to multiple backend instances).

## VPS rollout

The P2P routes are part of `backend/server.js`. On the VPS, update the source and
rebuild the existing container; do not run a second backend alongside the current one:

```bash
cd /path/to/ZipDrop
git fetch origin
git checkout cloudflare-migration
git pull --ff-only origin cloudflare-migration
docker build -t zipdrop-backend:p2p .
docker tag zipdrop-backend:p2p zipdrop-backend:v5
docker compose -f compose.yaml up -d --force-recreate backend
docker compose -f compose.yaml ps
```

Install the WebSocket locations from `nginx-zipdrop.conf` into the active
`/etc/nginx/conf.d/zipdrop.conf`, then validate and reload Nginx:

```bash
sudo nginx -t
sudo systemctl reload nginx
```

Verify the same public origin before testing two browsers:

```bash
curl -i -X POST https://api.getzipdrop.com/api/p2p/session
curl -fsS https://api.getzipdrop.com/health
```

The first command must return HTTP 201 with a four-character `code` (not Express
404). A WebSocket client connecting to `wss://api.getzipdrop.com/ws/p2p` must receive
the backend's `registered` acknowledgement after sending a `register` message. If
the API call is still 404 or the upgrade is 404, the old container/config is still
serving traffic and a browser transfer cannot work across devices.

`NEXT_PUBLIC_TURN_URL` is optional. The browser always tries the Google public STUN service
first and uses the configured TURN server as a fallback. TURN credentials should be short-lived
and scoped to the deployment. The sender heartbeat expires signalling metadata after roughly
35 seconds without a connection; closing or cancelling an active sender closes both peers.

The direct-transfer code is reserved through the same uppercase A–Z/0–9 four-character code
allocator used by server shares, but it does not create a file record or storage object.
