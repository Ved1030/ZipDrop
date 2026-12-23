import { Unzip, UnzipInflate, zipSync } from 'fflate';
import { MAX_BYTES, safeFilename } from './core';
// Bound decompressed bytes and entry count before retaining archive output.
export async function archiveOperation(file:File,signal:AbortSignal):Promise<File[]>{
  if(file.size>100*1024*1024) throw new Error('ZIP processing in this extension is limited to 100 MB.');
  const entries:Record<string,Uint8Array>={};
  let total=0,count=0,failure:Error|undefined;
  const unzip=new Unzip(entry=>{
    if(entry.name.endsWith('/')) return;
    const parts=entry.name.replaceAll('\\','/').split('/');
    if(parts.some(p=>!p||p==='.'||p==='..'||p.includes('\0'))||++count>1000){failure=new Error('Unsafe archive or too many entries.');return;}
    const chunks:Uint8Array[]=[]; let size=0;
    entry.ondata=(err,data,final)=>{
      if(err){failure=err;return;}
      total+=data.length;size+=data.length;
      if(total>Math.min(MAX_BYTES,100*1024*1024)){failure=new Error('Extracted archive exceeds the 100 MB safety limit.');entry.terminate();return;}
      chunks.push(data);
      if(final){const all=new Uint8Array(size);let offset=0;for(const chunk of chunks){all.set(chunk,offset);offset+=chunk.length;} entries[parts.join('/')]=all;}
    };
    entry.start();
  });
  unzip.register(UnzipInflate);
  for(let offset=0;offset<file.size;offset+=65536){
    signal.throwIfAborted();
    unzip.push(new Uint8Array(await file.slice(offset,offset+65536).arrayBuffer()),offset+65536>=file.size);
    if(failure) throw failure;
  }
  if(!Object.keys(entries).length) throw new Error('No supported files in archive.');
  return Object.entries(entries).map(([name,bytes])=>new File([new Uint8Array(bytes).buffer],safeFilename(name.split('/').pop()||name)));
}
export async function createArchive(file:File,signal:AbortSignal):Promise<File>{
  if(file.size>100*1024*1024) throw new Error('ZIP processing in this extension is limited to 100 MB.');
  signal.throwIfAborted();
  const bytes=zipSync({[safeFilename(file.name)]:new Uint8Array(await file.arrayBuffer())},{level:6});
  signal.throwIfAborted();
  return new File([new Uint8Array(bytes)],safeFilename(file.name)+'.zip',{type:'application/zip'});
}

