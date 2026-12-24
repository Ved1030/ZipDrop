import { actionAllowed, detectFile, MAX_BYTES, type Action, type FileKind } from '../lib/core';
import { isCurrentAcceptance, POLICY_KEY } from '../lib/policy';
import { findHoverTarget, type HoverTarget } from '../lib/hoverTargets';
import { contextResponseInfo } from '../lib/contextFiles';
import { transferContextResponse } from '../lib/contextSender';
import { contextError, failureFromError } from '../lib/contextErrors';

async function sendInline(url:string,name:string|undefined,kind:FileKind,action:Action,existingToken?:string){
  // Open the panel on the click, before reading any page-owned data.
  const result=existingToken?{token:existingToken}:await chrome.runtime.sendMessage({type:'open-inline-panel',action,name});
  if(!result?.token)throw new Error('Could not open ZipDrop.');
  try{
    let response=await fetch(url);
    if(!response.ok||!response.body)throw new Error('This image could not be accessed.');
    if(!Number(response.headers.get('content-length'))&&url.startsWith('data:')&&url.length<16*1024*1024){
      const blob=await response.blob();
      response=new Response(blob,{headers:{'content-length':String(blob.size),'content-type':blob.type}});
    }
    const size=Number(response.headers.get('content-length'));
    if(!size||size>MAX_BYTES||!response.body)throw new Error('Unable to retrieve the original file.');
    const mime=response.headers.get('content-type')||'image/'+kind;
    const actualKind=detectFile('',mime)||kind;
    const info=contextResponseInfo(response,url,name||'image.'+actualKind);
    await transferContextResponse(response,result.token,info.name,info.mime);
  }catch(error){
    await chrome.runtime.sendMessage({type:'context-inline-error',token:result.token}).catch(()=>undefined);
    throw error;
  }
}

export default defineUnlistedScript(()=>{
  const scope=globalThis as typeof globalThis & {__zipdropHoverInstalled?:boolean};
  if(scope.__zipdropHoverInstalled)return;
  scope.__zipdropHoverInstalled=true;
  let active=false,revision=0;
  let target:HoverTarget|undefined,host:HTMLDivElement|undefined,root:ShadowRoot|undefined;
  let contextTarget:{item?:HoverTarget;at:number;src?:string;link?:string}|undefined;
  const retrievals=new Map<string,AbortController>();
  const cancelledRetrievals=new Set<string>();
  let hideTimer:ReturnType<typeof setTimeout>|undefined;
  const hide=()=>{host?.remove();host=undefined;root=undefined;target=undefined;};
  const refresh=()=>{const current=++revision;void Promise.all([
    chrome.storage.local.get([POLICY_KEY,'hoverActive']),
    chrome.runtime.sendMessage({type:'hover-permitted'}).catch(()=>({allowed:false})),
  ]).then(([prefs,permission])=>{
    if(current!==revision)return;
    active=isCurrentAcceptance(prefs[POLICY_KEY])&&Boolean(prefs.hoverActive)&&Boolean(permission?.allowed);
    if(!active)hide();
  },()=>{if(current===revision){active=false;hide();}});};
  chrome.storage.onChanged.addListener((changes,area)=>{
    if(area==='local'&&(POLICY_KEY in changes||'hoverActive' in changes||'hoverRevision' in changes)){
      active=false;hide();refresh();
    }
  });
  refresh();
  chrome.runtime.onMessage.addListener((message:unknown,_sender,reply)=>{
    if(!message||typeof message!=='object')return;
    const m=message as {type?:string;url?:string;token?:string;action?:Action;linkUrl?:string;srcUrl?:string;name?:string;jobId?:string;size?:number};
    if(m.type==='cancel-context-retrieval'&&m.jobId){
      const id=m.jobId;cancelledRetrievals.add(id);setTimeout(()=>cancelledRetrievals.delete(id),60000);
      retrievals.get(id)?.abort();reply({ok:true});return;
    }
    if(m.type==='retrieve-context-file'&&m.url&&m.token&&m.jobId){
      const {url,token,jobId}=m;
      // Page fetches remain same-origin. The extension handles other origins
      // only after checking the browser's granted host permissions.
      let parsed:URL;
      try{parsed=new URL(url);}catch{reply(contextError('INVALID_REQUEST'));return;}
      if(!['https:','http:'].includes(parsed.protocol)||parsed.username||parsed.password||retrievals.has(jobId)){reply(contextError('INVALID_REQUEST'));return;}
      if(cancelledRetrievals.has(jobId)){reply(contextError('CANCELLED'));return;}
      if(parsed.origin!==location.origin){reply(contextError('CROSS_ORIGIN'));return;}
      const controller=new AbortController();retrievals.set(jobId,controller);
      void (async()=>{
        let response:Response;
        try{response=await fetch(url,{credentials:'include',redirect:'follow',signal:controller.signal});}
        catch{return contextError(controller.signal.aborted?'CANCELLED':'PAGE_FETCH_FAILED');}
        if(response.url&&new URL(response.url).origin!==location.origin){
          await response.body?.cancel();return contextError('CROSS_ORIGIN');
        }
        if(!response.ok||!response.body)return contextError(response.status===401||response.status===403?'AUTH_REQUIRED':'HTTP_ERROR');
        let info:ReturnType<typeof contextResponseInfo>;
        try{info=contextResponseInfo(response,url,m.name);}
        catch(error){await response.body.cancel();return {ok:false,failure:failureFromError(error,'INVALID_CONTENT')} as const;}
        try{await transferContextResponse(response,token,info.name,info.mime,controller.signal);return {ok:true} as const;}
        catch(error){return {ok:false,failure:failureFromError(error,controller.signal.aborted?'CANCELLED':'TRANSFER_FAILED')} as const;}
      })().then(reply,()=>reply(contextError('CHANNEL_FAILED'))).finally(()=>retrievals.delete(jobId));
      return true;
    }
    if(m.type==='get-context-target'){
      const recent=contextTarget&&Date.now()-contextTarget.at<15000?contextTarget:undefined;
      const matches=recent&&(!m.linkUrl&&!m.srcUrl||(m.linkUrl&&recent.link===m.linkUrl)||(m.srcUrl&&recent.src===m.srcUrl));
      if(matches){reply({found:true,url:recent.item?.url,name:recent.item?.name,kind:recent.item?.kind,size:recent.item?.size});return;}
      // The native menu may be used before the content script was installed.
      // Resolve only an unambiguous DOM element, never the raw thumbnail URL.
      const elements=m.srcUrl
        ?Array.from(document.images).filter(image=>image.currentSrc===m.srcUrl||image.src===m.srcUrl)
        :m.linkUrl?Array.from(document.links).filter(link=>link.href===m.linkUrl):[];
      if(elements.length!==1){reply({found:Boolean(m.srcUrl)});return;}
      const item=findHoverTarget(elements[0]!);
      reply({found:true,url:item?.url,name:item?.name,kind:item?.kind,size:item?.size});return;
    }
    if(m.type!=='context-native-inline'||!m.url||!m.token||!m.action||!/^(blob:|data:image\/)/i.test(m.url))return;
    void sendInline(m.url,m.name,'jpg',m.action,m.token).then(()=>reply({ok:true}),()=>reply({ok:false}));
    return true;
  });
  // Observe the target without replacing or cancelling the site's context menu.
  document.addEventListener('contextmenu',event=>{
    const item=event.target instanceof Element?findHoverTarget(event.target):undefined;
    const element=event.target instanceof Element?event.target:undefined;
    contextTarget={item,at:Date.now(),src:element?.closest('img')?.currentSrc||element?.closest('img')?.src,link:element?.closest('a[href]')?.getAttribute('href')?element.closest<HTMLAnchorElement>('a[href]')?.href:undefined};
  },true);
  const schedule=()=>{clearTimeout(hideTimer);hideTimer=setTimeout(hide,300);};
  const show=(item:HoverTarget)=>{
    if(target?.element===item.element){clearTimeout(hideTimer);return;}
    hide();target=item;
    host=document.createElement('div');host.style.cssText='position:fixed;z-index:2147483647;';
    const rect=item.element.getBoundingClientRect();
    host.style.left=Math.max(4,Math.min(innerWidth-38,rect.right-34))+'px';
    host.style.top=Math.max(4,Math.min(innerHeight-38,rect.top+2))+'px';
    root=host.attachShadow({mode:'open'});
    const style=document.createElement('style');
    style.textContent=':host{font:600 13px system-ui;color:#12333a}button{font:inherit;cursor:pointer;border:1px solid #b8d7d8;border-radius:8px;background:white;color:#086369;padding:8px 10px;display:block;margin:3px 0}button:focus-visible{outline:2px solid #0a7a80}.trigger{width:32px;height:32px;padding:2px;display:grid;place-items:center;box-shadow:0 2px 8px #0002}.trigger img{width:24px;height:24px}.menu{position:absolute;right:0;min-width:160px;background:white;border-radius:8px;padding:4px;box-shadow:0 3px 12px #0002}';
    root.append(style);
    const trigger=document.createElement('button');trigger.className='trigger';trigger.setAttribute('aria-label','ZipDrop actions');trigger.setAttribute('aria-expanded','false');
    const icon=document.createElement('img');icon.src=chrome.runtime.getURL('icons/32.png');icon.alt='';trigger.append(icon);root.append(trigger);
    trigger.onclick=()=>{
      const old=root?.querySelector('.menu');
      if(old){old.remove();trigger.setAttribute('aria-expanded','false');return;}
      const menu=document.createElement('div');menu.className='menu';
      trigger.setAttribute('aria-expanded','true');root?.append(menu);
      for(const action of ['share','convert','compress'] as Action[]){
        if(!actionAllowed(action,item.kind))continue;
        const button=document.createElement('button');button.textContent=action[0]!.toUpperCase()+action.slice(1)+' with ZipDrop';
        if(action==='share'){button.textContent='Share with ZipDrop (uploads file)';button.title='Retrieve and upload this file to ZipDrop to create a sharing code.';}
        button.onclick=()=>{
          button.disabled=true;
          const request=item.url&&/^(blob:|data:)/i.test(item.url)
            ?sendInline(item.url,item.name,item.kind,action)
            :chrome.runtime.sendMessage({type:'open-panel',action,url:item.url,name:item.name,size:item.size}).then(r=>{if(!r?.ok)throw new Error('Could not open ZipDrop.');});
          void request.then(hide,error=>{button.disabled=false;button.textContent=error instanceof Error?error.message:'Could not open ZipDrop.';});
        };
        menu.append(button);
      }
    };
    host.addEventListener('mouseenter',()=>clearTimeout(hideTimer));host.addEventListener('mouseleave',schedule);
    host.addEventListener('keydown',e=>{if(e.key==='Escape'){hide();item.element.focus();}});
    document.documentElement.append(host);
  };
  document.addEventListener('pointerover',event=>{
    if(!active)return;
    const node=event.target;if(!(node instanceof Element)||host?.contains(node))return;
    const item=findHoverTarget(node);
    if(item)show(item);else schedule();
  },{passive:true,capture:true});
  window.addEventListener('scroll',hide,{passive:true});window.addEventListener('pagehide',hide);
});
