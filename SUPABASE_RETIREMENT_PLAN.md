# ZipDrop — Supabase Storage Retirement and Rollback Plan

## Current State (Pre-Migration)
- **Supabase Bucket**: `zipdrop-files` (public)
- **Active Files**: Unknown count, all encrypted with AES-256-GCM
- **Legacy Format**: Files stored with keys like `timestamp-originalname`
- **Expiry**: 48 hours from upload (changing to 15 minutes for new uploads)
- **Legacy Reads**: `/receive` endpoint handles both old Supabase URLs and new local keys

## Migration Strategy

### Phase 1: Dual-Read, Local-Write (Week 0-1) ✅ IMPLEMENTED
- **New uploads**: Write to local VPS storage ONLY (`/var/lib/zipdrop/storage/uploads/`)
- **Legacy reads**: Continue serving from Supabase for existing active shares
- **No new Supabase writes**: All upload endpoints updated to local storage
- **Monitor**: Error rates, latency, storage usage

### Phase 2: Supabase Private + Legacy Serve (Week 1-2)
- **Supabase bucket**: Switch to private (disable public access)
- **Legacy downloads**: Serve via backend `/download` endpoint (downloads from Supabase, decrypts, streams)
- **Cleanup cron**: Deletes expired files from both MongoDB and Supabase
- **Duration**: Until all pre-migration shares expire (max 48 hours from last upload)

### Phase 3: Supabase Decommission (Week 2+)
- **Verify**: All legacy objects deleted (check Supabase dashboard)
- **Remove**: Supabase credentials from backend env
- **Remove**: `@supabase/supabase-js` dependency
- **Remove**: Supabase cleanup code paths
- **Update**: Documentation

## Rollback Strategy

### Rollback Triggers
| Trigger | Action |
|---------|--------|
| Encryption failures >1% | Revert upload endpoints to local storage (git revert), redeploy |
| Storage quota exhaustion | Increase `STORAGE_QUOTA`, add disk, or temporarily disable uploads |
| Performance regression | Profile, scale VPS, optimize chunk size, or revert |
| Supabase migration issues | Keep dual-read for legacy, do not revert bucket to public |

### Rollback Procedure

#### Quick Rollback (< 15 minutes)
```bash
# 1. Revert upload endpoints to local storage (git revert)
git revert <commit-hash-of-local-storage-migration>
docker compose -f compose.yaml up -d --build

# 2. Verify health
curl https://api.getzipdrop.com/health
```

#### Full Rollback with Data Preservation
```bash
# 1. Stop new uploads to local storage
# 2. Keep local storage reader active for already-uploaded files
# 3. New uploads go to local storage, existing local files still readable
# 4. Run migration script to copy local files if needed
```

### Critical Rollback Guarantees
- **ENCRYPTION_MASTER_KEY never changes** — rollback preserves decryptability
- **Local storage reader preserved** — already-uploaded local files remain readable
- **No plaintext reversion** — all files remain AES-256-GCM encrypted
- **E2EE unchanged** — client-side encryption unaffected
- **Supabase bucket remains private** — never revert to public

## Supabase Credential Removal Checklist
- [ ] Zero active Supabase objects in dashboard
- [ ] Cleanup cron logs show 0 failed deletions
- [ ] All legacy shares expired or deleted
- [ ] Backend starts without Supabase credentials
- [ ] Integration tests pass without Supabase
- [ ] Remove `SUPABASE_URL`, `SUPABASE_KEY`, `SUPABASE_BUCKET` from env
- [ ] Remove `@supabase/supabase-js` from package.json
- [ ] Remove Supabase cleanup code paths from server.js

## Verification Checklist
- [ ] Zero active Supabase objects in dashboard
- [ ] Cleanup cron logs show 0 failed deletions for 7 consecutive days
- [ ] All legacy shares expired or deleted
- [ ] Backend starts without Supabase credentials
- [ ] Integration tests pass without Supabase
- [ ] Frontend E2EE flows work without Supabase
- [ ] Server-side tool outputs encrypted to local storage
- [ ] 15-minute expiry cleanup runs successfully
- [ ] Orphan cleanup removes untracked files

## Timeline
| Week | Action |
|------|--------|
| 0 (Now) | Deploy local storage backend, stop new Supabase writes |
| 1 | Switch Supabase bucket to private, serve legacy via backend |
| 2 | Monitor legacy expiry, verify cleanup |
| 3 | Confirm zero active Supabase objects, remove credentials |

## Risk Mitigation
| Risk | Mitigation |
|------|------------|
| Supabase API rate limits during cleanup | Batch deletions, exponential backoff, 30-second intervals |
| Orphaned Supabase objects not tracked in MongoDB | Phase 2 deep scan compares Supabase list vs MongoDB |
| Frontend breakage from URL format changes | Backend `/receive` returns decrypted metadata, frontend unchanged |
| Local storage disk exhaustion | Quota enforcement + min free disk threshold + monitoring |

## Post-Migration Monitoring
- Daily: Check cleanup cron logs
- Weekly: Verify zero Supabase objects
- Monthly: Review storage quota usage, adjust if needed