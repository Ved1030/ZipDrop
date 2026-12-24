import type {Snapshot} from './document';

const DB_NAME = 'zipdrop-pdf-editor-recovery';
const STORE_NAME = 'sessions';
const DB_VERSION = 1;
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export type PdfRecoveryRecord = {
  key: string;
  name: string;
  savedAt: number;
  bytes: ArrayBuffer;
  snapshot: Omit<Snapshot, 'bytes'>;
};

function hasIndexedDb() {
  return typeof indexedDB !== 'undefined';
}

function openDb(): Promise<IDBDatabase> {
  if (!hasIndexedDb()) return Promise.reject(new Error('Local browser storage is unavailable.'));
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onerror = () => reject(request.error || new Error('Could not open local browser storage.'));
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME, {keyPath: 'key'});
    };
    request.onsuccess = () => resolve(request.result);
  });
}

export function makePdfRecoveryKey(name: string, bytes: Uint8Array) {
  // A stable document identity without retaining the source PDF in localStorage.
  let hash = 2166136261;
  const sample = Math.min(bytes.length, 262144);
  for (let i = 0; i < sample; i += 1) hash = Math.imul(hash ^ bytes[i], 16777619);
  for (let i = Math.max(sample, bytes.length - 4096); i < bytes.length; i += 1) hash = Math.imul(hash ^ bytes[i], 16777619);
  return `pdf:${name}:${bytes.length}:${(hash >>> 0).toString(16)}`;
}

export async function readPdfRecovery(key: string): Promise<PdfRecoveryRecord | null> {
  const db = await openDb();
  try {
    const value = await new Promise<PdfRecoveryRecord | undefined>((resolve, reject) => {
      const request = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(key);
      request.onerror = () => reject(request.error || new Error('Could not read local recovery.'));
      request.onsuccess = () => resolve(request.result as PdfRecoveryRecord | undefined);
    });
    if (!value) return null;
    if (Date.now() - value.savedAt > MAX_AGE_MS) {
      await deletePdfRecovery(key);
      return null;
    }
    return value;
  } finally {
    db.close();
  }
}

export async function writePdfRecovery(key: string, snapshot: Snapshot): Promise<void> {
  if (snapshot.redactions?.length && !snapshot.safety) {
    // Do not persist a source PDF alongside unapplied redaction marks.
    return;
  }
  const db = await openDb();
  try {
    const {bytes, ...model} = snapshot;
    const record: PdfRecoveryRecord = {
      key,
      name: snapshot.name,
      savedAt: Date.now(),
      bytes: bytes.slice().buffer,
      snapshot: model,
    };
    await new Promise<void>((resolve, reject) => {
      const request = db.transaction(STORE_NAME, 'readwrite').objectStore(STORE_NAME).put(record);
      request.onerror = () => reject(request.error || new Error('Could not save local recovery.'));
      request.onsuccess = () => resolve();
    });
  } finally {
    db.close();
  }
}

export async function deletePdfRecovery(key: string): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const request = db.transaction(STORE_NAME, 'readwrite').objectStore(STORE_NAME).delete(key);
      request.onerror = () => reject(request.error || new Error('Could not discard local recovery.'));
      request.onsuccess = () => resolve();
    });
  } finally {
    db.close();
  }
}

export function restorePdfRecovery(record: PdfRecoveryRecord): Snapshot {
  return {...record.snapshot, bytes: new Uint8Array(record.bytes)};
}

export async function listLegacyPdfDrafts():Promise<Array<{key:string;name:string;savedAt:number}>>{
  const db=await openDb();
  try{return await new Promise((resolve,reject)=>{
    const items:Array<{key:string;name:string;savedAt:number}>=[];
    const req=db.transaction(STORE_NAME,'readonly').objectStore(STORE_NAME).openCursor();
    req.onerror=()=>reject(req.error);
    req.onsuccess=()=>{const cursor=req.result;if(!cursor){resolve(items);return;}
      const record=cursor.value as PdfRecoveryRecord;
      if(record.bytes instanceof ArrayBuffer&&Date.now()-record.savedAt<=MAX_AGE_MS)
        items.push({key:record.key,name:record.name,savedAt:record.savedAt});
      cursor.continue();
    };
  });}finally{db.close();}
}
export async function clearLegacyPdfDrafts():Promise<void>{
  const db=await openDb();
  try{await new Promise<void>((resolve,reject)=>{
    const tx=db.transaction(STORE_NAME,'readwrite');tx.objectStore(STORE_NAME).clear();
    tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
  });}finally{db.close();}
}
