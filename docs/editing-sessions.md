# Local editing sessions

Word, PDF and Image editors keep private working sessions in the current browser's IndexedDB. Each new import receives a UUID. A sharing code is recorded as provenance only and is not used as the session identifier. Drafts are never uploaded by autosave. Export and explicit sharing use the existing editor workflows.

The session record contains the editor type, filename, MIME type, provenance, timestamps, schema version, import state and revision. Source bytes and draft fields are stored separately. Saves are debounced and serialized per session, and unchanged fields are retained without rewriting their bytes. An IndexedDB transaction commits changed fields and the revision together, so a stale writer cannot overwrite a newer one. The changing editor model is saved as a field-level checkpoint rather than operation-level deltas.

Opening a session that is active in another tab creates a separate private copy. A browser-local channel checks whether a tab is still alive, so stale heartbeats after a restart do not alone trigger a copy. A revision conflict prevents overwriting if simultaneous tabs race.

## Retention and recovery

Local drafts become eligible for cleanup seven days after their last successful save. Cleanup runs when an editor or the local drafts list is opened. Active sessions are excluded. The Local drafts dialog supports individual deletion and clearing all drafts, including older recovery records. Deletion cannot be undone. Browser storage can also be evicted or cleared by the user.

The original share expiry remains unchanged. Once an import has been saved, recovery uses local data and does not require its original share URL. On shared devices, delete drafts when finished. Local drafts are not protected by an account or a separate encryption layer.

Storage failures leave the last committed revision intact and are shown in the editor. Visibility and page-hide saves are best effort, so the most recent changes may be lost if the browser terminates before a transaction commits. Download a copy when local saving is unavailable.
