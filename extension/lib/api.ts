import { MULTIPART_BYTES, validCode, safeFilename, validateSize, conversionLimit, detectFile, type Capability, type Operation } from './core';
import { put } from './store';
declare const __ZIPDROP_API__:string;
export const API=typeof __ZIPDROP_API__==='undefined'?'https://api.getzipdrop.com':__ZIPDROP_API__;
async function checked(response:Response) {
  if (response.ok) return response;
  const data=await response.json().catch(()=>({})) as {error?:string; message?:string};
  throw new Error(data.error || data.message || 'ZipDrop returned an error ('+response.status+').');
}
type ShareResult={code:string;expiresAt?:string;files?:ReceivedFile[]};
function shareResult(data:ShareResult):ShareResult & {link?:string}{
  if(!validCode(data.code)) throw new Error('Invalid share response.');
  const path=data.files?.[0]?.file_url;
  return {...data,link:path?downloadUrl(path):undefined};
}
export async function share(file:File, signal:AbortSignal, progress:(n:number)=>void):Promise<ShareResult & {link?:string}> {
  validateSize(file.size);
  if(file.size<=MULTIPART_BYTES) {
    const form=new FormData(); form.append('files',file);
    const response=await checked(await fetch(API+'/api/upload',{method:'POST',body:form,signal}));
    const data=await response.json() as ShareResult;
    progress(100); return shareResult(data);
  }
  const chunkSize=4*1024*1024, chunkCount=Math.max(1,Math.ceil(file.size/chunkSize));
  const response=await checked(await fetch(API+'/api/upload-session',{method:'POST',signal,
    headers:{'Content-Type':'application/x-zipdrop-standard-session+json'},
    body:JSON.stringify({transport:'standard',files:[{fileName:file.name,fileSize:file.size,mimeType:file.type||'application/octet-stream',chunkSize,chunkCount}]})}));
  const session=await response.json() as {sessionId:string;uploadToken:string};
  try {
    for(let i=0;i<chunkCount;i++){
      signal.throwIfAborted();
      await checked(await fetch(API+'/api/upload-standard-chunk/'+encodeURIComponent(session.sessionId)+'/0/'+i,{
        method:'POST',signal,headers:{'Content-Type':'application/octet-stream','X-Upload-Token':session.uploadToken},
        body:file.slice(i*chunkSize,(i+1)*chunkSize)}));
      progress(Math.round(Math.min(file.size,(i+1)*chunkSize)/file.size*100));
    }
    const final=await checked(await fetch(API+'/api/upload-finalize/'+encodeURIComponent(session.sessionId),{
      method:'POST',signal,headers:{'Content-Type':'application/json','X-Upload-Token':session.uploadToken},body:JSON.stringify({transport:'standard'})}));
    return shareResult(await final.json() as ShareResult);
  } catch(error) {
    await fetch(API+'/api/upload-session/'+encodeURIComponent(session.sessionId),{method:'DELETE',headers:{'X-Upload-Token':session.uploadToken}}).catch(()=>undefined);
    throw error;
  }
}
export type ReceivedFile={file_name:string;file_size:number;file_url:string};
export async function receive(code:string,signal?:AbortSignal):Promise<ReceivedFile[]> {
  if(!validCode(code)) throw new Error('Enter a four-character sharing code.');
  const response=await checked(await fetch(API+'/api/receive/'+encodeURIComponent(code.trim()),{signal}));
  const data=await response.json() as {type:string;files?:ReceivedFile[];e2ee?:boolean};
  if(data.type!=='files'||!Array.isArray(data.files)||data.e2ee) throw new Error('This code does not contain a supported server-stored file.');
  return data.files;
}
export function downloadUrl(path:string) {
  const url=new URL(path,API);
  if(url.origin!==API || !/^\/download\/[a-z0-9]{4}\/\d+$/i.test(url.pathname)) throw new Error('Unsupported download URL.');
  return url.href;
}
export async function convert(file:File,cap:Capability,signal:AbortSignal,options:Record<string,string>={}) {
  return processFile(file,cap.endpoint,options,signal,cap.output);
}
export async function processFile(file:File,path:string,options:Record<string,string>,signal:AbortSignal,extension:string){
  const limit=path.startsWith('/compress/')?(path==='/compress/pdf'?100:50)*1024*1024:conversionLimit(detectFile(file.name,file.type));
  validateSize(file.size,limit);
  const form=new FormData(); form.append('file',file);
  for(const [key,value] of Object.entries(options)) form.append(key,value);
  const response=await checked(await fetch(API+path,{method:'POST',body:form,signal}));
  const blob=await response.blob();
  if(!blob.size) throw new Error('The server returned an empty file.');
  const disposition=response.headers.get('Content-Disposition')||'';
  const supplied=/filename="?([^";]+)"?/i.exec(disposition)?.[1];
  const name=safeFilename(supplied||file.name.replace(/\.[^.]+$/,'')+'.'+extension);
  return new File([blob],name,{type:blob.type});
}
export async function runServerOperation(op:Operation,file:File,cap:Capability|undefined,options:Record<string,string>,signal:AbortSignal){
  const progress=async(n:number)=>put('op:'+op.id,{...op,progress:n});
  if(op.action==='share') return {share:await share(file,signal,n=>{void progress(n);})};
  if(op.action==='convert' && cap) return {file:await convert(file,cap,signal,options)};
  if(op.action==='compress'){
    const ext=file.name.split('.').pop()?.toLowerCase();
    if(ext==='pdf') return {file:await processFile(file,'/compress/pdf',{mode:'quality',level:'medium',...options},signal,'pdf')};
    if(ext==='jpg'||ext==='jpeg'||ext==='png'||ext==='webp'){
      const type=ext==='jpeg'?'jpg':ext;
      const defaults:Record<string,string>=type==='jpg'?{quality:'balanced',progressive:'true'}:type==='png'?{mode:'lossless',useOxipng:'true'}:{mode:'lossy',quality:'balanced',allowAnimated:'false'};
      return {file:await processFile(file,'/compress/'+type,{...defaults,...options},signal,type)};
    }
  }
  throw new Error('Unsupported operation.');
}

