import { hasAcceptedPolicies } from './policy';
import { grantedHoverOrigins } from './hoverPermissions';

const HOVER_SCRIPT='zipdrop-hover';
let hoverSync=Promise.resolve();

export function syncHover(){
  const next=hoverSync.catch(()=>undefined).then(async()=>{
    const prefs=await chrome.storage.local.get(['hoverEnabled','hoverActive']);
    const origins=await grantedHoverOrigins();
    const allowed=Boolean(prefs.hoverEnabled)&&await hasAcceptedPolicies()&&origins.length>0;
    const scripts=await chrome.scripting.getRegisteredContentScripts({ids:[HOVER_SCRIPT]});
    if(!allowed){
      if(prefs.hoverActive||scripts.length)await chrome.storage.local.set({hoverActive:false,hoverRevision:Date.now()});
      if(scripts.length)await chrome.scripting.unregisterContentScripts({ids:[HOVER_SCRIPT]});
      return;
    }
    const changed=!scripts.length||JSON.stringify([...(scripts[0]?.matches||[])].sort())!==JSON.stringify([...origins].sort());
    if(changed&&scripts.length)await chrome.scripting.unregisterContentScripts({ids:[HOVER_SCRIPT]});
    if(changed)await chrome.scripting.registerContentScripts([{id:HOVER_SCRIPT,js:['hover.js'],matches:origins,runAt:'document_idle',persistAcrossSessions:true}]);
    if(!prefs.hoverActive||changed)await chrome.storage.local.set({hoverActive:true,hoverPermissionDenied:false,hoverRevision:Date.now()});
    if(changed||!prefs.hoverActive){
      // Registered scripts cover future navigations; also activate already-open tabs.
      const tabs=await chrome.tabs.query({});
      await Promise.all(tabs.filter(tab=>tab.id!==undefined&&/^https?:\/\//i.test(tab.url||'')).map(tab=>
        chrome.scripting.executeScript({target:{tabId:tab.id!},files:['hover.js']}).catch(()=>undefined)));
    }
  });
  hoverSync=next;
  return next;
}
