# ZipDrop Live production activation

The existing relay is readable by the server. TLS and server-managed AES-GCM storage are not end-to-end encryption. Production is off by default. Obtain an explicit security decision before setting the acknowledgement flags. If end-to-end encryption is required, leave the flags off until the reviewed encrypted protocol described in the security review is implemented. Setting either encrypted-mode flag to `true` blocks the legacy relay; it does not enable E2EE.

Set these in the existing backend runtime environment (`/etc/zipdrop/backend.env` for the repository Compose configuration). Retain the existing `NODE_ENV=production`, encryption master key, Turnstile, CORS and database settings. The master key must be the existing valid base64-encoded 32-byte key; do not rotate it for this change.

```dotenv
COLLABORATION_ENABLED=true
COLLABORATION_PRODUCTION_SERVER_READABLE_ACKNOWLEDGED=true
COLLABORATION_ALLOWED_ORIGINS=https://www.getzipdrop.com
COLLABORATION_ENCRYPTED_ENABLED=false
```

Set the following in the frontend **build environment**, then rebuild the deployed frontend. Changing only runtime variables will not update the client bundle.

```bash
export NEXT_PUBLIC_COLLABORATION_ENABLED=true
export NEXT_PUBLIC_COLLABORATION_SERVER_READABLE_ACKNOWLEDGED=true
export NEXT_PUBLIC_COLLABORATION_ENCRYPTED_ENABLED=false
export NEXT_PUBLIC_API_URL=https://api.getzipdrop.com
```

For the existing Compose/OpenNext deployment, after approval and staging the reviewed source, use the actual deployment paths and Compose project name. These commands are not run automatically.

```bash
: "${RELEASE_DIR:?reviewed checkout required}" "${DEPLOY_DIR:?Compose directory required}" "${COMPOSE_PROJECT:?existing project name required}" "${RELEASE_TAG:?unique release tag required}"
OLD_IMAGE_ID=$(docker inspect --format '{{.Image}}' zipdrop-backend)
docker image tag "$OLD_IMAGE_ID" "zipdrop-backend:rollback-$RELEASE_TAG"
docker build -t "zipdrop-backend:release-$RELEASE_TAG" "$RELEASE_DIR/backend"
# Confirm compose.yaml uses zipdrop-backend:v5 before tagging.
docker image tag "zipdrop-backend:release-$RELEASE_TAG" zipdrop-backend:v5
docker compose -p "$COMPOSE_PROJECT" -f "$DEPLOY_DIR/compose.yaml" up -d --no-deps --force-recreate backend
curl -fsS https://api.getzipdrop.com/health
cd "$RELEASE_DIR/frontend"
npm run cf:build
npx --no-install wrangler versions list
# Only after release approval and confirming the intended Worker account:
npm run cf:deploy
```

Smoke-test host creation, pending join, approval, editing and expiry on the deployed site. To disable, unset the backend enable flag and recreate the backend, then rebuild and release the frontend with `NEXT_PUBLIC_COLLABORATION_ENABLED=false`. Existing workspace access will stop; maintenance remains active. Retain the encryption key and database for cleanup.
