import type { Operation } from './core';
import { validateShareFiles } from './shareFilesPolicy';
const open = () => new Promise<IDBDatabase>((resolve,reject)=>{
  const req=indexedDB.open('zipdrop-extension',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('items');
  req.onsuccess=()=>resolve(req.result); req.onerror=()=>reject(req.error);
});
export async function put(key:string,value:unknown) {
  const db=await open(); return new Promise<void>((resolve,reject)=>{
    const tx=db.transaction('items','readwrite'); tx.objectStore('items').put(value,key);
    tx.oncomplete=()=>{db.close();resolve();};
    tx.onerror=tx.onabort=()=>{db.close();reject(tx.error||new Error('Temporary storage could not save this file.'));};
  });
}
export async function get<T>(key:string):Promise<T|undefined> {
  const db=await open(); return new Promise((resolve,reject)=>{
    const tx=db.transaction('items','readonly'); const req=tx.objectStore('items').get(key);
    req.onsuccess=()=>resolve(req.result as T|undefined); req.onerror=()=>reject(req.error); tx.oncomplete=()=>db.close();
  });
}
export async function remove(key:string) {
  const db=await open(); return new Promise<void>((resolve,reject)=>{
    const tx=db.transaction('items','readwrite'); tx.objectStore('items').delete(key);
    tx.oncomplete=()=>{db.close();resolve();};
    tx.onerror=tx.onabort=()=>{db.close();reject(tx.error||new Error('Temporary storage could not be cleared.'));};
  });
}
export async function take<T>(key:string):Promise<T|undefined>{
  const db=await open();return new Promise((resolve,reject)=>{
    const tx=db.transaction('items','readwrite'),store=tx.objectStore('items');
    const req=store.get(key);let value:T|undefined;
    req.onsuccess=()=>{value=req.result as T|undefined;store.delete(key);};
    tx.oncomplete=()=>{db.close();resolve(value);};
    tx.onerror=tx.onabort=()=>{db.close();reject(tx.error||new Error('Temporary storage is unavailable.'));};
  });
}
// Commit imported files to the popup draft before removing the result. This
// survives the action popup closing during the handoff.
export async function commitPickerDraft(resultKey:string,draftKey:string,selected:File[]):Promise<File[]|undefined>{
  const db=await open();return new Promise((resolve,reject)=>{
    const tx=db.transaction('items','readwrite'),store=tx.objectStore('items');
    const req=store.get(resultKey);let combined:File[]|undefined, failure:unknown;
    req.onsuccess=()=>{
      if(!req.result)return;
      try{
        combined=[...selected,...req.result as File[]];validateShareFiles(combined);
        store.put(combined,draftKey);store.delete(resultKey);
      }catch(error){failure=error;tx.abort();}
    };
    tx.oncomplete=()=>{db.close();resolve(combined);};
    tx.onerror=tx.onabort=()=>{db.close();reject(failure||tx.error||new Error('Could not save the selected files.'));};
  });
}
export const getOperation = (id:string) => get<Operation>('op:'+id);

