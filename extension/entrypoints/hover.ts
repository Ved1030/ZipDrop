import { actionAllowed, detectFile, type Action } from '../lib/core';
import { isCurrentAcceptance, POLICY_KEY } from '../lib/policy';
import { inspectContext } from '../lib/contextFiles';
export default defineUnlistedScript(()=>{
  const scope=globalThis as typeof globalThis & {__zipdropHoverInstalled?:boolean};
  if(scope.__zipdropHoverInstalled)return;
  scope.__zipdropHoverInstalled=true;
  let accepted=false, active=false, revision=0;
  let target:HTMLElement|undefined, host:HTMLDivElement|undefined, root:ShadowRoot|undefined;
  let hideTimer:ReturnType<typeof setTimeout>|undefined;
  const hide=()=>{host?.remove();host=undefined;root=undefined;target=undefined;};
  const refresh=()=>{const current=++revision;void chrome.storage.local.get([POLICY_KEY,'hoverActive']).then(prefs=>{
    if(current!==revision)return;accepted=isCurrentAcceptance(prefs[POLICY_KEY]);active=Boolean(prefs.hoverActive);
    if(!accepted||!active)hide();
  },()=>{if(current===revision){accepted=false;active=false;hide();}});};
  chrome.storage.onChanged.addListener((changes,area)=>{
    if(area==='local'&&(POLICY_KEY in changes||'hoverActive' in changes)){
      if((POLICY_KEY in changes&&!isCurrentAcceptance(changes[POLICY_KEY]?.newValue))||('hoverActive' in changes&&!changes.hoverActive?.newValue)){accepted=false;active=false;hide();}
      refresh();
    }
  });
  refresh();
  const schedule=()=>{clearTimeout(hideTimer);hideTimer=setTimeout(hide,250);};
  const show=(element:HTMLElement,url:string|undefined,kind:ReturnType<typeof detectFile>)=>{
    if(target===element){clearTimeout(hideTimer);return;}
    hide(); target=element;
    host=document.createElement('div'); host.style.cssText='position:fixed;z-index:2147483647;';
    const rect=element.getBoundingClientRect();
    host.style.left=Math.max(4,Math.min(innerWidth-160,rect.left))+'px';
    host.style.top=(rect.bottom+160<innerHeight?rect.bottom+4:Math.max(4,rect.top-160))+'px';
    root=host.attachShadow({mode:'open'});
    const style=document.createElement('style');style.textContent=':host{font:600 13px system-ui;color:#12333a}button{font:inherit;cursor:pointer;border:1px solid #b8d7d8;border-radius:8px;background:white;color:#086369;padding:8px 10px;display:block;margin:3px 0}button:focus-visible{outline:2px solid #0a7a80}';
    root.append(style);
    const trigger=document.createElement('button');trigger.textContent='ZipDrop ▾';trigger.setAttribute('aria-expanded','false');root.append(trigger);
    trigger.onclick=()=>{const expanded=trigger.getAttribute('aria-expanded')==='true';
      if(expanded){root?.querySelectorAll('[data-action]').forEach(e=>e.remove());trigger.setAttribute('aria-expanded','false');return;}
      trigger.setAttribute('aria-expanded','true');
      for(const action of ['share','convert','compress'] as Action[]){
        if(!actionAllowed(action,kind))continue;
        const button=document.createElement('button');button.dataset.action=action;button.textContent=action[0]!.toUpperCase()+action.slice(1)+' with ZipDrop';
        button.onclick=()=>{void chrome.runtime.sendMessage({type:'open-panel',action,url}).catch(()=>undefined);hide();};root?.append(button);
      }
    };
    host.addEventListener('mouseenter',()=>clearTimeout(hideTimer));host.addEventListener('mouseleave',schedule);
    host.addEventListener('keydown',e=>{if(e.key==='Escape'){hide();element.focus();}});
    document.documentElement.append(host);
  };
  document.addEventListener('pointerover',event=>{
    if(!accepted||!active)return;
    const node=event.target;if(!(node instanceof Element)||host?.contains(node))return;
    const gmail=location.hostname==='mail.google.com';
    let element=node.closest('a[href],img');
    // Gmail sometimes renders attachment chips without a downloadable link.
    // Offer the manual-selection fallback for a clearly named attachment.
    if(gmail){
      const chip=node.closest('[data-attachment-id], [download], [title], [aria-label]');
      const label=chip?.getAttribute('title')||chip?.getAttribute('aria-label')||chip?.getAttribute('download')||'';
      if(chip&&detectFile(label)&&(!element||element instanceof HTMLImageElement))element=chip;
    }
    if(!(element instanceof HTMLElement)){schedule();return;}
    const raw=element instanceof HTMLAnchorElement?element.href:element instanceof HTMLImageElement?element.currentSrc:'';
    const info=inspectContext(raw,element instanceof HTMLImageElement?'image':undefined);
    const label=element.getAttribute('title')||element.getAttribute('aria-label')||element.getAttribute('download')||'';
    const kind=info.kind||detectFile(label)||(element instanceof HTMLImageElement&&!gmail?'jpg':undefined);
    const url=info.candidate&&info.url?info.url:undefined;
    if(!kind||(!url&&!gmail)){schedule();return;}
    show(element,url,kind);
  },{passive:true});
  window.addEventListener('scroll',hide,{passive:true});window.addEventListener('pagehide',hide);
});

