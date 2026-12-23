import { detectFile, MAX_BYTES, safeFilename, validateSize, type FileKind } from './core';

export type ContextFile={url?:string;name?:string;kind?:FileKind;candidate:boolean;gmail:boolean};
const mimeExtensions:Record<string,FileKind>={
  'application/pdf':'pdf','image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/svg+xml':'svg',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document':'docx',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':'xlsx',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation':'pptx',
  'application/msword':'doc','application/vnd.ms-excel':'xls','application/vnd.ms-powerpoint':'ppt',
  'application/zip':'zip','text/plain':'txt','text/csv':'csv','text/html':'html',
};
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
export async function fetchContextFile(url:string,hint?:string,signal?:AbortSignal):Promise<File>{
  const parsed=new URL(url);
  if(!['https:','http:'].includes(parsed.protocol))throw new Error('This attachment cannot be accessed. Select the file manually.');
  const gmail=parsed.hostname==='mail.google.com';
  let response:Response;
  try{response=await fetch(parsed.href,{redirect:'error',credentials:gmail?'include':'omit',signal});}
  catch{throw new Error('The attachment could not be accessed. Download it first, then choose the file manually.');}
  if(!response.ok||!response.body)throw new Error('The attachment is unavailable or requires sign-in. Download it first, then choose the file manually.');
  const mime=(response.headers.get('content-type')||'').split(';')[0]!.trim().toLowerCase();
  const disposition=response.headers.get('content-disposition');
  const fallback=hint||inspectContext(url).name||decodeURIComponent(parsed.pathname.split('/').pop()||'');
  let name=responseName(disposition,fallback);
  const mimeKind=mimeExtensions[mime];
  // Gmail and sign-in pages often return HTTP 200 HTML instead of the file.
  if((mime==='text/html'||mime==='application/xhtml+xml')&&(gmail||!name?.toLowerCase().endsWith('.html')))
    throw new Error('This link returned a web page or sign-in screen. Download the attachment first, then choose the file manually.');
  if(!name||!detectFile(name)){
    if(!mimeKind)throw new Error('The file type could not be determined. Choose the downloaded file manually.');
    name=(name?name.replace(/\.[^.]+$/,''):'attachment')+'.'+mimeKind;
  }
  const kind=detectFile(name,mime);
  if(!kind)throw new Error('This attachment type is not supported.');
  const length=Number(response.headers.get('content-length')||0);
  validateSize(length);
  const reader=response.body.getReader();const chunks:ArrayBuffer[]=[];let size=0;
  while(true){
    const part=await reader.read();if(part.done)break;
    size+=part.value.byteLength;
    if(size>MAX_BYTES){await reader.cancel();validateSize(size);}
    chunks.push(new Uint8Array(part.value).buffer);
  }
  if(!size)throw new Error('The attachment is empty. Choose a downloaded file manually.');
  const file=new File(chunks,name,{type:mime});
  const head=new Uint8Array(await file.slice(0,16).arrayBuffer());
  const start=String.fromCharCode(...head).trimStart().toLowerCase();
  if((gmail||kind!=='html')&&/^(<!doctype html|<html|<head|<body|<form)/.test(start))
    throw new Error('This link returned a web page or sign-in screen. Download the attachment first, then choose the file manually.');
  if(!signatureMatches(kind,head))throw new Error('The link did not return the expected file. Download it first, then choose the file manually.');
  return file;
}
