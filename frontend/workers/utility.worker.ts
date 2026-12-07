import { processCodec, type CodecJob } from "../lib/utility/codec";
import type {UtilityJob,UtilityResult,WorkerReply} from "../lib/utility/jobs";

function send(message:WorkerReply){self.postMessage(message);}

async function processJob(job:UtilityJob):Promise<UtilityResult>{
  if(job.kind==="qr")return {kind:job.kind,value:await (await import("../lib/utility/qr")).generateQr(job.input,job.settings)};
  if(job.kind==="hash")return {kind:job.kind,value:await (await import("../lib/utility/hashing")).hashFile(job.file,job.algorithms,bytes=>send({progress:bytes}))};
  if(job.kind==="file-type")return {kind:job.kind,value:await (await import("../lib/utility/fileType")).inspectFileType(job.file)};
  const metadata=await import("../lib/utility/metadata");
  return job.kind==="clean" ? {kind:job.kind,value:await metadata.cleanJpeg(job.file)} :
    {kind:job.kind,value:await metadata.inspectMetadata(job.file)};
}

self.onmessage = async ({data}: MessageEvent<CodecJob|UtilityJob>) => {
  try {
    if("kind" in data){send({result:await processJob(data)});return;}
    const result = await processCodec(data);
    self.postMessage({result}, {transfer: result.bytes ? [result.bytes.buffer] : []});
  } catch (error) {
    self.postMessage({error: error instanceof Error ? error.message : "Processing failed."});
  }
};
