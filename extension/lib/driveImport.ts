import { readImportedFile, releaseImportedFile } from './shareImports';
import { MAX_BYTES } from './core';
import { ShareSizeError, totalFileSize } from './shareFilesPolicy';
import { driveAuthMessage, type DriveAuthResult } from './driveAuthBroker';

export type DriveFile={id:string;name:string;mimeType:string;size?:string;capabilities?:{canDownload?:boolean}};
const exports:Record<string,[string,string]>={
  'application/vnd.google-apps.document':['application/vnd.openxmlformats-officedocument.wordprocessingml.document','.docx'],
  'application/vnd.google-apps.spreadsheet':['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','.xlsx'],
  'application/vnd.google-apps.presentation':['application/vnd.openxmlformats-officedocument.presentationml.presentation','.pptx'],
};
declare const __ZIPDROP_DRIVE_CONFIGURED__:boolean;
export const driveConfigured=typeof __ZIPDROP_DRIVE_CONFIGURED__!=='undefined'&&__ZIPDROP_DRIVE_CONFIGURED__;
export async function driveToken(signal:AbortSignal,reset=false){
  if(!driveConfigured)throw new Error('Google Drive requires an extension OAuth client ID. Contact the extension publisher.');
  signal.throwIfAborted();
  // The service worker owns the native prompt, so closing the popup cannot
  // strand the dialog's loading state. Aborting only stops this caller waiting.
  const id=crypto.randomUUID();
  let abort:()=>void=()=>{};
  const cancelled=new Promise<never>((_,reject)=>{
    abort=()=>{
      void chrome.runtime.sendMessage({type:'drive-auth-cancel',id}).catch(()=>undefined);
      reject(signal.reason||new DOMException('Cancelled','AbortError'));
    };
    signal.addEventListener('abort',abort,{once:true});
  });
  try{
    const result=await Promise.race([
      (chrome.runtime.sendMessage({type:'drive-auth',id,reset}) as Promise<DriveAuthResult>)
        .catch(()=>{throw new Error('Google Drive authorization could not be started. Please try again.');}),
      cancelled,
    ]);
    signal.throwIfAborted();
    if(!result)throw new Error(driveAuthMessage('failed'));
    if(!result.ok)throw new Error(driveAuthMessage(result.reason));
    return result.token;
  }finally{signal.removeEventListener('abort',abort);}
}
async function driveFetch(url:string,token:string,signal:AbortSignal){
  let response:Response;
  try{response=await fetch(url,{headers:{Authorization:'Bearer '+token},signal});}
  catch{signal.throwIfAborted();throw new Error('Could not connect to Google Drive. Check your connection and try again.');}
  if(!response.ok)throw new Error(response.status===401?'Google authorization expired. Reconnect and try again.':'Google Drive could not access this file.');
  return response;
}
export async function getPickedDriveFiles(ids:string[],token:string,signal:AbortSignal){
  const result:DriveFile[]=[];
  for(const id of ids){
    const response=await driveFetch('https://www.googleapis.com/drive/v3/files/'+encodeURIComponent(id)+'?fields=id,name,mimeType,size,capabilities(canDownload)&supportsAllDrives=true',token,signal);
    const file=await response.json() as DriveFile;
    if(file.id!==id||!file.name||!file.mimeType||file.capabilities?.canDownload===false||
      (file.mimeType.startsWith('application/vnd.google-apps.')&&!exports[file.mimeType])){
      throw new Error('A selected Google Drive file cannot be downloaded.');
    }
    result.push(file);
  }
  return result;
}
export async function listDriveFiles(token:string,page:string,signal:AbortSignal){
  const query=new URLSearchParams({q:"trashed = false and mimeType != 'application/vnd.google-apps.folder'",fields:'nextPageToken,files(id,name,mimeType,size,capabilities(canDownload))',pageSize:'100',orderBy:'name',supportsAllDrives:'true',includeItemsFromAllDrives:'true'});
  if(page)query.set('pageToken',page);
  const response=await driveFetch('https://www.googleapis.com/drive/v3/files?'+query,token,signal);
  const data=await response.json() as {files?:DriveFile[];nextPageToken?:string};
  return {files:(data.files||[]).filter(f=>f.capabilities?.canDownload!==false&&(!f.mimeType.startsWith('application/vnd.google-apps.')||!!exports[f.mimeType])),next:data.nextPageToken||''};
}
export async function importDriveFiles(items:DriveFile[],token:string,remaining:number,signal:AbortSignal,progress:(name:string,bytes:number)=>void){
  const files:File[]=[];
  try{
    const known=items.reduce((n,f)=>n+Number(f.size||0),0);
    if(known>remaining)throw new ShareSizeError(MAX_BYTES-remaining+known);
    for(const item of items){
      signal.throwIfAborted();
      const format=exports[item.mimeType];
      const url='https://www.googleapis.com/drive/v3/files/'+encodeURIComponent(item.id)+(format?'/export?mimeType='+encodeURIComponent(format[0]):'?alt=media&supportsAllDrives=true');
      const response=await driveFetch(url,token,signal);
      const name=item.name+(format&&!item.name.toLowerCase().endsWith(format[1])?format[1]:'');
      const file=await readImportedFile(response,name,format?.[0]||item.mimeType,remaining-totalFileSize(files),signal,n=>progress(name,n));
      files.push(file);
    }
    signal.throwIfAborted();return files;
  }catch(error){
    await Promise.all(files.map(releaseImportedFile));throw error;
  }
}
