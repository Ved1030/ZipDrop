import { afterEach, describe, expect, it, vi } from 'vitest';
import { POLICY_VERSIONS } from './policy';
import { enableHoverFromGesture } from './hoverPermissions';
import { syncHover } from './hoverRegistration';

afterEach(()=>vi.unstubAllGlobals());
function fixture(){
  const state:Record<string,unknown>={policyAcceptance:{privacyAccepted:true,termsAccepted:true,acceptedAt:1,privacyVersion:POLICY_VERSIONS.privacy,termsVersion:POLICY_VERSIONS.terms},hoverEnabled:true};
  let granted=true,registered:string[]|undefined,originsOverride:string[]|undefined;
  const register=vi.fn(async(scripts:{matches:string[]}[])=>{registered=scripts[0]!.matches;});
  const unregister=vi.fn(async()=>{registered=undefined;});
  const inject=vi.fn(async()=>undefined);
  const request=vi.fn(async()=>granted);
  vi.stubGlobal('chrome',{
    storage:{local:{get:async()=>({...state}),set:async(values:Record<string,unknown>)=>{Object.assign(state,values);}}},
    permissions:{getAll:async()=>({origins:originsOverride|| (granted?['https://*/*','http://*/*']:['https://api.getzipdrop.com/*'])}),request},
    scripting:{getRegisteredContentScripts:async()=>registered?[{id:'zipdrop-hover',matches:registered}]:[],registerContentScripts:register,unregisterContentScripts:unregister,executeScript:inject},
    tabs:{query:async()=>[{id:1,url:'https://example.com/file.pdf'},{id:2,url:'chrome://settings'}]},
    runtime:{getManifest:()=>({host_permissions:['https://api.getzipdrop.com/*']}),sendMessage:async()=>({ok:true})},
  });
  return {state,register,unregister,inject,request,setGranted:(value:boolean)=>{granted=value;},setOrigins:(value:string[])=>{originsOverride=value;}};
}
describe('hover permissions and registration',()=>{
  it('restores persistent registration after permission is revoked and re-granted',async()=>{
    const f=fixture();await syncHover();await syncHover();
    expect(f.register).toHaveBeenCalledTimes(1);expect(f.inject).toHaveBeenCalledTimes(1);expect(f.state.hoverActive).toBe(true);
    f.setGranted(false);await syncHover();expect(f.unregister).toHaveBeenCalledTimes(1);expect(f.state.hoverActive).toBe(false);
    f.setGranted(true);await syncHover();expect(f.register).toHaveBeenCalledTimes(2);expect(f.state.hoverActive).toBe(true);
    expect(f.register).toHaveBeenCalledWith([expect.objectContaining({persistAcrossSessions:true})]);
  });
  it('keeps onboarding usable after permission denial',async()=>{
    const f=fixture();f.setGranted(false);
    expect(await enableHoverFromGesture()).toBe(false);
    expect(f.state).toMatchObject({hoverEnabled:false,hoverConfigured:true,hoverPermissionDenied:true});
    await syncHover();expect(f.register).not.toHaveBeenCalled();
  });
  it('does not register scripts before policy acceptance',async()=>{
    const f=fixture();delete f.state.policyAcceptance;await syncHover();expect(f.register).not.toHaveBeenCalled();
  });
  it('updates registration for individual website grants and revocations',async()=>{
    const f=fixture();f.setOrigins(['https://api.getzipdrop.com/*','https://chatgpt.com/*']);
    await syncHover();
    expect(f.register).toHaveBeenLastCalledWith([expect.objectContaining({matches:['https://chatgpt.com/*']})]);
    f.setOrigins(['https://api.getzipdrop.com/*','https://mail.google.com/*']);
    await syncHover();
    expect(f.unregister).toHaveBeenCalledTimes(1);
    expect(f.register).toHaveBeenLastCalledWith([expect.objectContaining({matches:['https://mail.google.com/*']})]);
  });
});
