export type DriveAuthFailure='cancelled'|'denied'|'network'|'failed'|'busy';
export type DriveAuthResult={ok:true;token:string}|{ok:false;reason:DriveAuthFailure};

export function classifyDriveAuthError(message:string):DriveAuthFailure{
  if(/cancel|cancell|closed|did not approve|user interaction required|not signed in/i.test(message))return 'cancelled';
  if(/denied|access_denied|not granted|permission/i.test(message))return 'denied';
  if(/network|connection|offline|timed? ?out|internet|fetch/i.test(message))return 'network';
  return 'failed';
}
export function driveAuthMessage(reason:DriveAuthFailure){
  switch(reason){
    case 'cancelled':return 'Google Drive connection cancelled. Please try again.';
    case 'denied':return 'Google Drive permission was denied. Please try again.';
    case 'network':return 'Could not connect to Google Drive. Check your connection and try again.';
    case 'busy':return 'A Google authorization window is already open. Finish or close it, then try again.';
    default:return 'Google Drive authorization failed. Please try again.';
  }
}

// Chrome owns the interactive window and provides no API to close it. Keep the
// native request in one place even if the popup closes or its caller cancels.
export function createDriveAuthBroker(
  authorize:(reset:boolean)=>Promise<DriveAuthResult>,
  timeoutMs=180_000,
){
  let pending:{id:string;started:number;cancel:()=>void;release:()=>void}|undefined;
  const start=(reset=false,id:string=crypto.randomUUID()):Promise<DriveAuthResult>=>{
    if(pending)return Promise.resolve({ok:false,reason:'busy'});
    let timer:ReturnType<typeof setTimeout>;
    const timeout=new Promise<DriveAuthResult>(resolve=>{timer=setTimeout(()=>resolve({ok:false,reason:'failed'}),timeoutMs);});
    let cancel!:()=>void;
    const cancelled=new Promise<DriveAuthResult>(resolve=>{cancel=()=>resolve({ok:false,reason:'cancelled'});});
    const native=Promise.resolve().then(()=>authorize(reset)).catch(()=>({ok:false,reason:'failed'} as const));
    const release=()=>{clearTimeout(timer);if(pending?.id===id)pending=undefined;};
    // An explicitly cancelled caller stops waiting immediately. Keep the
    // native lock until Chrome settles or its sign-in tab is closed.
    void native.then(release);
    const current=Promise.race([native,timeout,cancelled]);
    void timeout.then(release);
    pending={id,started:Date.now(),cancel,release};return current;
  };
  return Object.assign(start,{
    current:()=>pending?{id:pending.id,started:pending.started}:undefined,
    cancel:(id:string,tabClosed=false)=>{if(pending?.id===id){const active=pending;active.cancel();if(tabClosed)active.release();}},
  });
}

export const requestDriveAuth=createDriveAuthBroker(async reset=>{
  if(reset)await chrome.identity.clearAllCachedAuthTokens();
  return new Promise<DriveAuthResult>(resolve=>{
    try{
      chrome.identity.getAuthToken({interactive:true},(token,scopes)=>{
        const error=chrome.runtime.lastError?.message;
        if(error){resolve({ok:false,reason:classifyDriveAuthError(error)});return;}
        if(!token){resolve({ok:false,reason:'cancelled'});return;}
        if(scopes&&!scopes.includes('https://www.googleapis.com/auth/drive.file')){
          resolve({ok:false,reason:'denied'});return;
        }
        resolve({ok:true,token});
      });
    }catch(error){resolve({ok:false,reason:classifyDriveAuthError(error instanceof Error?error.message:'')});}
  });
});
