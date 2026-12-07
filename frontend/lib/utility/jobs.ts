import type {HashAlgorithm,hashFile} from "./hashing";
import type {inspectFileType} from "./fileType";
import type {inspectMetadata} from "./metadata";
import type {generateQr,QrInput,QrSettings} from "./qr";

export type UtilityJob =
  | {kind:"hash";file:File;algorithms:HashAlgorithm[]}
  | {kind:"file-type"|"metadata"|"clean";file:File}
  | {kind:"qr";input:QrInput;settings:QrSettings};

export type UtilityResult =
  | {kind:"hash";value:Awaited<ReturnType<typeof hashFile>>}
  | {kind:"file-type";value:Awaited<ReturnType<typeof inspectFileType>>}
  | {kind:"metadata";value:Awaited<ReturnType<typeof inspectMetadata>>}
  | {kind:"clean";value:File}
  | {kind:"qr";value:Awaited<ReturnType<typeof generateQr>>};

export type WorkerReply = {result:UtilityResult}|{error:string}|{progress:number};
