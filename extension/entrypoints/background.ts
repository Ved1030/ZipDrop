import { type Action } from '../lib/core';
import { clickedContext } from '../lib/contextFiles';
import { put } from '../lib/store';
import { hasAcceptedPolicies, isCurrentAcceptance, POLICY_KEY } from '../lib/policy';
import { registerDownloadRetries, startSharedDownload } from '../lib/downloadRetry';
import { downloadUrl } from '../lib/api';
import { safeFilename } from '../lib/core';
import { syncHover } from '../lib/hoverRegistration';
import { requestDriveAuth } from '../lib/driveAuthBroker';
import { openDrivePicker, registerDrivePicker } from '../lib/drivePickerManager';
import { failContextTicket, issueContextTicket, registerContextStream, revokeContextTicket } from '../lib/contextStream';
import { contextError, readContextFailure } from '../lib/contextErrors';
function scheduleHoverSync(){void syncHover().catch(()=>console.warn('ZipDrop could not update website hover actions.'));}
let creating:Promise<void>|undefined;
async function ensureOffscreen(){
  const url=chrome.runtime.getURL('offscreen.html');
  const contexts=await chrome.runtime.getContexts({contextTypes:[chrome.runtime.ContextType.OFFSCREEN_DOCUMENT],documentUrls:[url]});
  if(contexts.length) return;
  if(!creating) creating=chrome.offscreen.createDocument({url:'offscreen.html',reasons:[chrome.offscreen.Reason.BLOBS],justification:'Process user-selected files while the popup is closed.'}).finally(()=>{creating=undefined;});
  await creating;
}
function actionFrom(value:string):Action|undefined {
  return value==='share'||value==='convert'||value==='compress'?value:undefined;
}
type ContextSource={tabId:number;frameId:number};
function openWorkflow(windowId:number,action:Action,details:()=>{url?:string;name?:string;size?:number;context?:boolean}|Promise<{url?:string;name?:string;size?:number;context?:boolean}>,source?:ContextSource){
  // Keep the native API call on the original context-menu/message gesture stack.
  const opening=chrome.sidePanel.open({windowId});
  const handoff=async()=>{
    if(!await hasAcceptedPolicies())return;
    const {url,name,size,context}=await details();
    if(url){const parsed=new URL(url);if(!['https:','http:'].includes(parsed.protocol))throw new Error('Unsupported URL.');}
    const message=context&&!url?'Unable to retrieve the original file. Please download the attachment and select it manually.':undefined;
    await put('pending',{action,url,name,size,context,source,auto:true,message,created:Date.now()});
  };
  return Promise.all([opening,handoff()]).then(()=>undefined);
}
const actions=['share','convert','compress'] as const;
const roots=['zipdrop','zipdrop-attachments'] as const;
function menuTitle(action:Action){
  return action==='share'?'Share with ZipDrop (uploads file)':action[0]!.toUpperCase()+action.slice(1)+' with ZipDrop';
}
function logFailure(error:unknown){
  console.warn('ZipDrop context menu:',error instanceof Error?error.message:String(error));
}
function createMenu(properties:chrome.contextMenus.CreateProperties){
  return new Promise<void>((resolve,reject)=>{
    chrome.contextMenus.create(properties,()=>{
      const error=chrome.runtime.lastError;
      if(error)reject(new Error(error.message));else resolve();
    });
  });
}
async function registerMenus(){
  await chrome.contextMenus.removeAll();
  for(const root of roots){
    // Attachment URLs are often opaque. Filtering by filename in the URL hides
    // the menu on those sites. Page context provides a manual fallback for chips.
    const attachments=root==='zipdrop-attachments';
    const contexts:NonNullable<chrome.contextMenus.CreateProperties['contexts']>=attachments?['page']:['link','image'];
    const scope=attachments?{documentUrlPatterns:['https://chatgpt.com/*','https://chat.openai.com/*','https://mail.google.com/*','https://drive.google.com/*']}: {};
    await createMenu({id:root,title:'ZipDrop',contexts,...scope});
    for(const action of actions){
      await createMenu({id:root+'-'+action,parentId:root,title:menuTitle(action),contexts,...scope});
    }
  }
}
let menuSync:Promise<void>|undefined;
function ensureMenus(){
  if(!menuSync)menuSync=(async()=>{
    try{
      for(const root of roots){
        await chrome.contextMenus.update(root,{title:'ZipDrop'});
        for(const action of actions)await chrome.contextMenus.update(root+'-'+action,{title:menuTitle(action)});
      }
    }catch{await registerMenus();}
  })().finally(()=>{menuSync=undefined;});
  return menuSync;
}
export default defineBackground(()=>{
  registerDrivePicker();
  registerContextStream();
  // Menu entries persist in Chrome, independently of the worker lifetime.
  // Repair missing entries on worker start, including after an extension update.
  void ensureMenus().catch(logFailure);
  // Chrome can open its own sign-in tab before getAuthToken settles. If that
  // newly opened tab is closed, abandon the pending request without requiring
  // the broad "tabs" permission or reading browsing URLs.
  const authTabs=new Map<number,string>();
  chrome.tabs.onCreated.addListener(tab=>{
    const auth=requestDriveAuth.current();
    if(auth&&tab.id!==undefined&&tab.active&&Date.now()-auth.started<15000)authTabs.set(tab.id,auth.id);
  });
  chrome.tabs.onRemoved.addListener(tabId=>{
    const id=authTabs.get(tabId);authTabs.delete(tabId);
    if(id)setTimeout(()=>requestDriveAuth.cancel(id,true),750);
  });
  registerDownloadRetries();
  scheduleHoverSync();
  chrome.runtime.onStartup.addListener(scheduleHoverSync);
  chrome.permissions.onAdded.addListener(scheduleHoverSync);
  chrome.permissions.onRemoved.addListener(scheduleHoverSync);
  chrome.storage.onChanged.addListener((changes,area)=>{
    if(area==='local'&&('hoverEnabled' in changes||POLICY_KEY in changes))scheduleHoverSync();
    if(area==='local'&&POLICY_KEY in changes&&!isCurrentAcceptance(changes[POLICY_KEY]?.newValue)){
      void chrome.runtime.sendMessage({type:'policy-revoked-offscreen'}).catch(()=>undefined);
    }
  });
  chrome.runtime.onInstalled.addListener(()=>{void ensureMenus().catch(logFailure);scheduleHoverSync();});
  chrome.runtime.onStartup.addListener(()=>{void ensureMenus().catch(logFailure);});
  chrome.contextMenus.onClicked.addListener((info,tab)=>{
    const id=String(info.menuItemId);
    const action=actions.find(value=>roots.some(root=>id===root+'-'+value));
    if(!action||tab?.windowId===undefined)return;
    try{
      // Open during the user gesture, but resolve the clicked attachment before
      // considering any image URL. A Gmail preview is not the attachment.
      const opening=chrome.sidePanel.open({windowId:tab.windowId});
      const handoff=async()=>{
        if(!await hasAcceptedPolicies())return;
        const source=tab.id!==undefined?{tabId:tab.id,frameId:info.frameId||0}:undefined;
        let target:{found?:boolean;url?:string;name?:string;size?:number}|undefined;
        if(source){
          try{target=await chrome.tabs.sendMessage(source.tabId,{type:'get-context-target',linkUrl:info.linkUrl,srcUrl:info.srcUrl},{frameId:source.frameId});}
          catch{
            try{
              await chrome.scripting.executeScript({target:{tabId:source.tabId,frameIds:[source.frameId]},files:['hover.js']});
              target=await chrome.tabs.sendMessage(source.tabId,{type:'get-context-target',linkUrl:info.linkUrl,srcUrl:info.srcUrl},{frameId:source.frameId});
            }catch{/* The page may not permit extension access. */}
          }
        }
        const context=clickedContext(info);
        // srcUrl alone can be a preview. Without a resolved DOM target, only
        // an explicit file link is eligible for retrieval.
        const url=target?.found?target.url:info.srcUrl?undefined:context.candidate?context.url:undefined;
        const name=target?.found?target.name:context.name;
        if(url&&/^(blob:|data:image\/)/i.test(url)&&source){
          const token=await issueContextTicket(source.tabId,action,undefined,name);
          try{
            const result=await chrome.tabs.sendMessage(source.tabId,{type:'context-native-inline',url,action,token,name},{frameId:source.frameId});
            if(!result?.ok)await failContextTicket(source.tabId,token);
          }catch{await failContextTicket(source.tabId,token);}
          return;
        }
        await put('pending',{action,url,name,size:target?.size,context:true,source,auto:true,
          message:url?undefined:'Unable to retrieve the original file. Please download the attachment and select it manually.',created:Date.now()});
      };
      void Promise.all([opening,handoff()]).catch(logFailure);
    }catch(error){logFailure(error);}
  });
  chrome.runtime.onMessage.addListener((msg:unknown,sender,reply)=>{
    if(sender.id!==chrome.runtime.id || !msg || typeof msg!=='object') return;
    const m=msg as {type?:string;action?:string;url?:string;name?:string;size?:number;id?:string;filename?:string;reset?:boolean};
    if(m.type==='retrieve-context'){
      const request=msg as {jobId?:string;source?:ContextSource};
      const action=actionFrom(m.action||'');
      if(!sender.url?.startsWith(chrome.runtime.getURL(''))||!action||!m.url||!request.jobId||!/^[a-f0-9-]{36}$/.test(request.jobId)||!Number.isInteger(request.source?.tabId)||!Number.isInteger(request.source?.frameId)){
        reply(contextError('INVALID_REQUEST'));return;
      }
      const source=request.source!,jobId=request.jobId;
      void (async()=>{
        const token=await issueContextTicket(source.tabId,action,jobId,m.name,m.size);
        const message={type:'retrieve-context-file',url:m.url,name:m.name,size:m.size,token,jobId};
        try{
          try{return await chrome.tabs.sendMessage(source.tabId,message,{frameId:source.frameId});}
          catch{
            try{
              await chrome.scripting.executeScript({target:{tabId:source.tabId,frameIds:[source.frameId]},files:['hover.js']});
              return await chrome.tabs.sendMessage(source.tabId,message,{frameId:source.frameId});
            }catch{return contextError('SOURCE_UNAVAILABLE');}
          }
        }finally{revokeContextTicket(token);}
      })().then(result=>reply(result?.ok?{ok:true}:{ok:false,failure:readContextFailure(result?.failure)}),()=>reply(contextError('CHANNEL_FAILED')));
      return true;
    }
    if(m.type==='context-inline-error'){
      const token=(msg as {token?:string}).token;
      if(sender.tab?.id!==undefined&&typeof token==='string')void failContextTicket(sender.tab.id,token).catch(logFailure);
      reply({ok:true});return;
    }
    if(m.type==='hover-permitted'){
      const raw=sender.url||sender.tab?.url;
      let origin:string|undefined;
      try{const u=new URL(raw||'');if(['https:','http:'].includes(u.protocol))origin=u.origin+'/*';}catch{/* unsupported frame */}
      if(!origin){reply({allowed:false});return;}
      void chrome.permissions.contains({origins:[origin]}).then(allowed=>reply({allowed}),()=>reply({allowed:false}));return true;
    }
    if(m.type==='open-inline-panel'){
      const action=actionFrom(m.action||''),tab=sender.tab;
      if(!action||tab?.id===undefined){reply({ok:false});return;}
      try{
        const opening=chrome.sidePanel.open({windowId:tab.windowId});
        void Promise.all([opening,issueContextTicket(tab.id,action)]).then(([,token])=>reply({ok:true,token}),()=>reply({ok:false}));
      }catch{reply({ok:false});}
      return true;
    }
    if(m.type==='drive-picker-open'){
      const {remaining,target}=msg as {remaining?:unknown;target?:unknown};
      if(typeof remaining!=='number'||(target!=='popup'&&target!=='panel')){reply({ok:false,message:'Invalid Google Drive launch request.'});return;}
      void openDrivePicker(remaining,target).then(()=>reply({ok:true}),error=>reply({ok:false,message:error instanceof Error?error.message:'Could not open Google Drive.'}));
      return true;
    }
    if(m.type==='drive-auth-cancel'&&typeof m.id==='string'){
      requestDriveAuth.cancel(m.id);reply({ok:true});return;
    }
    if(m.type==='drive-auth'&&typeof m.id==='string'){
      void requestDriveAuth(m.reset===true,m.id).then(reply,()=>reply({ok:false,reason:'failed'}));
      return true;
    }
    if(m.type==='sync-hover'){
      void syncHover().then(()=>reply({ok:true}),()=>reply({ok:false}));return true;
    }
    if(m.type==='start-shared-download'){
      try {
        if(!m.url || !m.filename){reply({ok:false});return;}
        void startSharedDownload(downloadUrl(m.url),safeFilename(m.filename),0,false).then(()=>reply({ok:true}),()=>reply({ok:false}));
      } catch {reply({ok:false});}
      return true;
    }
    if(m.type==='start-offscreen'||m.type==='cancel-offscreen'||m.type==='query-offscreen'||m.type==='policy-revoked-offscreen') return;
    if(m.type==='check-policy'){
      void hasAcceptedPolicies().then(accepted=>reply({accepted}),()=>reply({accepted:false}));return true;
    }
    if(m.type==='open-panel'){
      const action=actionFrom(m.action||'');
      if(!action||sender.tab?.windowId===undefined){reply({ok:false});return;}
      try {
        void openWorkflow(sender.tab.windowId,action,()=>({url:m.url,name:m.name,size:m.size,context:true}),sender.tab.id!==undefined?{tabId:sender.tab.id,frameId:sender.frameId||0}:undefined).then(()=>reply({ok:true}),error=>{
          console.warn('Side panel opening failed:',error instanceof Error?error.message:String(error));reply({ok:false});
        });
      } catch(error) {
        console.warn('Side panel opening failed:',error instanceof Error?error.message:String(error));reply({ok:false});
      }
      return true;
    }
    if(m.type==='run'||m.type==='cancel'){
      void (async()=>{
        if(m.type==='run'&&!await hasAcceptedPolicies())return false;
        await ensureOffscreen();
        const result=await chrome.runtime.sendMessage({...m,type:m.type==='run'?'start-offscreen':'cancel-offscreen'});
        return Boolean(result?.ok);
      })().then(ok=>reply({ok}),()=>reply({ok:false})); return true;
    }
  });
});

