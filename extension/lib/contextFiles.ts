import { actionAllowed, conversionLimit, detectFile, MAX_BYTES, safeFilename, validateSize, type Action, type FileKind } from './core';
import { readImportedFile, releaseImportedFile } from './shareImports';
import { ContextRetrievalError, failureFromError } from './contextErrors';

export type ContextFile={url?:string;name?:string;kind?:FileKind;candidate:boolean;gmail:boolean};
export function contextFileLimit(action:Action,kind?:FileKind){
  if(kind&&!actionAllowed(action,kind))throw new Error('This file does not support the selected action.');
  if(action==='convert')return conversionLimit(kind);
  if(action==='compress'&&kind&&kind!=='zip')return (kind==='pdf'?100:50)*1024*1024;
  return MAX_BYTES;
}
const mimeExtensions:Record<string,FileKind>={
  'application/pdf':'pdf','image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/svg+xml':'svg',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document':'docx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':'xlsx',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation':'pptx',
  'application/msword':'doc','application/vnd.ms-excel':'xls','application/vnd.ms-powerpoint':'ppt',
  'application/zip':'zip','application/x-zip-compressed':'zip','text/plain':'txt','text/csv':'csv','text/html':'html',
  'application/rtf':'rtf','text/rtf':'rtf',
};
const genericMimes=new Set(['','application/octet-stream','binary/octet-stream']);
export const ORIGINAL_FILE_ERROR='Unable to retrieve the original file. Please download the attachment and select it manually.';
function mimeMatches(kind:FileKind,mime:string){
  if(genericMimes.has(mime))return true;
  const actual=mimeExtensions[mime];
  return actual===kind||(actual==='zip'&&['docx','xlsx','pptx'].includes(kind));
}
export function inspectContext(url?:string,mediaType?:string):ContextFile{
  let parsed:URL;
  try{parsed=new URL(url||'');}catch{return {candidate:mediaType==='image',gmail:false};}
  const gmail=parsed.hostname==='mail.google.com';
  const params=parsed.searchParams;
  const name=['filename','fileName','name','attname'].map(key=>params.get(key)).find(Boolean)||undefined;
  const kind=detectFile(name||parsed.pathname,params.get('mimeType')||'');
  const attachment=gmail&&(['attid','realattid','attachment'].some(key=>params.has(key))||params.get('view')==='att');
  const download=/\b(download|attachment|attachments)\b/i.test(parsed.pathname);
  const fileKind=kind==='html'&&!name&&!download?undefined:kind;
  return {url:['https:','http:'].includes(parsed.protocol)?parsed.href:undefined,name,kind:fileKind,
    gmail,candidate:Boolean(fileKind||attachment||download||mediaType==='image')};
}
export function clickedContext(info:{linkUrl?:string;srcUrl?:string;mediaType?:string}){
  const link=inspectContext(info.linkUrl);
  return link.candidate?link:inspectContext(info.srcUrl,info.mediaType);
}
function responseName(header:string|null,fallback?:string){
  if(header){
    const encoded=/filename\*=UTF-8''([^;]+)/i.exec(header)?.[1];
    if(encoded){try{return safeFilename(decodeURIComponent(encoded));}catch{/* use plain filename */}}
    const plain=/filename\s*=\s*(?:"([^"]+)"|([^;]+))/i.exec(header);
    if(plain)return safeFilename((plain[1]||plain[2]||'').trim());
  }
  return fallback?safeFilename(fallback):undefined;
}
function signatureMatches(kind:FileKind,bytes:Uint8Array){
  const ascii=String.fromCharCode(...bytes);
  if(kind==='pdf')return ascii.startsWith('%PDF-');
  if(kind==='jpg')return bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff;
  if(kind==='png')return [137,80,78,71,13,10,26,10].every((b,i)=>bytes[i]===b);
  if(kind==='webp')return ascii.startsWith('RIFF')&&ascii.slice(8,12)==='WEBP';
  if(['docx','xlsx','pptx','zip'].includes(kind))return bytes[0]===0x50&&bytes[1]===0x4b;
  if(['doc','xls','ppt'].includes(kind))return [0xd0,0xcf,0x11,0xe0].every((b,i)=>bytes[i]===b);
  return true;
}
export function contextResponseInfo(response:Response,url:string,hint?:string){
  const parsed=new URL(url);
  const mime=(response.headers.get('content-type')||'').split(';')[0]!.trim().toLowerCase();
  let pathName='';
  try{pathName=decodeURIComponent(parsed.pathname.split('/').pop()||'');}catch{/* Invalid URL encoding. */}
  const fallback=hint||inspectContext(url).name||(detectFile(pathName)?pathName:'');
  const disposition=response.headers.get('content-disposition');
  const suppliedName=responseName(disposition);
  const expected=fallback?detectFile(fallback):undefined;
  if(expected&&suppliedName&&
    (detectFile(suppliedName)!==expected||Boolean(hint&&safeFilename(hint).toLowerCase()!==suppliedName.toLowerCase())))
    throw new Error(ORIGINAL_FILE_ERROR);
  let name=hint?safeFilename(hint):suppliedName||fallback||undefined;
  const expectedKind=expected||detectFile(name||'');
  if(expectedKind&&!mimeMatches(expectedKind,mime))throw new Error(ORIGINAL_FILE_ERROR);
  if(/(^|\/)(accounts\.google\.com|login\.microsoftonline\.com)(\/|$)/i.test(response.url))
    throw new Error('Sign in to the website before importing this attachment.');
  if((mime==='text/html'||mime==='application/xhtml+xml')&&
    (parsed.hostname==='mail.google.com'||!name?.toLowerCase().endsWith('.html')||!suppliedName||!/^attachment\b/i.test(disposition||'')))
    throw new Error('This link returned a web page or sign-in screen instead of the attachment.');
  if(!name||!detectFile(name)){
    const kind=mimeExtensions[mime];
    if(!kind)throw new Error('The attachment file type could not be determined.');
    name=(name?name.replace(/\.[^.]+$/,''):'attachment')+'.'+kind;
  }
  if(!detectFile(name,mime))throw new Error('This attachment type is not supported.');
  const encoding=response.headers.get('content-encoding');
  const length=(!encoding||encoding==='identity')?Number(response.headers.get('content-length')||0):0;
  if(length>MAX_BYTES)throw new Error('File size limit exceeded.');
  validateSize(length);
  return {name,mime,length};
}
async function validateZipOrOffice(file:File,kind:FileKind){
  const tail=new Uint8Array(await file.slice(Math.max(0,file.size-65557)).arrayBuffer());
  const view=new DataView(tail.buffer,tail.byteOffset,tail.byteLength);
  for(let i=tail.length-22;i>=0;i--){
    if(view.getUint32(i,true)!==0x06054b50||i+22+view.getUint16(i+20,true)!==tail.length)continue;
    const directorySize=view.getUint32(i+12,true),offset=view.getUint32(i+16,true);
    const end=file.size-tail.length+i;
    if(offset+directorySize>end||offset>file.size)return false;
    if(kind==='zip')return true;
    if(directorySize===0||offset===0xffffffff||directorySize===0xffffffff)return false;
    // OOXML packages must contain their own document part, not merely ZIP bytes.
    const directory=new Uint8Array(await file.slice(offset,offset+Math.min(directorySize,1024*1024)).arrayBuffer());
    const text=new TextDecoder('latin1').decode(directory);
    const part=kind==='docx'?'word/':kind==='xlsx'?'xl/':'ppt/';
    return text.includes('[Content_Types].xml')&&text.includes(part);
  }
  return false;
}
export async function validateContextFile(file:File,expectedName?:string){
  const kind=detectFile(file.name,file.type);
  if(!kind)throw new Error('This attachment type is not supported.');
  if(expectedName&&(detectFile(expectedName)!==kind||safeFilename(expectedName)!==file.name))throw new Error(ORIGINAL_FILE_ERROR);
  const mime=file.type.split(';')[0]!.trim().toLowerCase();
  if(!mimeMatches(kind,mime))throw new Error(ORIGINAL_FILE_ERROR);
  const head=new Uint8Array(await file.slice(0,16).arrayBuffer());
  const start=String.fromCharCode(...head).trimStart().toLowerCase();
  if(kind!=='html'&&/^(<!doctype html|<html|<head|<body|<form)/.test(start))
    throw new Error('This link returned a web page or sign-in screen instead of the attachment.');
  if(!signatureMatches(kind,head))throw new Error(ORIGINAL_FILE_ERROR);
  if(kind==='pdf'){
    const tail=await file.slice(Math.max(0,file.size-65536)).text();
    if(!/%%EOF\s*$/.test(tail))throw new Error(ORIGINAL_FILE_ERROR);
  }
  if(['zip','docx','xlsx','pptx'].includes(kind)&&!await validateZipOrOffice(file,kind))throw new Error(ORIGINAL_FILE_ERROR);
  if(kind==='png'){
    const tail=new Uint8Array(await file.slice(-12).arrayBuffer());
    if(tail.length!==12||String.fromCharCode(...tail.slice(4,8))!=='IEND')throw new Error(ORIGINAL_FILE_ERROR);
  }
  if(kind==='jpg'){
    const tail=new Uint8Array(await file.slice(-2).arrayBuffer());
    if(tail[0]!==0xff||tail[1]!==0xd9)throw new Error(ORIGINAL_FILE_ERROR);
  }
  if(kind==='webp'){
    if(head.length<12||new DataView(head.buffer,head.byteOffset,head.byteLength).getUint32(4,true)+8!==file.size)throw new Error(ORIGINAL_FILE_ERROR);
  }
}
export async function fetchContextFile(url:string,hint?:string,signal?:AbortSignal,progress:(bytes:number)=>void=()=>undefined,action?:Action,expectedSize?:number,authorized=false):Promise<File>{
  let parsed:URL;
  try{parsed=new URL(url);}catch(error){if(authorized)throw new ContextRetrievalError('INVALID_REQUEST');throw error;}
  if(!['https:','http:'].includes(parsed.protocol)||parsed.username||parsed.password)throw authorized?new ContextRetrievalError('INVALID_REQUEST'):new Error('This attachment cannot be accessed. Select the file manually.');
  async function permitted(target:URL){
    if(!['https:','http:'].includes(target.protocol)||target.username||target.password)return false;
    try{return await chrome.permissions.contains({origins:[target.origin+'/*']});}catch{return false;}
  }
  if(authorized&&!await permitted(parsed))throw new ContextRetrievalError('PERMISSION_REQUIRED');
  let response:Response;
  const authenticated=['mail.google.com','mail-attachment.googleusercontent.com','drive.usercontent.google.com','chatgpt.com','chat.openai.com','drive.google.com','docs.google.com'].includes(parsed.hostname);
  try{response=await fetch(parsed.href,{redirect:'follow',credentials:authenticated?'include':'omit',signal});}
  catch(error){
    if(authorized)throw new ContextRetrievalError(signal?.aborted?'CANCELLED':failureFromError(error,'FETCH_FAILED').code);
    signal?.throwIfAborted();throw new Error('The attachment could not be accessed from this browser.');
  }
  if(authorized&&response.url){
    const finalUrl=new URL(response.url);
    if(!await permitted(finalUrl)){await response.body?.cancel();throw new ContextRetrievalError('REDIRECT_NOT_PERMITTED');}
  }
  if(!response.ok||!response.body){
    if(authorized)throw new ContextRetrievalError(response.status===401||response.status===403?'AUTH_REQUIRED':'HTTP_ERROR');
    throw new Error('The attachment is unavailable or requires sign-in. Download it first, then choose the file manually.');
  }
  let info:ReturnType<typeof contextResponseInfo>;
  try{info=contextResponseInfo(response,url,hint);}
  catch(error){await response.body.cancel();if(authorized)throw new ContextRetrievalError(failureFromError(error,'INVALID_CONTENT').code);throw error;}
  const {name,mime,length}=info;
  if(expectedSize!==undefined&&length&&expectedSize!==length){await response.body.cancel();throw authorized?new ContextRetrievalError('INVALID_CONTENT'):new Error(ORIGINAL_FILE_ERROR);}
  const limit=action?contextFileLimit(action,detectFile(name,mime)):MAX_BYTES;
  if(length>limit){await response.body.cancel();throw authorized?new ContextRetrievalError('SIZE_LIMIT'):new Error('File size limit exceeded.');}
  let file:File;
  try{
    file=await readImportedFile(response,name,mime,MAX_BYTES,signal||new AbortController().signal,bytes=>{
      if(bytes>limit)throw authorized?new ContextRetrievalError('SIZE_LIMIT'):new Error('File size limit exceeded.');
      progress(bytes);
    });
  }catch(error){
    if(authorized)throw new ContextRetrievalError(signal?.aborted?'CANCELLED':failureFromError(error,'TRANSFER_FAILED').code);
    throw error;
  }
  try{
    if((length&&file.size!==length)||(expectedSize!==undefined&&file.size!==expectedSize))throw new Error(ORIGINAL_FILE_ERROR);
    await validateContextFile(file,hint);
  }catch(error){await releaseImportedFile(file);if(authorized)throw new ContextRetrievalError('INVALID_CONTENT');throw error;}
  return file;
}
