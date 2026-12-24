import { MAX_BYTES, type Action, safeFilename, detectFile } from './core';
import { hasAcceptedPolicies } from './policy';
import { put } from './store';
import { readImportedFile } from './shareImports';
import { releaseImportedFile } from './shareImports';
import { contextFileLimit, validateContextFile } from './contextFiles';
import { ShareSizeError } from './shareFilesPolicy';
import { contextFailure, failureFromError, type ContextCode } from './contextErrors';

type Ticket={tabId:number;action:Action;created:number;jobId?:string;expectedName?:string;expectedSize?:number};
const tickets=new Map<string,Ticket>();
export function revokeContextTicket(token:string){tickets.delete(token);}
export async function failContextTicket(tabId:number,token:string){
  const ticket=tickets.get(token);
  if(!ticket||ticket.tabId!==tabId)return;
  tickets.delete(token);
  await put('pending',{action:ticket.action,context:true,message:'Unable to retrieve the original file. Please download the attachment and select it manually.',created:Date.now()});
}
export async function issueContextTicket(tabId:number,action:Action,jobId?:string,expectedName?:string,expectedSize?:number){
  if(!await hasAcceptedPolicies())throw new Error('Policy acceptance required.');
  const token=crypto.randomUUID();
  tickets.set(token,{tabId,action,jobId,expectedName,expectedSize,created:Date.now()});
  setTimeout(()=>tickets.delete(token),60000);
  return token;
}
export function registerContextStream(){
  chrome.runtime.onConnect.addListener(port=>{
    if(port.name!=='zipdrop-context-file'||port.sender?.id!==chrome.runtime.id||port.sender.tab?.id===undefined)return;
    const tabId=port.sender.tab.id;
    const abort=new AbortController();
    let streamController:ReadableStreamDefaultController<Uint8Array>|undefined;
    let started=false, ended=false;
    const fail=()=>{if(!ended){abort.abort();try{streamController?.error(new Error('Import interrupted.'));}catch{/* already closed */}}};
    port.onDisconnect.addListener(fail);
    port.onMessage.addListener((message:unknown)=>{
      if(!message||typeof message!=='object'){fail();return;}
      const m=message as {type?:string;token?:string;name?:string;mime?:string;size?:number;data?:string};
      if(m.type==='start'&&!started){
        const ticket=m.token?tickets.get(m.token):undefined;
        if(!ticket||ticket.tabId!==tabId||Date.now()-ticket.created>60000||!m.name||(m.size!==undefined&&(!Number.isSafeInteger(m.size)||m.size<=0||m.size>MAX_BYTES))){fail();port.disconnect();return;}
        tickets.delete(m.token!);started=true;
        const stream=new ReadableStream<Uint8Array>({
          start(controller){streamController=controller;},
          pull(){port.postMessage({type:'pull'});},
          cancel(){abort.abort();},
        },{highWaterMark:0});
        let stage:ContextCode='TRANSFER_FAILED';
        void (async()=>{
          const response=new Response(stream,{headers:m.size?{'content-length':String(m.size)}:{}});
          const limit=contextFileLimit(ticket.action,detectFile(m.name!,m.mime));
          if(m.size&&m.size>limit)throw new Error('File size limit exceeded.');
          let last=0;
          const file=await readImportedFile(response,safeFilename(m.name!),m.mime||'application/octet-stream',MAX_BYTES,abort.signal,bytes=>{
            if(bytes>limit)throw new Error('File size limit exceeded.');
            if(ticket.jobId&&Date.now()-last>150){last=Date.now();void chrome.runtime.sendMessage({type:'context-progress',jobId:ticket.jobId,bytes,total:m.size}).catch(()=>undefined);}
          });
          try{
            stage='INVALID_CONTENT';
            if(m.size&&file.size!==m.size)throw new Error('Incomplete import.');
            if(ticket.expectedSize!==undefined&&file.size!==ticket.expectedSize)throw new Error('Incomplete import.');
            await validateContextFile(file,ticket.expectedName);
            stage='STORAGE_FAILED';
            if(ticket.jobId)await put('context-file:'+ticket.jobId,file);
            else await put('pending',{action:ticket.action,file,context:true,auto:true,created:Date.now()});
          }catch(error){await releaseImportedFile(file);throw error;}
          ended=true;port.postMessage({type:'complete'});port.disconnect();
        })().catch(async(error)=>{
          const failure=error instanceof ShareSizeError||(error instanceof Error&&error.message==='File size limit exceeded.')?contextFailure('SIZE_LIMIT'):failureFromError(error,stage);
          if(ticket.jobId&&!abort.signal.aborted)await put('context-error:'+ticket.jobId,failure);
          if(!abort.signal.aborted&&!ticket.jobId)await put('pending',{action:ticket.action,context:true,message:error instanceof Error&&error.message==='File size limit exceeded.'?error.message:'This attachment could not be imported. Save it first, then choose the file manually.',created:Date.now()});
          ended=true;try{port.postMessage({type:'error',failure});port.disconnect();}catch{/* disconnected */}
        });
      }else if(m.type==='chunk'&&started&&streamController&&typeof m.data==='string'&&m.data.length<=65536){
        try{const binary=atob(m.data);streamController.enqueue(Uint8Array.from(binary,c=>c.charCodeAt(0)));}catch{fail();}
      }else if(m.type==='end'&&started){try{streamController?.close();}catch{fail();}}
      else fail();
    });
  });
}
