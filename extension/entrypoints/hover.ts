import { actionAllowed, detectFile, type Action } from '../lib/core';
import { hasAcceptedPolicies, isCurrentAcceptance, POLICY_KEY } from '../lib/policy';
export default defineUnlistedScript(()=>{
  let accepted=false, storageChanged=false;
  let target:HTMLElement|undefined, host:HTMLDivElement|undefined, root:ShadowRoot|undefined;
  let hideTimer:ReturnType<typeof setTimeout>|undefined;
  const hide=()=>{host?.remove();host=undefined;root=undefined;target=undefined;};
  chrome.storage.onChanged.addListener((changes,area)=>{
    if(area==='local'&&POLICY_KEY in changes){storageChanged=true;accepted=isCurrentAcceptance(changes[POLICY_KEY]?.newValue);if(!accepted)hide();}
  });
  void hasAcceptedPolicies().then(value=>{if(!storageChanged)accepted=value;},()=>{accepted=false;hide();});
  const schedule=()=>{clearTimeout(hideTimer);hideTimer=setTimeout(hide,250);};
  const show=(element:HTMLElement,url:string)=>{
    if(target===element){clearTimeout(hideTimer);return;}
    hide(); target=element;
    host=document.createElement('div'); host.style.cssText='position:fixed;z-index:2147483647;';
    const rect=element.getBoundingClientRect();
    host.style.left=Math.max(4,Math.min(innerWidth-110,rect.right-106))+'px';
    host.style.top=Math.max(4,Math.min(innerHeight-160,rect.top+4))+'px';
    root=host.attachShadow({mode:'open'});
    const style=document.createElement('style');style.textContent=':host{font:600 13px system-ui;color:#12333a}button{font:inherit;cursor:pointer;border:1px solid #b8d7d8;border-radius:8px;background:white;color:#086369;padding:8px 10px;display:block;margin:3px 0}button:focus-visible{outline:2px solid #0a7a80}';
    root.append(style);
    const trigger=document.createElement('button');trigger.textContent='ZipDrop ▾';trigger.setAttribute('aria-expanded','false');root.append(trigger);
    trigger.onclick=()=>{const expanded=trigger.getAttribute('aria-expanded')==='true';
      if(expanded){root?.querySelectorAll('[data-action]').forEach(e=>e.remove());trigger.setAttribute('aria-expanded','false');return;}
      trigger.setAttribute('aria-expanded','true');
      for(const action of ['share','convert','compress'] as Action[]){
        if(!actionAllowed(action,detectFile(url)))continue;
        const button=document.createElement('button');button.dataset.action=action;button.textContent=action[0]!.toUpperCase()+action.slice(1)+' with ZipDrop';
        button.onclick=()=>{void chrome.runtime.sendMessage({type:'open-panel',action,url}).catch(()=>undefined);hide();};root?.append(button);
      }
    };
    host.addEventListener('mouseenter',()=>clearTimeout(hideTimer));host.addEventListener('mouseleave',schedule);
    host.addEventListener('keydown',e=>{if(e.key==='Escape'){hide();element.focus();}});
    document.documentElement.append(host);
  };
  document.addEventListener('pointerover',event=>{
    if(!accepted)return;
    const node=event.target;if(!(node instanceof Element)||host?.contains(node))return;
    const element=node.closest('a[href],img');
    if(!(element instanceof HTMLElement)){schedule();return;}
    const url=element instanceof HTMLAnchorElement?element.href:element instanceof HTMLImageElement?element.currentSrc:'';
    if(!/^https?:/.test(url)||!detectFile(url)){schedule();return;}
    show(element,url);
  },{passive:true});
  window.addEventListener('scroll',hide,{passive:true});window.addEventListener('pagehide',hide);
});

