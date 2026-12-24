import { actionAllowed, type Action, type FileKind } from '../lib/core';
import { clickedContext } from '../lib/contextFiles';
import { put } from '../lib/store';
import { hasAcceptedPolicies, isCurrentAcceptance, POLICY_KEY } from '../lib/policy';
import { registerDownloadRetries, startSharedDownload } from '../lib/downloadRetry';
import { downloadUrl } from '../lib/api';
import { safeFilename } from '../lib/core';
import { syncHover } from '../lib/hoverRegistration';
import { requestDriveAuth } from '../lib/driveAuthBroker';
import { openDrivePicker, registerDrivePicker } from '../lib/drivePickerManager';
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
function openWorkflow(windowId:number,action:Action,details:()=>{url?:string;name?:string;context?:boolean}){
  // Keep the native API call on the original context-menu/message gesture stack.
  const opening=chrome.sidePanel.open({windowId});
  const handoff=async()=>{
    if(!await hasAcceptedPolicies())return;
    const {url,name,context}=details();
    if(url){const parsed=new URL(url);if(!['https:','http:'].includes(parsed.protocol))throw new Error('Unsupported URL.');}
    const message=context&&!url?'This file is not directly accessible. Download it from the website, then choose the file manually.':undefined;
    await put('pending',{action,url,name,context,message,created:Date.now()});
  };
  return Promise.all([opening,handoff()]).then(()=>undefined);
}
const actions=['share','convert','compress'] as const;
const roots=['zipdrop','zipdrop-image','zipdrop-gmail'] as const;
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
  const kinds:FileKind[]=['pdf','jpg','png','webp','docx','doc','xlsx','xls','pptx','ppt','csv','txt','html','rtf','svg','zip'];
  const patterns=(action:Action,images=false)=>{
    const extensions=kinds.filter(kind=>actionAllowed(action,kind)&&kind!=='html'&&(!images||['jpg','png','webp','svg'].includes(kind)))
      .flatMap(kind=>kind==='jpg'?['jpg','jpeg']:[kind]);
    return extensions.flatMap(ext=>['https://*/*.'+ext+'*','http://*/*.'+ext+'*']);
  };
  const attachments=['https://mail.google.com/*attid=*','https://mail.google.com/*realattid=*','https://mail.google.com/*view=att*'];
  const downloads=['https://*/*download*','http://*/*download*','https://*/*attachment*','http://*/*attachment*'];
  for(const root of roots){
    const gmail=root==='zipdrop-gmail';
    const image=root==='zipdrop-image';
    const contexts:NonNullable<chrome.contextMenus.CreateProperties['contexts']>=gmail?['page']:image?['image']:['link'];
    const scope=gmail?{documentUrlPatterns:['https://mail.google.com/*']}:{};
    const filters=(action:Action)=>gmail?{}:image?
      (action==='share'?{}:{targetUrlPatterns:patterns(action,true)}):
      {targetUrlPatterns:[...patterns(action),...attachments,...downloads]};
    const parentFilter=gmail||image?{}:{targetUrlPatterns:[...patterns('share'),...attachments,...downloads]};
    await createMenu({id:root,title:'ZipDrop',contexts,...scope,...parentFilter});
    for(const action of actions){
      await createMenu({id:root+'-'+action,parentId:root,title:action[0]!.toUpperCase()+action.slice(1)+' with ZipDrop',contexts,...scope,...filters(action)});
    }
  }
}
export default defineBackground(()=>{
  registerDrivePicker();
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
  chrome.runtime.onInstalled.addListener(()=>{void registerMenus().catch(logFailure);scheduleHoverSync();});
  chrome.contextMenus.onClicked.addListener((info,tab)=>{
    const id=String(info.menuItemId);
    const action=actions.find(value=>roots.some(root=>id===root+'-'+value));
    if(!action||tab?.windowId===undefined)return;
    try{void openWorkflow(tab.windowId,action,()=>{
      const context=clickedContext(id.startsWith('zipdrop-image-')?{srcUrl:info.srcUrl,mediaType:'image'}:info);
      return {url:context.candidate?context.url:undefined,name:context.name,context:true};
    }).catch(logFailure);}
    catch(error){logFailure(error);}
  });
  chrome.runtime.onMessage.addListener((msg:unknown,sender,reply)=>{
    if(sender.id!==chrome.runtime.id || !msg || typeof msg!=='object') return;
    const m=msg as {type?:string;action?:string;url?:string;id?:string;filename?:string;reset?:boolean};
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
        void openWorkflow(sender.tab.windowId,action,()=>({url:m.url,context:true})).then(()=>reply({ok:true}),error=>{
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

