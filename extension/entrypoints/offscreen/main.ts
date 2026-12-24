import { CONVERSIONS, type Operation, validateSize } from '../../lib/core';
import { get, put, remove } from '../../lib/store';
import { runServerOperation, shareFiles } from '../../lib/api';
import { archiveOperation, createArchive } from '../../lib/archive';
const running=new Map<string,AbortController>();
async function policyAccepted():Promise<boolean>{
  const result=await chrome.runtime.sendMessage({type:'check-policy'});
  return result?.accepted===true;
}
async function execute(id:string){
  if(running.has(id)) return;
  if(!await policyAccepted())return;
  if(running.has(id))return;
  const op=await get<Operation & {capId?:string;options?:Record<string,string>}>('op:'+id);
  const selected=op?.action==='share'?await get<File[]>('files:'+id):undefined;
  const file=selected?.[0]||await get<File>('file:'+id);
  if(!op || op.state!=='running'||!file) return;
  const controller=new AbortController(); running.set(id,controller);
  try{
    validateSize(file.size);
    const cap=CONVERSIONS.find(c=>c.id===op.capId);
    if(op.action==='compress' && /\.zip$/i.test(file.name) && op.options?.archive!=='true'){
      const files=await archiveOperation(file,controller.signal);
      controller.signal.throwIfAborted();
      await put('outputs:'+id,files);
      await put('op:'+id,{...op,state:'complete',outputName:files.length+' extracted files',outputSize:files.reduce((n,f)=>n+f.size,0)});
      return;
    }
    const result=op.action==='share'
      ? {share:await shareFiles(selected||[file],controller.signal,n=>put('op:'+id,{...op,progress:n}))}
      : op.action==='compress' && op.options?.archive==='true'
      ? {file:await createArchive(file,controller.signal)}
      : await runServerOperation(op,file,cap,op.options||{},controller.signal);
    controller.signal.throwIfAborted();
    if('share' in result && result.share) await put('op:'+id,{...op,state:'complete',...result.share});
    else if('file' in result && result.file){
      await put('output:'+id,result.file);
      await put('op:'+id,{...op,state:'complete',outputName:result.file.name,outputSize:result.file.size,originalSize:file.size});
    }
  }catch(error){
    await put('op:'+id,{...op,state:controller.signal.aborted?'cancelled':'error',message:controller.signal.aborted?'Cancelled.':error instanceof Error?error.message:'Processing failed.'});
  }finally{
    running.delete(id); await remove('file:'+id); await remove('files:'+id);
  }
}
chrome.runtime.onMessage.addListener((m,sender,reply)=>{
  if(sender.id===chrome.runtime.id&&m?.type==='policy-revoked-offscreen'){
    for(const controller of running.values())controller.abort();
    reply({ok:true});return;
  }
  if(sender.id!==chrome.runtime.id || !m || typeof m.id!=='string' || !/^[a-f0-9-]{36}$/.test(m.id)) return;
  if(m.type==='start-offscreen'){
    void policyAccepted().then(accepted=>{
      if(accepted)void execute(m.id).catch(()=>undefined);
      reply({ok:accepted});
    },()=>reply({ok:false}));
    return true;
  }
  if(m.type==='cancel-offscreen'){running.get(m.id)?.abort();reply({ok:true});}
  if(m.type==='query-offscreen')reply({running:running.has(m.id)});
});

