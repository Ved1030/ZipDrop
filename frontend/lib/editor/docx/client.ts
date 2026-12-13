import type { NativeImport } from "./types";
export function parseDocxInWorker(original:ArrayBuffer,signal?:AbortSignal):Promise<NativeImport>{
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL("./worker.ts",import.meta.url));
    const cleanup=()=>{clearTimeout(timer);signal?.removeEventListener("abort",abort);worker.terminate();};
    const abort=()=>{cleanup();reject(new Error("Document import cancelled."));};
    const timer=setTimeout(()=>{cleanup();reject(new Error("Document import timed out. Try a smaller DOCX document."));},25000);
    signal?.addEventListener("abort",abort,{once:true});if(signal?.aborted){abort();return;}
    worker.onmessage=event=>{cleanup();if(event.data.ok)resolve(event.data.value);else reject(new Error(event.data.error));};
    worker.onerror=()=>{cleanup();reject(new Error("The native DOCX importer could not start. Please reload or use the import rollback flag."));};
    const copy=original.slice(0);worker.postMessage(copy,[copy]);
  });
}
