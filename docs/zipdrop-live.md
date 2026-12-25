# ZipDrop Live

ZipDrop Live is an opt-in local development Word workspace. The existing private editor and four-character file sharing remain independent. PDF and image collaboration are not enabled. The legacy relay is disabled in production. It is server-readable and must not be presented as end-to-end encrypted. See [the security review](zipdrop-live-security-review.md).

## Architecture

The frontend uses the existing TipTap/ProseMirror Word schema, the TipTap Yjs binding and Yjs updates. A workspace starts from an explicit snapshot. The collaboration route uses its own document and local recovery database, never the private draft autosave path. The shared editor exports through the existing DOCX exporter. Exporting a private copy creates a new local editing session. Sharing an exported copy uses the existing sharing endpoint and produces a new code.

The isolated backend module owns workspace creation, membership, code allocation, WebSocket authorization and persistence. MongoDB collection `collaboration_workspaces` contains routing and membership metadata, revision, join policy, creation time and expiry. The filename and base64 Yjs snapshot are stored together in an AES-256-GCM payload using the existing server encryption service. Members contain UUID, assigned label, role, status, color, cursor identifier, request time and SHA-256 hash of a random 256-bit credential. Labels are unverified. Credentials are returned only to their owner and kept in a separate encrypted browser IndexedDB recovery store. They are never placed in URLs. The `collaboration_capacity` collection holds expiring slot reservations for atomic admission.

Updates are merged into the authoritative Yjs state and validated before a revision-conditional Mongo replacement with majority write concern. An acknowledgement is sent only after that write succeeds. Duplicate Yjs updates are idempotent. A periodic revision check propagates changes and revocations across instances. Local unsynced updates are stored in a separate IndexedDB database and merged after authorization on reconnect. Presence is ephemeral and is not part of the saved document.

## HTTP and WebSocket

All HTTP endpoints accept JSON and require an allowed Origin. Protected operations additionally require `Authorization: Bearer <guest credential>`.

| Endpoint | Purpose |
| --- | --- |
| POST /api/collaboration/create | Create a workspace from a bounded base64 Yjs snapshot |
| POST /api/collaboration/join | Request access with a six-digit string and random request credential |
| POST /api/collaboration/:id/status | Check the caller's request or approved membership |
| POST /api/collaboration/:id/action | Cancel, leave, approve, decline, remove, allow, disable, regenerate or end |
| WS /api/ws/collaboration | Authenticated real-time document updates and ephemeral presence |

The first WebSocket message is `{type:"auth",id,token}`. The server sends `ready` only to approved members. Clients send `update` with a UUID and base64 Yjs bytes or `presence` with relative cursor positions. The server sends `ack` after persistence, `update` to other connected members, `sync` for revision recovery, and `members`, `presence`, `ended` or `error` messages. Host actions are checked server-side.

## Lifecycle and privacy

Codes are cryptographically generated numeric strings, including leading zeroes. The code only permits requesting access. Host approval is required for document access. Requests expire after ten minutes. Regeneration invalidates the old code without removing members. Ending or expiring a workspace rejects further operations immediately. Maintenance clears the payload, releases its reservation and deletes the record, retrying failures. A TTL index provides a secondary cleanup path. The lifetime is capped at 24 hours from creation, independent of the existing file-share expiry and seven-day private draft retention.

Collaborative content is server-readable during editing. Transport protection depends on HTTPS/WSS and deployment configuration. This is not end-to-end encryption. Database journals, backups and logs can retain data beyond logical deletion. Browser recovery uses a non-extractable WebCrypto key stored in the same browser profile, which does not protect against compromised same-origin code. The original uploaded file is never overwritten.

## Configuration and operations

The checked-in `compose.yaml` exposes the backend on loopback port 5000. `nginx-zipdrop.conf` forwards `/api/` to that backend with HTTP/1.1 and upgrade headers. Its CSP permits `wss://api.getzipdrop.com`. Before enabling the feature, verify the deployed configuration matches these files and that Cloudflare permits WebSocket upgrades and the expected connection duration. No infrastructure configuration was changed.

Both `COLLABORATION_ENABLED=true` on the backend and `NEXT_PUBLIC_COLLABORATION_ENABLED=true` at frontend build time are required. Both default to off. Production additionally requires explicit acknowledgement of the server-readable relay, a valid existing encryption master key and exact HTTPS origins. Encrypted mode still fails closed. Development allows loopback origins. Configure `NEXT_PUBLIC_API_URL` to the backend origin. Cleanup continues when collaboration is disabled. See [production activation](zipdrop-live-production.md).

Optional limits are `COLLABORATION_TTL_HOURS` (default and max 24), `COLLABORATION_MAX_ROOMS` (50, max 1000), `COLLABORATION_MAX_MEMBERS` (8, max 32) and `COLLABORATION_MAX_PENDING` (12, max 50). `COLLABORATION_MAX_DOCUMENT_BYTES` defaults to 2 MiB and is capped at 8 MiB. `COLLABORATION_MAX_UPDATE_BYTES` cannot exceed the document limit. `COLLABORATION_MAX_STORAGE_MB` defaults to 256 and reserves a conservative base64 document budget plus 64 KiB per room. The effective room cap is the smaller of the configured room and storage caps. `COLLABORATION_MAX_TRAFFIC_BYTES_PER_MINUTE` defaults to 32 MiB per connection. Each room stores one encrypted Yjs snapshot rather than a separate binary source. Budget additional Mongo storage for indexes, operational overhead and expired records awaiting cleanup.

Before a release, verify Mongo index creation and majority writes, WebSocket upgrade forwarding at the API path through Docker, Nginx and Cloudflare, idle timeout behavior, TLS, origin policy, backup/retention requirements and capacity. No infrastructure changes are made here. Disable both flags and rebuild the frontend to roll back access. Retain or delete existing workspace records according to the approved retention policy.

## Limitations and future work

Only supported DOCX content is offered for collaboration. The bounded snapshot may reject documents with large embedded images or unsupported external resources. The rich-text schema and supported layout metadata are shared. Original DOCX package bytes are not retained, so unsupported package features may differ in exported documents. Review export warnings. Presence is local to a backend instance, and multi-instance presence requires a shared ephemeral transport. PDF and image editors need separate operation models before they can use the workspace transport.

## Local validation

Run `node --test collaboration/workspaces.test.js` from `backend` with `NODE_ENV=test` and a local `MONGOMS_SYSTEM_BINARY`. The test starts a temporary MongoDB instance. The browser runner `node tests/run-collaboration-local.cjs` from `frontend` starts isolated loopback services, uses a local MongoDB binary and Chrome, and exercises three separate browser contexts. Set `CHROME_PATH` and `MONGOMS_SYSTEM_BINARY` if needed. No production services are contacted.

## Local development

Set `NEXT_PUBLIC_COLLABORATION_ENABLED=true` in `frontend/.env.development.local` and point `NEXT_PUBLIC_API_URL` at `http://localhost:5000`. Set `COLLABORATION_ENABLED=true`, `PORT=5000`, `COLLABORATION_ALLOWED_ORIGINS=http://localhost:3000,http://127.0.0.1:3000`, `FRONTEND_ORIGIN=http://localhost:3000`, and `CORS_ORIGIN=http://localhost:3000` in `backend/.env.development.local`. Use `MONGO_URI=mongodb://127.0.0.1:27018/zipdrop_local` and a locally generated 32-byte base64 `ENCRYPTION_MASTER_KEY`. Keep these files untracked. Restart both services after changing flags.

Run `npm run dev` in `backend` and `frontend`. The backend development launcher starts a local MongoDB instance with data and file storage under `backend/.zipdrop-local`. It requires the cached MongoDB binary or `ZIPDROP_MONGOD_BINARY` pointing to an installed `mongod`. It never downloads a binary or connects to a remote database. The production `start` command remains unchanged.

For a browser verification against those ports, run `node tests/collaboration-browser.cjs --focused-local` from `frontend` with `COLLAB_TEST_FRONTEND=http://localhost:3000` and `COLLAB_TEST_BACKEND=http://localhost:5000`. Set `CHROME_PATH` if Chrome is installed elsewhere. The full isolated test remains available separately.

## Validation notes

The shared editor offers DOCX, text and HTML downloads locally. PDF, DOC, ODT and RTF exports use the existing document conversion service after the user chooses Download. The DOCX export can report unsupported original package features.

The bounded local integration test uses real MongoDB and WebSockets. It covers concurrent edits, duplicate updates, rejected requests, cross-room authorization, service recreation against the same database, revocation and concurrent capacity admission. A small run used approximately 593 ms of Node CPU and increased Node RSS by 16,367,616 bytes. The logical workspace collection grew by 1,363 bytes with five test WebSocket peers. These are local test observations, not production capacity estimates.

The Chrome test uses three isolated contexts and a real DOCX. It checks shared editing, formatting, an independent private copy and its draft recovery, reconnect, refresh, a persistent-profile Chrome restart and downloaded document contents. One local run observed 412 ms from an edit to the other browser. The test runner uses the checked-in Inter font in place of fetching Google Fonts, and blocks external browser requests. Screenshots are written to `tmp-test/collaboration`.

