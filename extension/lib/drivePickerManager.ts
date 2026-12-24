import { getPickedDriveFiles, importDriveFiles } from './driveImport';
import { releaseImportedFile } from './shareImports';
import { put, remove } from './store';
import { MAX_BYTES } from './core';
import { PICKER_ORIGIN, PICKER_PATH, PICKER_RESULT, PICKER_SESSION, validPickerIds, validPickerSender, type PickerSession, type PickerTarget } from './drivePickerProtocol';

let importing:AbortController|undefined;
const read=async()=> (await chrome.storage.session.get(PICKER_SESSION))[PICKER_SESSION] as PickerSession|undefined;
const save=async(session:PickerSession)=>chrome.storage.session.set({[PICKER_SESSION]:session});

export async function openDrivePicker(remaining:number,target:PickerTarget){
  if(!Number.isSafeInteger(remaining)||remaining<0||remaining>MAX_BYTES)throw new Error('Invalid available file size.');
  if(target!=='popup'&&target!=='panel')throw new Error('Invalid Google Drive destination.');
  const previous=await read();
  if(previous&&['opening','picking','importing','complete'].includes(previous.state))throw new Error('A Google Drive selection is already open.');
  const session:PickerSession={id:crypto.randomUUID(),remaining,target,state:'opening'};
  await save(session);
  try{
    const url=new URL(PICKER_PATH,PICKER_ORIGIN);
    url.hash=new URLSearchParams({extension:chrome.runtime.id,operation:session.id}).toString();
    const window=await chrome.windows.create({url:url.href,type:'popup',width:1050,height:760});
    if(window?.id===undefined)throw new Error('Could not open Google Drive.');
    await save({...session,windowId:window.id,state:'picking'});
  }catch(error){
    const detail=error instanceof Error?error.message:'Chrome did not create a window.';
    const message='Could not create the Google Drive window. '+detail;
    await save({...session,state:'error',message});
    throw new Error(message);
  }
}

export function registerDrivePicker(){
  chrome.windows.onRemoved.addListener(windowId=>{
    void (async()=>{
      const session=await read();
      if(session?.windowId!==windowId||!['picking','importing'].includes(session.state))return;
      importing?.abort();
      await save({...session,state:'error',message:'Google Drive connection cancelled. Please try again.'});
    })();
  });
  chrome.runtime.onMessageExternal.addListener((message:unknown,sender,reply)=>{
    if(!message||typeof message!=='object')return;
    const m=message as {type?:string;operation?:unknown;ids?:unknown;token?:unknown};
    if(m.type!=='zipdrop-picker-selected')return;
    void (async()=>{
      const session=await read();
      if(!validPickerSender(sender.url,sender.tab?.windowId,session,m.operation)||!session||session.state!=='picking'||
        !validPickerIds(m.ids)||typeof m.token!=='string'||m.token.length<10||m.token.length>8192||importing){
        reply({ok:false});return;
      }
      const controller=new AbortController();importing=controller;
      let files:File[]=[];
      try{
        await save({...session,state:'importing'});
        const items=await getPickedDriveFiles(m.ids,m.token,controller.signal);
        files=await importDriveFiles(items,m.token,session.remaining,controller.signal,()=>{});
        controller.signal.throwIfAborted();
        await put(PICKER_RESULT,files);
        controller.signal.throwIfAborted();
        await save({...session,state:'complete'});
        reply({ok:true});
        // The window was created by Chrome, so window.close() is not always
        // permitted by the page. Close it after the response has been sent.
        if(session.windowId!==undefined){
          const windowId=session.windowId;
          setTimeout(()=>{void chrome.windows.remove(windowId).catch(()=>undefined);},500);
        }
      }catch(error){
        await Promise.all(files.map(releaseImportedFile));
        await remove(PICKER_RESULT).catch(()=>undefined);
        const message=controller.signal.aborted?'Google Drive connection cancelled. Please try again.':
          error instanceof Error?error.message:'Google Drive import failed. Please try again.';
        await save({...session,state:'error',message});
        reply({ok:false});
      }finally{if(importing===controller)importing=undefined;}
    })().catch(()=>reply({ok:false}));
    return true;
  });
}
