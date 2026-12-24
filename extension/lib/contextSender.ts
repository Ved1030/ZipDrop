import { ContextRetrievalError, readContextFailure } from './contextErrors';

// The receiving extension worker requests one chunk at a time.
export async function transferContextResponse(response:Response,token:string,name:string,mime:string,signal?:AbortSignal){
  if(!response.body)throw new Error('The attachment has no readable content.');
  const port=chrome.runtime.connect({name:'zipdrop-context-file'});
  const reader=response.body.getReader();
  // Fetch exposes decoded bytes, while Content-Length can describe the encoded body.
  const encoding=response.headers.get('content-encoding');
  const size=(!encoding||encoding==='identity')?Number(response.headers.get('content-length')||0)||undefined:undefined;
  let chunk:Uint8Array|undefined,offset=0;
  const cancel=()=>{void reader.cancel().catch(()=>undefined);try{port.disconnect();}catch{/* closed */}};
  signal?.addEventListener('abort',cancel,{once:true});
  try{
    signal?.throwIfAborted();
    await new Promise<void>((resolve,reject)=>{
      let complete=false;
      port.onDisconnect.addListener(()=>{if(!complete)reject(new Error('Attachment transfer interrupted.'));});
      port.onMessage.addListener((message:{type:string;failure?:unknown})=>{
        if(message.type==='complete'){complete=true;resolve();return;}
        if(message.type==='error'){reject(new ContextRetrievalError(readContextFailure(message.failure).code));return;}
        if(message.type!=='pull')return;
        void (async()=>{
          if(!chunk||offset===chunk.length){
            const part=await reader.read();
            if(part.done){port.postMessage({type:'end'});return;}
            chunk=part.value;offset=0;
          }
          const part=chunk.slice(offset,offset+48000);offset+=part.length;
          let binary='';for(const byte of part)binary+=String.fromCharCode(byte);
          port.postMessage({type:'chunk',data:btoa(binary)});
        })().catch(error=>{port.disconnect();reject(error);});
      });
      port.postMessage({type:'start',token,name,mime,size});
    });
  }finally{
    signal?.removeEventListener('abort',cancel);
    void reader.cancel().catch(()=>undefined);try{port.disconnect();}catch{/* closed */}
  }
}
