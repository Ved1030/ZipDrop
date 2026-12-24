import { MAX_BYTES, validateSize } from './core';

export const SHARE_LIMIT_MESSAGE='The combined size of your selected files exceeds 1 GB. Please remove some files or select smaller files.';
export class ShareSizeError extends Error {
  constructor(public readonly attemptedSize:number){super(SHARE_LIMIT_MESSAGE);}
}
export function totalFileSize(files:readonly Pick<File,'size'>[]){
  return files.reduce((sum,file)=>sum+file.size,0);
}
export function validateShareFiles(files:readonly Pick<File,'size'>[]){
  if(!files.length)throw new Error('Select at least one file.');
  const total=totalFileSize(files);
  if(total>MAX_BYTES)throw new ShareSizeError(total);
  for(const file of files)validateSize(file.size);
  if(!Number.isSafeInteger(total))throw new Error('Invalid combined file size.');
  return total;
}
