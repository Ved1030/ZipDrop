export type QpdfPermissions = {print?:'none'|'low'|'full';modify?:'none'|'assembly'|'form'|'annotate'|'all';extract?:boolean;annotate?:boolean;form?:boolean;assemble?:boolean;modifyOther?:boolean};
export type QpdfResult = {bytes?:Uint8Array;warnings?:string[];stdout?:string;stderr?:string;encrypted?:boolean;needsPassword?:boolean;pdfVersion?:string;pageCount?:number|null};
let nextId=0;

export function runQpdf(op:'optimize'|'encrypt'|'decrypt'|'inspect'|'check', bytes:Uint8Array, options: {userPassword?:string;ownerPassword?:string;permissions?:QpdfPermissions;password?:string} = {}): Promise<QpdfResult> {
  return new Promise((resolve,reject)=>{
    const worker = new Worker(new URL('./qpdf.worker.ts', import.meta.url), {type:'module'});
    const id=++nextId;
    const timer=window.setTimeout(()=>{worker.terminate();reject(new Error('PDF operation timed out.'));},60_000);
    worker.onmessage=(event:MessageEvent<{id:number;ok:boolean;result?:QpdfResult;error?:string;code?:string}>)=>{
      if(event.data.id!==id)return;
      window.clearTimeout(timer);worker.terminate();
      if(event.data.ok)resolve(event.data.result || {});
      else reject(Object.assign(new Error(event.data.error || 'PDF operation failed.'), {code:event.data.code}));
    };
    worker.onerror=event=>{window.clearTimeout(timer);worker.terminate();reject(new Error(event.message || 'PDF worker failed.'));};
    const copy = new Uint8Array(bytes);
    worker.postMessage({id,op,bytes:copy,...options},[copy.buffer]);
  });
}

export async function optimizePdf(bytes:Uint8Array){const result=await runQpdf('optimize',bytes);if(!result.bytes)throw Error('QPDF did not produce an optimized PDF.');return result.bytes;}
export async function encryptPdf(bytes:Uint8Array,userPassword:string,ownerPassword:string,permissions?:QpdfPermissions){const result=await runQpdf('encrypt',bytes,{userPassword,ownerPassword,permissions});if(!result.bytes)throw Error('QPDF did not produce an encrypted PDF.');return result.bytes;}
export async function decryptPdf(bytes:Uint8Array,password:string){const result=await runQpdf('decrypt',bytes,{password});if(!result.bytes)throw Error('QPDF did not produce a decrypted PDF.');return result.bytes;}
export const inspectPdf=(bytes:Uint8Array,password?:string)=>runQpdf('inspect',bytes,{password});
export const checkPdf=(bytes:Uint8Array,password?:string)=>runQpdf('check',bytes,{password});
