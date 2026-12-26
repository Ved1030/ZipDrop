"use client";
import {useEffect} from "react";

export type SessionKind = "word" | "pdf" | "image";
export type SessionStatus = "saving" | "saved" | "unsaved" | "unavailable";
export const SESSION_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
const DB = "zipdrop-editing-sessions", STORE = "sessions", PARTS = "parts", VERSION = 2;
export interface EditingSession<T = unknown> {
  id: string; mode: "private"; kind: SessionKind; filename: string; mime: string;
  provenance: { kind: "share" | "file" | "handoff" | "blank"; code?: string };
  createdAt: number; modifiedAt: number; savedAt: number; schemaVersion: 1;
  importComplete: boolean; status: "saved"; revision: number; source?: Blob; draft?: T;
}
// A handoff can be opened without creating a persistent draft.
const handoffs = typeof window === "undefined" ? new Map<string, EditingSession>() :
  ((window as Window & {__zipdropDraftHandoffs?:Map<string,EditingSession>}).__zipdropDraftHandoffs ||= new Map());
export function stageEditingSession(input: ReturnType<typeof sessionInput>) {
  handoffs.set(input.id, {...input, schemaVersion:1, status:"saved", revision:0, savedAt:Date.now()});
}
export function publishDraftUrl(id:string) {
  const url = new URL(window.location.href);
  ["fileUrl","filename","transfer","code"].forEach(key=>url.searchParams.delete(key));
  url.searchParams.set("session",id);
  window.history.replaceState(window.history.state,"",url);
}
export const newSessionId = () => crypto.randomUUID();
export const isSessionId = (value: string | null | undefined): value is string =>
  !!value && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
const revisions = new Map<string, number>();
const records = new Map<string, EditingSession>();
const queues = new Map<string, Promise<unknown>>();
const deleted = new Set<string>();
let deletionGeneration = 0;
// The owner is shared across independently loaded editor bundles in this tab.
const tabWindow = typeof window !== "undefined" ? window as Window & {__zipdropEditingTabId?: string} : undefined;
const tab = tabWindow ? (tabWindow.__zipdropEditingTabId ||= crypto.randomUUID()) : "";
const activePrefix = "zipdrop.editing.active.";
const liveSessions = new Set<string>();
const channel = typeof window !== "undefined" && typeof BroadcastChannel !== "undefined"
  ? new BroadcastChannel("zipdrop-editing-liveness") : null;
channel?.addEventListener("message", ({data}) => {
  if (data?.type === "probe" && data.owner !== tab && liveSessions.has(data.id))
    channel.postMessage({type:"alive", request:data.request});
});
let cleanupStarted = false;
function activeIds(excludeCurrent = false): Set<string> {
  const ids = new Set<string>();
  // If storage cannot be inspected, the caller must skip expiry cleanup.
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key?.startsWith(activePrefix)) continue;
    const [id, owner] = key.slice(activePrefix.length).split(".");
    if ((!excludeCurrent || owner !== tab) && Date.now() - Number(localStorage.getItem(key)) < 120000) ids.add(id);
  }
  return ids;
}
export function useActiveEditingSession(id: string) {
  useEffect(() => {
    if (!isSessionId(id)) return;
    const key = activePrefix + id + "." + tab;
    liveSessions.add(id);
    const touch = () => { try { localStorage.setItem(key, String(Date.now())); } catch { /* Storage may be disabled. */ } };
    const release = () => { liveSessions.delete(id); try { localStorage.removeItem(key); } catch { /* Storage may be disabled. */ } };
    const resume = () => { liveSessions.add(id); touch(); };
    touch();
    if (!cleanupStarted) {
      cleanupStarted = true;
      void cleanupSessions().catch(() => { cleanupStarted = false; });
    }
    const timer = window.setInterval(touch, 30000);
    window.addEventListener("pagehide", release);
    window.addEventListener("pageshow", resume);
    return () => { clearInterval(timer); release(); window.removeEventListener("pagehide", release); window.removeEventListener("pageshow", resume); };
  }, [id]);
}
function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") { reject(new Error("Local storage unavailable.")); return; }
    const request = indexedDB.open(DB, VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE, { keyPath: "id" });
      if (!request.result.objectStoreNames.contains(PARTS)) request.result.createObjectStore(PARTS, { keyPath: ["id", "key"] });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("Local storage is blocked."));
  });
}
const partRange = (id: string) => IDBKeyRange.bound([id, ""], [id, "\uffff"]);
async function transaction<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore, result: (value: T) => void, fail: (error: Error) => void, parts: IDBObjectStore) => void): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction([STORE, PARTS], mode); let value: T; let failure: Error | undefined;
      tx.oncomplete = () => resolve(value);
      tx.onerror = () => reject(failure || tx.error || new Error("Local storage failed."));
      tx.onabort = () => reject(failure || tx.error || new Error("Local storage was interrupted."));
      run(tx.objectStore(STORE), v => { value = v; }, error => { failure = error; tx.abort(); }, tx.objectStore(PARTS));
    });
  } finally { db.close(); }
}
export async function readSession<T = unknown>(id: string): Promise<EditingSession<T> | null> {
  if (!isSessionId(id)) return null;
  const handoff = handoffs.get(id);
  if (handoff) return handoff as EditingSession<T>;
  const record = await transaction<EditingSession<T> | null>("readonly", (store, result, _fail, parts) => {
    const req = store.get(id); req.onsuccess = () => {
      const record = req.result as EditingSession<T> | undefined;
      if (!record) { result(null); return; }
      const read = parts.getAll(partRange(id));
      read.onsuccess = () => {
        const fields: Record<string, unknown> = {};
        for (const part of read.result as Array<{key:string; value:unknown}>) {
          if (part.key === "source") record.source = part.value as Blob;
          else if (part.key === "draft:$value") record.draft = part.value as T;
          else if (part.key.startsWith("draft:")) fields[part.key.slice(6)] = part.value;
        }
        if (Object.keys(fields).length) record.draft = fields as T;
        result(record);
      };
    };
  });
  if ((record?.revision || 0) >= (revisions.get(id) || 0)) {
    revisions.set(id, record?.revision || 0);
    if (record) records.set(id, record);
  }
  return record;
}
// Writes are ordered within a tab and checked atomically against other tabs.
// A conflicting tab must fork into a new session before it can save.
export function saveSession<T>(input: Omit<EditingSession<T>, "schemaVersion" | "revision" | "status" | "savedAt">): Promise<EditingSession<T>> {
  const generation = deletionGeneration;
  const previous = queues.get(input.id) || Promise.resolve();
  const work = previous.catch(() => undefined).then(() => transaction<EditingSession<T>>("readwrite", (store, result, fail, parts) => {
    const req = store.get(input.id);
    req.onsuccess = () => {
      if (deleted.has(input.id) || generation !== deletionGeneration) { fail(new Error("This local draft was deleted.")); return; }
      const old = req.result as EditingSession<T> | undefined;
      if ((old?.revision || 0) !== (revisions.get(input.id) || 0)) { fail(new Error("This draft changed in another tab. Open a new copy to save separately.")); return; }
      const cached = records.get(input.id) as EditingSession<T> | undefined;
      const record: EditingSession<T> = { ...old, ...cached, ...input, schemaVersion: 1, status: "saved", revision: (old?.revision || 0) + 1, savedAt: Date.now() };
      // Keep immutable source bytes and unchanged draft fields out of subsequent writes.
      // All changed parts and the revision commit in the same transaction.
      const migrate = !!old?.source || old?.draft !== undefined;
      if (record.source && (migrate || record.source !== cached?.source))
        parts.put({id:input.id, key:"source", value:record.source});
      if (record.draft !== undefined && (migrate || record.draft !== cached?.draft)) {
        const next = record.draft;
        const prior = cached?.draft;
        if (next && typeof next === "object" && !Array.isArray(next)) {
          const before = prior && typeof prior === "object" ? prior as Record<string,unknown> : {};
          const after = next as Record<string,unknown>;
          if (prior !== undefined && (typeof prior !== "object" || Array.isArray(prior))) parts.delete([input.id,"draft:$value"]);
          for (const key of Object.keys(before)) if (!(key in after)) parts.delete([input.id,"draft:"+key]);
          for (const [key,value] of Object.entries(after))
            if (migrate || value !== before[key]) parts.put({id:input.id,key:"draft:"+key,value});
        } else {
          parts.delete(partRange(input.id));
          if (record.source) parts.put({id:input.id,key:"source",value:record.source});
          parts.put({id:input.id,key:"draft:$value",value:next});
        }
      }
      const metadata = {...record}; delete metadata.source; delete metadata.draft;
      store.put(metadata); result(record);
    };
  })).then(record => { revisions.set(input.id, record.revision); records.set(input.id, record); return record; })
    .catch(error => {
      if (error instanceof DOMException && error.name === "QuotaExceededError")
        throw new Error("Browser storage is full. Download a copy or remove unused local drafts.");
      throw error;
    });
  queues.set(input.id, work);
  void work.finally(() => { if (queues.get(input.id) === work) queues.delete(input.id); }).catch(() => undefined);
  return work;
}
export function saveSessionDraft<T>(id: string, draft: T, newFilename?:string): Promise<EditingSession<T>> {
  const current = records.get(id);
  if (!current) return Promise.reject(new Error("The local editing session is unavailable."));
  const { kind, filename, mime, provenance, createdAt, importComplete } = current;
  return saveSession({ id, mode: "private", kind, filename:newFilename || filename, mime, provenance, createdAt, importComplete, modifiedAt: Date.now(), draft });
}
export async function saveChangedDraft<T>(input:ReturnType<typeof sessionInput>, draft:T) {
  const existing = records.get(input.id);
  const saved = existing
    ? await saveSessionDraft(input.id,draft,input.filename)
    : await saveSession({...handoffs.get(input.id), ...input, draft});
  handoffs.delete(input.id);
  return saved;
}
export async function listSessions(): Promise<EditingSession[]> {
  return transaction("readonly", (store, result) => {
    const items: EditingSession[] = [];
    const req = store.openCursor();
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) { result(items.sort((a,b) => b.savedAt-a.savedAt)); return; }
      const metadata = {...cursor.value as EditingSession};
      delete metadata.source;
      delete metadata.draft;
      items.push(metadata);
      cursor.continue();
    };
  });
}
// Read only source Blob metadata for the draft list. Do not load draft content.
export async function sessionSourceSizes(ids: string[]): Promise<Record<string, number>> {
  return transaction<Record<string, number>>("readonly", (_store, result, _fail, parts) => {
    const sizes: Record<string, number> = {};
    result(sizes);
    for (const id of ids) {
      const request = parts.get([id, "source"]);
      request.onsuccess = () => {
        const source = request.result?.value;
        if (source instanceof Blob) sizes[id] = source.size;
      };
    }
  });
}
export async function deleteSession(id?: string): Promise<void> {
  if (id) deleted.add(id); else deletionGeneration++;
  try {
    await transaction<void>("readwrite", (store, result, _fail, parts) => {
      if (id) { store.delete(id); parts.delete(partRange(id)); } else { store.clear(); parts.clear(); }
      result(undefined);
    });
  } catch (error) { if (id) deleted.delete(id); throw error; }
  if (id) { revisions.delete(id); records.delete(id); } else { revisions.clear(); records.clear(); }
}
// Cleanup runs on opening the draft list. Unsaved in-memory sessions are never deleted.
export async function cleanupSessions(now = Date.now()): Promise<void> {
  let active: Set<string>;
  try { active = activeIds(); } catch { return; }
  await transaction<void>("readwrite", (store, result, _fail, parts) => {
    const req = store.openCursor(); req.onsuccess = () => { const cursor = req.result; if (!cursor) { result(undefined); return; }
      const record = cursor.value as EditingSession;
      if (!active.has(record.id)) {
        if (now - record.savedAt > SESSION_RETENTION_MS) { cursor.delete(); parts.delete(partRange(record.id)); }
        else if (record.provenance?.kind === 'blank' && !record.source && !record.draft) {
          // Older opening-only sessions have neither a source nor a persisted draft.
          const count=parts.count(partRange(record.id));
          count.onsuccess=()=>{if(count.result===0)store.delete(record.id);};
        }
      }
      cursor.continue();
    };
  });
}
export async function forkSession(id: string): Promise<EditingSession | null> {
  const source = await readSession(id);
  if (!source) return null;
  const {kind, filename, mime, provenance, source: blob, draft, importComplete} = source;
  const now = Date.now();
  const copy:EditingSession={id:newSessionId(),mode:'private',kind,filename,mime,provenance,
    source:blob,draft,importComplete,createdAt:now,modifiedAt:now,savedAt:now,schemaVersion:1,status:'saved',revision:0};
  handoffs.set(copy.id,copy);
  return copy;
}
export async function isSessionActiveElsewhere(id: string): Promise<boolean> {
  try {
    if (!activeIds(true).has(id)) return false;
    // A crashed or restarted browser can leave heartbeat records behind.
    // Ask a live tab before forking rather than trusting those records alone.
    if (!channel) return true;
    return await new Promise<boolean>(resolve => {
      const request = crypto.randomUUID();
      const finish = (alive: boolean) => {
        clearTimeout(timer); channel.removeEventListener("message", receive); resolve(alive);
      };
      const receive = ({data}: MessageEvent) => { if (data?.type === "alive" && data.request === request) finish(true); };
      const timer = window.setTimeout(() => finish(false), 250);
      channel.addEventListener("message", receive);
      channel.postMessage({type:"probe", id, request, owner:tab});
    });
  } catch { return false; }
}
export function sessionInput(id: string, kind: SessionKind, filename: string, mime: string, source?: Blob, code?: string, provenanceKind?: "handoff") {
  return { id, mode: "private" as const, kind, filename, mime, provenance: { kind: provenanceKind || (code ? "share" as const : source ? "file" as const : "blank" as const), ...(code ? { code } : {}) },
    createdAt: Date.now(), modifiedAt: Date.now(), importComplete: true, ...(source ? { source } : {}) };
}
