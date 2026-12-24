export const HOVER_ORIGINS=['https://*/*','http://*/*'];
export const HOVER_KEYS=['hoverEnabled','hoverConfigured','hoverActive','hoverPermissionDenied'] as const;

// Required API hosts are not website-hover grants.
export async function grantedHoverOrigins():Promise<string[]> {
  const {origins=[]}=await chrome.permissions.getAll();
  const required=new Set(chrome.runtime.getManifest().host_permissions||[]);
  return origins.filter(origin=>(!required.has(origin)||origin==='https://*/*'||origin==='http://*/*')&&(/^(https?|\*):\/\//.test(origin)||origin==='<all_urls>'));
}

// Call directly from a click or submit handler, before awaiting other work.
export function requestHoverPermission():Promise<boolean> {
  return chrome.permissions.request({origins:HOVER_ORIGINS}).catch(()=>false);
}
export async function saveHoverPreference(enabled:boolean,denied=false) {
  await chrome.storage.local.set({hoverEnabled:enabled,hoverConfigured:true,hoverPermissionDenied:denied,hoverActive:false});
  await chrome.runtime.sendMessage({type:'sync-hover'}).catch(()=>undefined);
}
export async function enableHoverFromGesture() {
  const granted=await requestHoverPermission();
  await saveHoverPreference(granted,!granted);
  return granted;
}
