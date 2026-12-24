import { API } from './api';
import { MAX_BYTES, safeFilename } from './core';
import { get, put, remove } from './store';
import { ShareSizeError } from './shareFilesPolicy';

const MEMORY_LIMIT=100*1024*1024;
const DIRECTORY='zipdrop-extension-imports';
const keyFor=(file:File)=>'import:'+JSON.stringify([file.name,file.size,file.lastModified]);

// Keep large remote downloads on disk. The registry survives popup-to-panel handoff.
export async function readImportedFile(response:Response,name:string,type:string,remaining:number,signal:AbortSignal,onProgress:(bytes:number)=>void):Promise<File>{
  if(!response.ok||!response.body)throw new Error('The file could not be downloaded.');
  const length=Number(response.headers.get('content-length')||0);
  if(length>remaining){await response.body.cancel();throw new ShareSizeError(MAX_BYTES-remaining+length);}
  const reader=response.body.getReader();
  let directory:FileSystemDirectoryHandle|undefined, temp='', writable:FileSystemWritableFileStream|undefined;
  let completed=false,total=0;
  const chunks:BlobPart[]=[];
  const cancel=()=>{void reader.cancel(signal.reason).catch(()=>undefined);};
  signal.addEventListener('abort',cancel,{once:true});
  try{
    signal.throwIfAborted();
    if(typeof navigator.storage?.getDirectory==='function'){
      try{
        directory=await (await navigator.storage.getDirectory()).getDirectoryHandle(DIRECTORY,{create:true});
        temp=crypto.randomUUID();
        writable=await (await directory.getFileHandle(temp,{create:true})).createWritable();
      }catch{
        if(length>MEMORY_LIMIT||!length)throw new Error('Temporary storage is unavailable for this import.');
      }
    }
    if(!writable&&length>MEMORY_LIMIT)throw new Error('Temporary storage is unavailable for this import.');
    while(true){
      signal.throwIfAborted();
      const {done,value}=await reader.read();if(done)break;
      total+=value.byteLength;
      if(total>remaining)throw new ShareSizeError(MAX_BYTES-remaining+total);
      if(writable)await writable.write(new Uint8Array(value).buffer);
      else{
        if(total>MEMORY_LIMIT)throw new Error('Temporary storage is unavailable for this import.');
        chunks.push(new Uint8Array(value).buffer);
      }
      onProgress(total);
    }
    signal.throwIfAborted();
    if(!total)throw new Error('The imported file is empty.');
    const lastModified=Date.now();
    const filename=safeFilename(name);
    if(writable&&directory){
      await writable.close();writable=undefined;
      const stored=await (await directory.getFileHandle(temp)).getFile();
      if(stored.size!==total)throw new Error('The imported file is incomplete.');
      const file=new File([stored],filename,{type,lastModified});
      await put(keyFor(file),temp);completed=true;return file;
    }
    return new File(chunks,filename,{type,lastModified});
  }finally{
    signal.removeEventListener('abort',cancel);
    if(!completed){
      await reader.cancel().catch(()=>undefined);
      await writable?.abort().catch(()=>undefined);
      if(directory&&temp)await directory.removeEntry(temp).catch(()=>undefined);
    }
  }
}
export async function releaseImportedFile(file:File){
  try{
    const key=keyFor(file),temp=await get<string>(key);if(!temp)return;
    const directory=await (await navigator.storage.getDirectory()).getDirectoryHandle(DIRECTORY);
    await directory.removeEntry(temp).catch(()=>undefined);await remove(key);
  }catch{/* A missing temporary entry must not prevent removing a selection. */}
}
export async function importUrlFile(raw:string,remaining:number,signal:AbortSignal,progress:(n:number)=>void){
  let url:URL;
  try{url=new URL(raw.trim());}catch{throw new Error('Enter a valid download URL.');}
  if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw new Error('Enter an HTTP or HTTPS download URL without credentials.');
  const response=await fetch(API+'/imports/url',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:url.href}),signal});
  if(!response.ok){const body=await response.json().catch(()=>({}));throw new Error(body.error||'Could not import this URL.');}
  return readImportedFile(response,response.headers.get('X-Import-Filename')||'download',response.headers.get('content-type')||'application/octet-stream',remaining,signal,progress);
}
