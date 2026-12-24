"use client";

import type { DocumentLayout } from "./paginated-types";
import type { ImportNode } from './docx/types';

const DB_NAME = "zipdrop-editor-recovery";
const STORE_NAME = "documents";
const DB_VERSION = 1;

export interface RecoveryRecord {
  key: string;
  fileName: string;
  fileType: string;
  content: string;
  timestamp: number;
  layout?: DocumentLayout;
  model?: ImportNode;
  original?: ArrayBuffer | null;
  baseline?: ImportNode | null;
  sourceFingerprint?:string;
  writer?:string;
  baseTimestamp?:number;
  preservePrevious?:boolean;
}

// Only offer legacy records with an identifiable original DOCX. Importing
// creates a separate session and leaves the legacy record untouched.
export async function listLegacyWordDrafts():Promise<Array<{key:string;name:string;timestamp:number}>> {
  const db=await openRecoveryDb();
  if(!db)return [];
  try{return await new Promise((resolve,reject)=>{
    const items:Array<{key:string;name:string;timestamp:number}>=[];
    const req=db.transaction(STORE_NAME,"readonly").objectStore(STORE_NAME).openCursor();
    req.onerror=()=>reject(req.error);
    req.onsuccess=()=>{const cursor=req.result;if(!cursor){resolve(items);return;}
      const r=cursor.value as RecoveryRecord;
      if(/\.docx$/i.test(r.fileName)&&r.original instanceof ArrayBuffer&&new Uint8Array(r.original,0,Math.min(2,r.original.byteLength)).join(",")==="80,75")
        items.push({key:r.key,name:r.fileName,timestamp:r.timestamp});
      cursor.continue();
    };
  });}finally{db.close();}
}
export async function deleteLegacyWordDrafts(key?:string):Promise<void>{
  const db=await openRecoveryDb();
  if(db)try{await new Promise<void>((resolve,reject)=>{
    const tx=db.transaction(STORE_NAME,"readwrite");
    const store=tx.objectStore(STORE_NAME);
    if(key)store.delete(key);else store.clear();
    tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
  });}finally{db.close();}
  try{
    if(key)localStorage.removeItem(key);
    else for(let i=localStorage.length-1;i>=0;i--){const name=localStorage.key(i);if(name?.startsWith("zipdrop_editor_autosave_v2:"))localStorage.removeItem(name);}
  }catch{/* Browser storage may be disabled. */}
}
export class RecoveryConflict extends Error{constructor(public latest:RecoveryRecord){super('A newer local version was saved in another editor.');}}
const fingerprints=new WeakMap<ArrayBuffer,Promise<string>>();
export function documentFingerprint(source:ArrayBuffer|string):Promise<string>{
  if(typeof source!=='string'){const cached=fingerprints.get(source);if(cached)return cached;}
  const work=crypto.subtle.digest('SHA-256',typeof source==='string'?new TextEncoder().encode(source):source).then(hash=>Array.from(new Uint8Array(hash),byte=>byte.toString(16).padStart(2,'0')).join(''));
  if(typeof source!=='string')fingerprints.set(source,work);return work;
}
export function activeRecoveryKey(){try{const key=history.state?.zipdropWordRecovery;return typeof key==='string'&&key.startsWith('zipdrop_editor_autosave_v2:')?key:null;}catch{return null;}}
export function rememberActiveRecovery(key:string,activate=false){try{if(!activate&&activeRecoveryKey()!==key)return;history.replaceState({...history.state,zipdropWordRecovery:key},'');sessionStorage.setItem('zipdrop.word.active',key);}catch{/* Local recovery still works without history storage. */}}
export function clearActiveWordRecovery(){try{const next={...history.state};delete next.zipdropWordRecovery;history.replaceState(next,'');sessionStorage.removeItem('zipdrop.word.active');}catch{/* Browser may block history storage. */}}

function openRecoveryDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME, { keyPath: "key" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  });
}

export async function readEditorRecovery(key: string): Promise<string> {
  return (await readEditorRecoveryRecord(key))?.content||'';
}
export async function readEditorRecoveryRecord(key:string):Promise<RecoveryRecord|null>{
  let fallback:RecoveryRecord|null=null;
  try{const raw=localStorage.getItem(key);if(raw){const parsed=JSON.parse(raw);if(typeof parsed.content==='string')fallback=parsed;}}catch{/* Storage may be blocked. */}
  const db = await openRecoveryDb();
  if (!db) return fallback;
  return new Promise((resolve) => {
    const request = db.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).get(key);
    request.onsuccess = () => {
      const record = request.result as RecoveryRecord | undefined;
      const valid=typeof record?.content==='string'?record:null;
      resolve(fallback&&(!valid||fallback.timestamp>valid.timestamp)?{...fallback,original:valid?.original,baseline:valid?.baseline}:valid);
    };
    request.onerror = () => resolve(fallback);
    db.close();
  });
}

export async function writeEditorRecovery(record: RecoveryRecord): Promise<boolean> {
  const db = await openRecoveryDb();
  if (!db) return false;
  const saved=await new Promise<boolean>((resolve,reject) => {
    const transaction=db.transaction(STORE_NAME, "readwrite"),store=transaction.objectStore(STORE_NAME);
    const lookup=store.get(record.key);lookup.onsuccess=()=>{const previous=lookup.result as RecoveryRecord|undefined;if(record.writer&&previous?.writer&&previous.writer!==record.writer&&previous.timestamp>(record.baseTimestamp||0)){transaction.abort();reject(new RecoveryConflict(previous));return;}if(previous&&record.preservePrevious)store.put({...previous,key:`${record.key}:revision:${previous.timestamp}`});store.put({...record,preservePrevious:undefined});};
    transaction.oncomplete=()=>resolve(true);transaction.onerror=()=>resolve(false);transaction.onabort=()=>resolve(false);
  }).finally(()=>db.close());
  return saved;
}
