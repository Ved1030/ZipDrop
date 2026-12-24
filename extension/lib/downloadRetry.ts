// Chrome's downloads API does not expose HTTP status. Retry only its generic
// server failure before any bytes arrive; never retry user cancellation or a
// partially written download.
export function retryableDownload(item: Pick<chrome.downloads.DownloadItem,'state'|'error'|'bytesReceived'>, attempts:number) {
  return item.state==='interrupted' && item.error==='SERVER_FAILED' && item.bytesReceived===0 && attempts<2;
}
type PendingDownload={url:string; filename:string; attempts:number};
const key=(id:number)=>'download-retry:'+id;
const processing=new Set<number>();
const dirty=new Set<number>();
const pause=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms));
export async function requestSharedDownload(url:string,filename:string) {
  const result=await chrome.runtime.sendMessage({type:'start-shared-download',url,filename});
  if(!result?.ok)throw new Error('Download could not be started.');
}
export async function startSharedDownload(url:string,filename:string,attempts=0,saveAs=true) {
  const id=await chrome.downloads.download({url,filename,saveAs,conflictAction:'uniquify'});
  try {
    await chrome.storage.session.set({[key(id)]:{url,filename,attempts} satisfies PendingDownload});
  } catch {
    // The native download has already started. Do not tell the user to start
    // it again if retry bookkeeping is unavailable.
    return id;
  }
  // An immediate HTTP failure can precede the storage write.
  void handleDownloadChange(id).catch(()=>undefined);
  return id;
}
async function handleDownloadChange(id:number) {
  if(processing.has(id)){dirty.add(id);return;}
  processing.add(id);
  try {
    const pending=(await chrome.storage.session.get(key(id)))[key(id)] as PendingDownload|undefined;
    if(!pending)return;
    const [item]=await chrome.downloads.search({id});
    if(!item || item.state==='complete'){await chrome.storage.session.remove(key(id));return;}
    if(item.state!=='interrupted')return;
    if(!retryableDownload(item,pending.attempts)){await chrome.storage.session.remove(key(id));return;}
    // The native API hides Retry-After. Respect the server's 15-second
    // capacity window, with a bounded backoff and jitter.
    await pause(Math.min(20000,15000*2**pending.attempts)+Math.random()*500);
    // Recheck after the delay in case the user resumed or removed the download.
    const [current]=await chrome.downloads.search({id});
    if(current && retryableDownload(current,pending.attempts)){
      // Claim this retry before starting another native operation. Recovery
      // after worker suspension must never start the same retry twice.
      await chrome.storage.session.remove(key(id));
      await startSharedDownload(pending.url,pending.filename,pending.attempts+1,false);
      await chrome.downloads.erase({id});
    }
    await chrome.storage.session.remove(key(id));
  } finally {
    processing.delete(id);
    if(dirty.delete(id))void handleDownloadChange(id).catch(()=>undefined);
  }
}
export function registerDownloadRetries() {
  chrome.downloads.onChanged.addListener(delta=>{
    if(delta.state || delta.error)void handleDownloadChange(delta.id).catch(()=>undefined);
  });
  chrome.downloads.onErased.addListener(id=>{void chrome.storage.session.remove(key(id));});
  // Recover interrupted downloads if the service worker was suspended.
  void chrome.storage.session.get(null).then(items=>Promise.all(Object.keys(items)
    .filter(k=>k.startsWith('download-retry:')).map(k=>handleDownloadChange(Number(k.slice('download-retry:'.length))))))
    .catch(()=>undefined);
}
