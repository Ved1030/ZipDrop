import { API, downloadUrl, type ReceivedFile } from './api';
import { MAX_BYTES, validCode, validateSize } from './core';

export type ReceivedKind='image'|'pdf'|'document'|'text';
const imageTypes:Record<string,string>={jpg:'image/jpeg',jpeg:'image/jpeg',jfif:'image/jpeg',jpe:'image/jpeg',png:'image/png',webp:'image/webp',gif:'image/gif',apng:'image/apng',bmp:'image/bmp',avif:'image/avif',svg:'image/svg+xml',heic:'image/heic',heif:'image/heif',ico:'image/x-icon',jxl:'image/jxl',tif:'image/tiff',tiff:'image/tiff'};
const documents=new Set(['doc','docx','docm','odt','rtf','txt','md','markdown','html']);
const textTypes=new Set(['txt','md','markdown','csv','json','xml','html','css','js','ts','py']);
export function receivedKind(file:Pick<ReceivedFile,'file_name'|'mime_type'>):ReceivedKind|undefined{
  const ext=file.file_name.includes('.')?file.file_name.split('.').pop()!.toLowerCase():'';
  if(ext==='pdf')return 'pdf';
  if(ext in imageTypes)return 'image';
  if(documents.has(ext)&&ext!=='txt'&&ext!=='md'&&ext!=='markdown')return 'document';
  if(textTypes.has(ext))return 'text';
  const mime=file.mime_type?.split(';')[0]?.trim().toLowerCase();
  if(!ext&&mime==='application/pdf')return 'pdf';
  if(mime?.startsWith('image/'))return 'image';
  if(mime==='application/pdf')return 'pdf';
  if(mime==='application/msword'||mime==='application/vnd.openxmlformats-officedocument.wordprocessingml.document'||mime==='application/rtf'||mime==='application/vnd.oasis.opendocument.text'||mime==='text/html')return 'document';
  if(mime==='text/plain')return 'text';
  return undefined;
}
export function receivedEditorUrl(file:ReceivedFile){
  const kind=receivedKind(file);
  // The website's existing editors accept fileUrl and filename, and type for /editor.
  const editor=kind==='image'?'/image-tools/editor':kind==='pdf'||kind==='document'||(kind==='text'&&(/\.(txt|md|markdown)$/i.test(file.file_name)||file.mime_type==='text/plain'))?'/editor':undefined;
  if(!editor)return undefined;
  const params=new URLSearchParams({fileUrl:downloadUrl(file.file_url),filename:file.file_name});
  if(editor==='/editor')params.set('type',kind==='pdf'?'pdf':'word');
  return 'https://www.getzipdrop.com'+editor+'?'+params.toString();
}
export function receivedPreviewKind(file:ReceivedFile):'image'|'pdf'|'text'|undefined{
  const kind=receivedKind(file);
  if(kind==='image'||kind==='pdf'||kind==='text')return kind;
  const ext=file.file_name.split('.').pop()?.toLowerCase()||'';
  return textTypes.has(ext)?'text':undefined;
}
async function responseFor(file:ReceivedFile,signal:AbortSignal){
  validateSize(file.file_size);
  const response=await fetch(downloadUrl(file.file_url),{signal,credentials:'omit',cache:'no-store',redirect:'error'});
  if(!response.ok||!response.body)throw new Error(response.status===410||response.status===404?'This share has expired or is unavailable.':'Could not read the received file.');
  return response;
}
async function checked(response:Response){
  if(response.ok)return response;
  const data=await response.json().catch(()=>({})) as {error?:string};
  throw new Error(data.error||'ZipDrop could not forward the file.');
}

// Forward on explicit request through the same standard upload session used by Share.
// Only one chunk is held in memory at a time.
export async function forwardReceivedFile(file:ReceivedFile,signal:AbortSignal,progress:(n:number)=>void){
  const source=await responseFor(file,signal);
  const reader=source.body!.getReader();
  const chunkSize=4*1024*1024,chunkCount=Math.max(1,Math.ceil(file.file_size/chunkSize));
  let session:{sessionId:string;uploadToken:string}|undefined;
  try{
    const response=await checked(await fetch(API+'/api/upload-session',{method:'POST',signal,
      headers:{'Content-Type':'application/x-zipdrop-standard-session+json'},
      body:JSON.stringify({transport:'standard',files:[{fileName:file.file_name,fileSize:file.file_size,mimeType:file.mime_type||'application/octet-stream',chunkSize,chunkCount}]})}));
    session=await response.json() as {sessionId:string;uploadToken:string};
    if(!session.sessionId||!session.uploadToken)throw new Error('Invalid upload session.');
    let buffer=new Uint8Array(chunkSize),filled=0,uploaded=0,index=0;
    const send=async()=>{
      await checked(await fetch(API+'/api/upload-standard-chunk/'+encodeURIComponent(session!.sessionId)+'/0/'+index,{
        method:'POST',signal,headers:{'Content-Type':'application/octet-stream','X-Upload-Token':session!.uploadToken},body:new Blob([buffer.slice(0,filled).buffer]),
      }));
      uploaded+=filled;index++;filled=0;buffer=new Uint8Array(chunkSize);
      progress(file.file_size?Math.min(99,Math.floor(uploaded/file.file_size*100)):99);
    };
    while(true){
      signal.throwIfAborted();const part=await reader.read();if(part.done)break;
      if(uploaded+filled+part.value.length>file.file_size)throw new Error('Received file size did not match.');
      let offset=0;
      while(offset<part.value.length){const length=Math.min(chunkSize-filled,part.value.length-offset);buffer.set(part.value.subarray(offset,offset+length),filled);filled+=length;offset+=length;if(filled===chunkSize)await send();}
    }
    if(uploaded+filled!==file.file_size)throw new Error('Received file size did not match.');
    if(filled||file.file_size===0)await send();
    if(index!==chunkCount)throw new Error('Received file size did not match.');
    const final=await checked(await fetch(API+'/api/upload-finalize/'+encodeURIComponent(session.sessionId),{
      method:'POST',signal,headers:{'Content-Type':'application/json','X-Upload-Token':session.uploadToken},body:JSON.stringify({transport:'standard'}),
    }));
    const data=await final.json() as {code?:string;files?:ReceivedFile[]};
    if(!data.code||!validCode(data.code)||data.files?.length!==1||data.files[0]?.file_size!==file.file_size)throw new Error('ZipDrop did not confirm the forwarded file.');
    progress(100);return data.code;
  }catch(error){
    await reader.cancel().catch(()=>undefined);
    if(session?.sessionId&&session.uploadToken)await fetch(API+'/api/upload-session/'+encodeURIComponent(session.sessionId),{method:'DELETE',headers:{'X-Upload-Token':session.uploadToken}}).catch(()=>undefined);
    throw error;
  }finally{reader.releaseLock();}
}

export async function previewReceivedFile(file:ReceivedFile,signal:AbortSignal):Promise<{text:string}|{url:string;kind:'image'|'pdf'}>{
  const kind=receivedPreviewKind(file);
  if(kind!=='image'&&kind!=='pdf'&&kind!=='text')throw new Error('Preview is unavailable for this format.');
  const response=await responseFor(file,signal);
  const reader=response.body!.getReader();
  const max=kind==='text'?128*1024:MAX_BYTES;
  const chunks:ArrayBuffer[]=[];let size=0;
  try{
    while(true){const part=await reader.read();if(part.done)break;
      const available=max-size;
      if(part.value.length>available&&kind!=='text')throw new Error('This file is too large to preview.');
      const bytes=part.value.subarray(0,available);chunks.push(new Uint8Array(bytes).buffer);size+=bytes.length;
      if(kind==='text'&&size>=max){await reader.cancel();break;}
    }
  }catch(error){await reader.cancel().catch(()=>undefined);throw error;}
  finally{reader.releaseLock();}
  if(kind==='text')return {text:new TextDecoder().decode(await new Blob(chunks).arrayBuffer())};
  const ext=file.file_name.split('.').pop()!.toLowerCase();
  const mime=kind==='pdf'?'application/pdf':imageTypes[ext]||file.mime_type?.split(';')[0]||'';
  const blob=new Blob(chunks,{type:mime});
  if(kind==='pdf'&&await blob.slice(0,5).text()!=='%PDF-')throw new Error('This file is not a valid PDF.');
  return {url:URL.createObjectURL(blob),kind};
}
