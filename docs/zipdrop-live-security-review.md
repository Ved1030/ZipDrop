# ZipDrop Live security review

## Current implementation

The local relay is **server-readable**. Create and WebSocket messages contain base64 Yjs updates and cursor positions. Base64 provides no confidentiality. TLS protects transport only. The MongoDB snapshot and filename are now encrypted with the existing server-managed AES-256-GCM service, with workspace ID as associated data. The server can decrypt and modify document content. This is encryption at rest, not end-to-end encryption. Active legacy snapshots are migrated on access or during bounded maintenance batches.

The six-digit code permits a pending request only. Status responses omit content for pending and declined members, and WebSocket authentication and updates require approved membership. The host must explicitly approve each request. Disabling new requests leaves approved members authorized.

Workspaces expire at their original absolute deadline, capped at 24 hours. Access is denied at expiry even if cleanup is delayed. Maintenance removes payloads and membership data, releases reservations and retries incomplete cleanup. A TTL index is a secondary cleanup mechanism. No collaborative asset files are separately created. Database journals, backups, logs and previously authorized client copies may outlive logical deletion. Operators must manage their retention separately.

Browser recovery records are encrypted with a non-extractable WebCrypto key stored in a separate IndexedDB object store. This protects against casual plaintext record inspection. Same-origin code and a compromised browser profile can still use the key. Local recovery cannot authorize a server connection. Private drafts retain their separate seven-day policy.

The legacy relay is disabled in production by default. A separate explicit server-readable acknowledgement permits production activation only with a valid storage key and HTTPS origins. The relay is still rejected when `COLLABORATION_ENCRYPTED_ENABLED=true`. The frontend similarly requires a production acknowledgement and hides the entry point when `NEXT_PUBLIC_COLLABORATION_ENCRYPTED_ENABLED=true`. These encrypted-mode flags **do not enable encryption**. No encrypted transport is implemented. Production activation requires an explicit security decision beyond local UI tests.

## Protocol assessment

The recommended candidate is MLS, specified by [RFC 9420](https://www.rfc-editor.org/rfc/rfc9420.html), using a maintained [OpenMLS](https://openmls.tech/) build compiled to WebAssembly. The project reports an independent library audit in its [release notes](https://blog.openmls.tech/posts/). That audit does not cover ZipDrop's application, browser bindings or integration. Review the exact pinned version and cryptographic provider before adoption. The TypeScript alternative [ts-mls](https://github.com/LukaJCB/ts-mls#-security-disclaimer) states it has not undergone a formal security audit, so it is not selected for production.

## Proposed trust model and integration

This is a design for review, not a deployed protocol. Use MLS's authenticated group operations and key schedule directly. Generate client identities and KeyPackages locally. The six-digit code locates a workspace and permits a request only. Authenticate the host and the joining client's key fingerprints through an independent comparison channel before the host approves. A malicious relay can substitute keys without this verification. Anonymous display labels are not identities or credentials. A web origin serving malicious JavaScript can compromise the client, and an authorized participant can retain or disclose plaintext.

After approval, the host commits the verified KeyPackage to the MLS group and delivers the MLS Welcome to that specific client. Encrypt Yjs updates, document metadata, embedded assets and awareness payloads as MLS application messages. The relay stores opaque messages and encrypted snapshots. Keep routing IDs, message sizes, timing, membership and expiry visible only as needed. Use MLS epoch transitions for removal and reject old-epoch writes once removal is committed. Require a fresh verified commit before sending further updates; a removed client may retain earlier content.

Use authenticated MLS message processing, epoch and generation checks, and application update IDs for duplicate delivery. Persist ciphertext durably before acknowledging it. Bound queues, message sizes and storage. Clients validate the decrypted ProseMirror schema and document limits before applying updates. Snapshot compaction must be authenticated by an authorized client and tied to the epoch and covered log position. The relay cannot validate plaintext structure. Offline clients must obtain and verify missing commits before resuming writes.

Keep MLS state and recovery material separate from private drafts. Protect local state with an appropriate platform-backed key where available, and explicitly document browser storage and script-origin limitations. Never send usable keys to the relay. Clearing browser storage can make recovery impossible; rejoining requires a new approved KeyPackage. Never silently use the legacy relay when encrypted mode is requested. Local DOCX, text and HTML exports can run in the browser. Other conversion and sharing operations require explicit consent before sending content outside the workspace.

## Release gates

Implement and review the OpenMLS browser binding, credential verification UX, membership/epoch state machine, encrypted snapshot and recovery protocol, and migration behavior. Have an independent cryptographic reviewer assess the complete design and implementation. Test real database and wire captures for plaintext and key leakage, malicious key substitution, tampering, replay, stale epochs, removal and rekeying, concurrent edits, offline recovery, browser/backend restart and resource exhaustion. Verify exports and isolation in real browsers. Keep encrypted flags off until these gates pass. No claim of end-to-end encryption is warranted today.

## Local verification

The MongoDB/WebSocket integration test verifies that the stored record omits plaintext document and filename fields, and that the server can decrypt the snapshot with its key. It exercises legacy migration, pending socket rejection, approval, disabled joining, concurrent updates, duplicate delivery, revocation, expiry, cleanup failure and retry, and service recreation. A separate test checks 32 distinct colors, a minimum OKLab separation of 0.045 and at least 4.5:1 white-label contrast. These tests verify server-side storage encryption and authorization, not end-to-end encryption or rekeying.

The browser test uses isolated Chrome profiles and a real local backend. It exercises approval notifications, the join toggle, private recovery, editing and export. Its results cover the server-readable UI and recovery only. End-to-end payload confidentiality, ciphertext tamper rejection, replay protection and post-removal key exclusion remain unimplemented and unverified.

The full local Chrome run passed anonymous creation and six-digit joining, approval and rejection, disabling and re-enabling requests while an approved guest continued editing, concurrent edits, formatting, offline reconnect, local DOCX and text exports, sharing an edited copy, private draft recovery, browser restart, and leading-zero code handling. One observed host-to-guest edit took 1,102 ms. The browser test used a shortened original file-share expiry and verified the workspace continued after that share expired. These timings are observations from a small local fixture, not production performance estimates. The MongoDB integration test also recreated the collaboration service against the same database.

TypeScript and targeted lint for the new collaboration UI passed. The production build passed using the checked-in Inter font as an offline fixture. Repository-wide ESLint reported 127 errors and 4,906 warnings. Browser screenshots and logs are in `tmp-test/collaboration-security/`. Full menu-by-menu validation, a production-scale load test and independent cryptographic review remain outstanding.
