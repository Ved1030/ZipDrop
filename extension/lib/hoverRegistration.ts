import { hasAcceptedPolicies } from './policy';
import { HOVER_ORIGINS } from './hoverPermissions';

const HOVER_SCRIPT='zipdrop-hover';
let hoverSync=Promise.resolve();

export function syncHover(){
  const next=hoverSync.catch(()=>undefined).then(async()=>{
    const prefs=await chrome.storage.local.get(['hoverEnabled','hoverActive']);
    const allowed=Boolean(prefs.hoverEnabled)&&await hasAcceptedPolicies()&&await chrome.permissions.contains({origins:HOVER_ORIGINS});
    const scripts=await chrome.scripting.getRegisteredContentScripts({ids:[HOVER_SCRIPT]});
    if(!allowed){
      if(prefs.hoverActive)await chrome.storage.local.set({hoverActive:false});
      if(scripts.length)await chrome.scripting.unregisterContentScripts({ids:[HOVER_SCRIPT]});
      return;
    }
    if(!scripts.length)await chrome.scripting.registerContentScripts([{id:HOVER_SCRIPT,js:['hover.js'],matches:HOVER_ORIGINS,runAt:'document_idle',persistAcrossSessions:true}]);
    if(!prefs.hoverActive)await chrome.storage.local.set({hoverActive:true,hoverPermissionDenied:false});
    if(!scripts.length||!prefs.hoverActive){
      // Registered scripts cover future navigations; also activate already-open tabs.
      const tabs=await chrome.tabs.query({});
      await Promise.all(tabs.filter(tab=>tab.id!==undefined&&/^https?:\/\//i.test(tab.url||'')).map(tab=>
        chrome.scripting.executeScript({target:{tabId:tab.id!},files:['hover.js']}).catch(()=>undefined)));
    }
  });
  hoverSync=next;
  return next;
}
