import { importDocx } from "./import";
self.onmessage=(event:MessageEvent<ArrayBuffer>)=>{
  try {self.postMessage({ok:true,value:importDocx(new Uint8Array(event.data))});}
  catch(error){self.postMessage({ok:false,error:error instanceof Error?error.message:"Unable to import the DOCX document."});}
};
