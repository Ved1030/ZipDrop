import { useEffect, useRef, useState, type DragEvent } from 'react';
import { Upload, Send, Download, FileText, RotateCcw, Copy, Settings, Share2, Repeat2, Archive, Save, Link, X } from 'lucide-react';
import { actionAllowed, conversionLimit, conversionsFor, detectFile, formatSize, MAX_BYTES, safeFilename, validCode, validateSize, type Action, type Operation } from './core';
import { commitPickerDraft, get, getOperation, put, remove, take } from './store';
import { PICKER_RESULT, PICKER_SESSION, type PickerSession } from './drivePickerProtocol';
import { receiveContent, ReceiveLookupError, type ReceivedFile } from './api';
import { ReceiveCode } from './ReceiveCode';
import { ConversionOrbit } from './ConversionOrbit';
import { contextFileLimit, fetchContextFile, ORIGINAL_FILE_ERROR } from './contextFiles';
import { ContextRetrievalError, failureFromError, readContextFailure } from './contextErrors';
import { PolicyGate } from './Onboarding';
import { Explore } from './Explore';
import { ReceivedFileCard } from './ReceivedFileCard';
import { PopupHeader, PopupNavigation, PopupUpload } from './PopupChrome';
import { ActionGrid, ResultAction, ResultCard, ResultFileInfo } from './ResultCard';
import { enableHoverFromGesture, grantedHoverOrigins, HOVER_KEYS, saveHoverPreference } from './hoverPermissions';
import { ShareSelection } from './ShareSelection';
import { ShareSizeError, validateShareFiles } from './shareFilesPolicy';
import { droppedShareSources, folderPickerSources, folderBytes, validateFolder, FolderSizeError, type ShareSources } from '../../shared/folderShare';
import { prepareFolderZip } from './folderZip';
import { ShareSourceControls, ShareTextPanel } from './ShareSourceControls';
import { releaseImportedFile } from './shareImports';
import { UploadDropZone } from './UploadDropZone';
type ContextSource={tabId:number;frameId:number};
type Pending={action:Action;url?:string;name?:string;size?:number;file?:File;context?:boolean;auto?:boolean;source?:ContextSource;message?:string;created:number};
type SavedOp=Operation & {capId?:string;options?:Record<string,string>;inputName?:string;inputKind?:string};
type View=Action|'receive';
type PanelDraft={view:View;file?:File;shareFiles?:File[];capId:string;code:string;level:string;archive:boolean;wordMode:string;dpi:string;pages:string;grayscale:boolean;opId?:string;created:number};
const DRIVE_POPUP_DRAFT='drive-popup-share-draft';
export function App({popup=false}:{popup?:boolean}){
  return <PolicyGate popup={popup}><Workspace popup={popup}/></PolicyGate>;
}
function Workspace({popup}:{popup:boolean}){
  const [view,setView]=useState<View>('share');
  const [file,setFile]=useState<File>();
  const [shareFiles,setShareFiles]=useState<File[]>([]);
  const [driveDraftReady,setDriveDraftReady]=useState(!popup);
  const [driveDraftActive,setDriveDraftActive]=useState(false);
  const [driveStatus,setDriveStatus]=useState('');
  const [shareTab,setShareTab]=useState<'files'|'text'>('files');
  const shareSelection=useRef<File[]>([]);
  const [shareSizeError,setShareSizeError]=useState<ShareSizeError>();
  const [capId,setCapId]=useState('');
  const [op,setOp]=useState<SavedOp>();
  const [output,setOutput]=useState<File>();
  const [extracted,setExtracted]=useState<File[]>([]);
  const [code,setCode]=useState('');
  const [received,setReceived]=useState<ReceivedFile[]>([]);
  const [receivedText,setReceivedText]=useState<string>();
  const [receiveRetryAt,setReceiveRetryAt]=useState(0);
  const [receiveNow,setReceiveNow]=useState(Date.now);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [level,setLevel]=useState('medium');
  const [archive,setArchive]=useState(false);
  const [wordMode,setWordMode]=useState('editable');
  const [dpi,setDpi]=useState('200');
  const [pages,setPages]=useState('all');
  const [grayscale,setGrayscale]=useState(false);
  const [pendingUrl,setPendingUrl]=useState('');
  const [contextPending,setContextPending]=useState<Pending>();
  const [contextStatus,setContextStatus]=useState('');
  const [contextProgress,setContextProgress]=useState<{bytes:number;total?:number}>();
  const autoShare=useRef<File|undefined>(undefined);
  const contextCancel=useRef<(()=>void)|undefined>(undefined);
  const [settings,setSettings]=useState(false);
  const [hoverEnabled,setHoverEnabled]=useState(false);
  const [hoverConfigured,setHoverConfigured]=useState<boolean|null>(null);
  const [hoverDenied,setHoverDenied]=useState(false);
  const [hoverBusy,setHoverBusy]=useState(false);
  const [windowId,setWindowId]=useState<number>();
  const input=useRef<HTMLInputElement>(null);
  const filePickerOpen=useRef(false);
  const folderInput=useRef<HTMLInputElement>(null);
  const folderController=useRef<AbortController|null>(null);
  const preparedArchives=useRef(new WeakSet<File>());
  const [folderStatus,setFolderStatus]=useState<{phase:string;progress?:number}|null>(null);
  const [folderLimitError,setFolderLimitError]=useState(false);
  useEffect(()=>()=>folderController.current?.abort(),[]);
  const submitting=useRef(false);
  const receiving=useRef<AbortController|null>(null);
  const retrySeconds=Math.max(0,Math.ceil((receiveRetryAt-receiveNow)/1000));
  const kind=file?detectFile(file.name,file.type):undefined;
  const choices=conversionsFor(kind);
  const running=op?.state==='running';
  function openFiles(){
    if(!input.current||filePickerOpen.current||running||busy||folderController.current||(popup&&!driveDraftReady))return;
    filePickerOpen.current=true;
    try{input.current.click();}catch{filePickerOpen.current=false;}
  }
  useEffect(()=>{
    const node=input.current;if(!node)return;
    const cancel=()=>{filePickerOpen.current=false;};
    node.addEventListener('cancel',cancel);
    return ()=>{node.removeEventListener('cancel',cancel);filePickerOpen.current=false;};
  },[view]);
  function replaceShareFiles(files:File[]){shareSelection.current=files;setShareFiles(files);setFile(files[0]);setShareSizeError(undefined);}
  useEffect(()=>{
    if(!popup)return;
    let alive=true;
    void get<File[]>(DRIVE_POPUP_DRAFT).then(files=>{
      if(!alive)return;
      if(files){replaceShareFiles(files);setDriveDraftActive(true);}
    }).catch(()=>{if(alive)setError('Could not restore the Google Drive selection.');})
      .finally(()=>{if(alive)setDriveDraftReady(true);});
    return ()=>{alive=false;};
  },[popup]);
  useEffect(()=>{
    if(popup&&driveDraftReady&&driveDraftActive){
      void put(DRIVE_POPUP_DRAFT,shareFiles).catch(()=>setError('Could not save the Google Drive selection.'));
    }
  },[popup,driveDraftReady,driveDraftActive,shareFiles]);
  useEffect(()=>{
    if(!receiveRetryAt)return;
    const timer=window.setInterval(()=>{
      const now=Date.now();setReceiveNow(now);
      if(now>=receiveRetryAt){window.clearInterval(timer);setReceiveRetryAt(0);}
    },1000);
    return ()=>window.clearInterval(timer);
  },[receiveRetryAt]);
  useEffect(()=>{
    if(!popup)return;
    void chrome.windows.getCurrent().then(w=>setWindowId(w.id)).catch(()=>setError('Could not identify the browser window.'));
    let alive=true;
    void get<Operation>('latest').then(async latest=>{
      if(!latest||!alive)return;
      const current=await getOperation(latest.id);
      if(!alive||current?.state!=='running')return;
      const selectedFiles=current.action==='share'?await get<File[]>('files:'+current.id):undefined;
      const selected=selectedFiles?.[0]||await get<File>('file:'+current.id);
      if(alive){
        const saved=current as SavedOp;
        setOp(saved);setView(saved.action);setFile(selected);if(saved.action==='share')replaceShareFiles(selectedFiles||(selected?[selected]:[]));setCapId(saved.capId||'');
      }
    }).catch(()=>undefined);
    return ()=>{alive=false;};
  },[popup]);
  useEffect(()=>{
    if(!popup)return;
    const draft:PanelDraft={view,file,shareFiles,capId,code,level,archive,wordMode,dpi,pages,grayscale,opId:op?.id,created:Date.now()};
    void put('popup-draft',draft).catch(()=>setError('Could not save the panel handoff.'));
  },[popup,view,file,shareFiles,capId,code,level,archive,wordMode,dpi,pages,grayscale,op?.id]);
  useEffect(()=>{
    if(popup)return;
    let alive=true;
    void take<Pending>('pending').then(p=>{
      if(!alive||!p||Date.now()-p.created>60000)return;
      applyPending(p);
    });
    void get<Operation>('latest').then(async latest=>{if(alive&&latest){let current=await getOperation(latest.id);
      if(current?.state==='running'){
        const status=await chrome.runtime.sendMessage({type:'query-offscreen',id:current.id}).catch(()=>undefined);
        if(!status?.running){current={...current,state:'error',message:'Processing was interrupted. Check the share before retrying.'};await put('op:'+current.id,current);await remove('file:'+current.id);}
      }
      if(alive&&current)setOp(current);
    }});
    return ()=>{alive=false;};
  },[popup]);
  useEffect(()=>{
    let alive=true, revision=0;
    const refresh=()=>{const current=++revision;void Promise.all([
      chrome.storage.local.get([...HOVER_KEYS]),grantedHoverOrigins().then(origins=>origins.length>0),
    ]).then(([v,granted])=>{
      if(!alive||current!==revision)return;
      setHoverEnabled(Boolean(v.hoverEnabled)&&granted);
      setHoverConfigured(Boolean(v.hoverConfigured)||typeof v.hoverEnabled==='boolean');
      setHoverDenied(Boolean(v.hoverPermissionDenied)||(Boolean(v.hoverEnabled)&&!granted));
    }).catch(()=>undefined);};
    const changed=(changes:Record<string,chrome.storage.StorageChange>,area:string)=>{if(area==='local'&&HOVER_KEYS.some(k=>k in changes))refresh();};
    chrome.storage.onChanged.addListener(changed);chrome.permissions.onAdded.addListener(refresh);chrome.permissions.onRemoved.addListener(refresh);refresh();
    return ()=>{alive=false;chrome.storage.onChanged.removeListener(changed);chrome.permissions.onAdded.removeListener(refresh);chrome.permissions.onRemoved.removeListener(refresh);};
  },[]);
  useEffect(()=>{
    if(!op?.id)return;
    let alive=true;
    const poll=async()=>{const current=await getOperation(op.id);if(!alive||!current)return;
      setOp(current);if(current.state==='complete'){setOutput(await get<File>('output:'+current.id));setExtracted(await get<File[]>('outputs:'+current.id)||[]);}};
    void poll();const timer=setInterval(()=>void poll(),700);
    return ()=>{alive=false;clearInterval(timer);};
  },[op?.id]);
  function reset(){contextCancel.current?.();autoShare.current=undefined;setContextStatus('');setContextProgress(undefined);folderController.current?.abort();receiving.current?.abort();receiving.current=null;for(const f of shareSelection.current)void releaseImportedFile(f);if(popup&&driveDraftActive){setDriveDraftActive(false);void remove(DRIVE_POPUP_DRAFT);}if(op){void remove('output:'+op.id);void remove('outputs:'+op.id);void remove('op:'+op.id);}setOp(undefined);setOutput(undefined);setExtracted([]);replaceShareFiles([]);setShareTab('files');setFolderLimitError(false);setCapId('');setArchive(false);setError('');setReceived([]);setReceivedText(undefined);setPendingUrl('');setContextPending(undefined);setBusy(false);void remove('latest');}
  function applyPending(p:Pending){
    setView(p.action);replaceShareFiles([]);setCapId('');setOutput(undefined);setOp(undefined);
    setShareTab('files');setContextStatus('');setContextProgress(undefined);
    if(p.file){
      try{if(p.auto&&p.action==='share')autoShare.current=p.file;acceptContextFile(p.file,p);setContextStatus('File retrieved.');}
      catch(error){void releaseImportedFile(p.file);setError(error instanceof Error?error.message:'Choose a supported file manually.');}
      return;
    }
    setPendingUrl(p.auto?'':p.url||'');setError(p.message||'');setContextPending(p.context&&p.url?p:undefined);
  }
  function acceptContextFile(f:File,p:Pending){
    const detected=detectFile(f.name,f.type);
    if(!detected||!actionAllowed(p.action,detected))throw new Error('This file does not support the selected action. Choose a supported file manually.');
    if(f.size>contextFileLimit(p.action,detected))throw new Error('File size limit exceeded.');
    if(p.action==='share')replaceShareFiles([f]);else setFile(f);
    setCapId('');setOutput(undefined);setOp(undefined);setPendingUrl('');setContextPending(undefined);setError('');
  }
  useEffect(()=>{
    if(!contextPending?.url||popup)return;
    const p=contextPending;
    const controller=new AbortController();let finished=false;
    const url=p.url!;
    const jobId=crypto.randomUUID();
    const cancel=()=>{
      controller.abort();
      if(p.source)void chrome.tabs.sendMessage(p.source.tabId,{type:'cancel-context-retrieval',jobId},{frameId:p.source.frameId}).catch(()=>undefined);
    };
    contextCancel.current=()=>{cancel();setContextPending(undefined);setContextStatus('Retrieval cancelled.');setContextProgress(undefined);setBusy(false);};
    const progress=(bytes:number)=>setContextProgress({bytes});
    const onProgress=(message:unknown)=>{
      const m=message as {type?:string;jobId?:string;bytes?:number;total?:number};
      if(!controller.signal.aborted&&m?.type==='context-progress'&&m.jobId===jobId&&typeof m.bytes==='number')
        setContextProgress({bytes:m.bytes,total:m.total});
    };
    chrome.runtime.onMessage.addListener(onProgress);
    void (async()=>{
      setBusy(true);setContextStatus('Retrieving file…');setContextProgress(undefined);
      let retrieved:File|undefined;
      try{
        if(p.auto&&p.source){
          const result=await chrome.runtime.sendMessage({type:'retrieve-context',action:p.action,url,name:p.name,size:p.size,source:p.source,jobId}).catch(()=>({ok:false,failure:readContextFailure(undefined)}));
          retrieved=await take<File>('context-file:'+jobId);
          const storedFailure=await take<unknown>('context-error:'+jobId);
          if(storedFailure)throw new ContextRetrievalError(readContextFailure(storedFailure).code);
          if(!result?.ok){
            if(retrieved){await releaseImportedFile(retrieved);retrieved=undefined;}
            const failure=readContextFailure(result?.failure);
            if(!['CROSS_ORIGIN','PAGE_FETCH_FAILED','SOURCE_UNAVAILABLE','CHANNEL_FAILED'].includes(failure.code))
              throw new ContextRetrievalError(failure.code);
          }else if(!retrieved)throw new ContextRetrievalError('STORAGE_FAILED');
        }
        controller.signal.throwIfAborted();
        if(!retrieved){
          retrieved=await fetchContextFile(url,p.name,controller.signal,progress,p.action,p.size,true);
        }
        controller.signal.throwIfAborted();
        const f=retrieved;
        if(p.auto&&p.action==='share')autoShare.current=f;
        acceptContextFile(f,p);retrieved=undefined;
        setContextStatus('File retrieved.');setContextProgress(undefined);
      }
      catch(error){
        if(retrieved)await releaseImportedFile(retrieved);
        if(!controller.signal.aborted){
          const failure=failureFromError(error,'CHANNEL_FAILED');
          console.warn('ZipDrop attachment retrieval failed',failure);
          const message=error instanceof Error?error.message:'';
          setError(failure.code==='SIZE_LIMIT'||message==='File size limit exceeded.'?'File size limit exceeded.':p.auto?ORIGINAL_FILE_ERROR:message||ORIGINAL_FILE_ERROR);
          setContextStatus('');
        }
      }
      finally{
        finished=true;
        if(!controller.signal.aborted){setBusy(false);setContextPending(undefined);}
      }
    })();
    window.addEventListener('pagehide',cancel);
    return ()=>{
      window.removeEventListener('pagehide',cancel);
      chrome.runtime.onMessage.removeListener(onProgress);
      contextCancel.current=undefined;
      if(!finished)cancel();
    };
  },[contextPending,popup]);
  function select(f?:File){
    if(!f)return;
    if(view==='share'){addShareFiles([f]);return;}
    try{
      validateSize(f.size);
      if(view==='convert'){
        const detected=detectFile(f.name,f.type);
        if(!conversionsFor(detected).length)throw new Error('No conversion is available for this file.');
        validateSize(f.size,conversionLimit(detected));
      }
      setFile(f);setCapId('');setError('');setOutput(undefined);setOp(undefined);setPendingUrl('');setContextPending(undefined);
    }
    catch(e){setError(e instanceof Error?e.message:'Invalid file.');}
  }
  function addShareFiles(additions:File[]){
    if(!additions.length||running||busy||folderController.current)return false;
    const next=[...shareSelection.current,...additions];
    try{
      validateShareFiles(next);replaceShareFiles(next);setFolderLimitError(false);setError('');setOutput(undefined);setOp(undefined);setPendingUrl('');setContextPending(undefined);return true;
    }catch(e){
      if(e instanceof ShareSizeError){setShareSizeError(e);setError('');}
      else setError(e instanceof Error?e.message:'Invalid file.');
      return false;
    }
  }
  function selectFiles(files:File[]){
    if(view==='share')addShareFiles(files);else select(files[0]);
  }
  async function prepareSources(getSources:(signal:AbortSignal)=>Promise<ShareSources>|ShareSources){
    if(folderController.current||running||busy)return;
    const controller=new AbortController();folderController.current=controller;
    setFolderStatus({phase:'Preparing folder...'});setFolderLimitError(false);setError('');
    try{
      const sources=await getSources(controller.signal);controller.signal.throwIfAborted();
      const inputSize=shareSelection.current.reduce((n,f)=>n+f.size,0)+sources.files.reduce((n,f)=>n+f.size,0)+sources.folders.reduce((n,f)=>n+folderBytes(f),0);
      if(inputSize>MAX_BYTES)throw new FolderSizeError();
      for(const folder of sources.folders)validateFolder(folder,MAX_BYTES);
      const archives:File[]=[];
      for(const folder of sources.folders){
        setFolderStatus({phase:'Compressing folder...'});
        const zip=await prepareFolderZip(folder,controller.signal,progress=>setFolderStatus({phase:'Compressing folder...',progress}));
        preparedArchives.current.add(zip);archives.push(zip);
      }
      controller.signal.throwIfAborted();
      const next=[...shareSelection.current,...sources.files,...archives];
      validateShareFiles(next);replaceShareFiles(next);setOutput(undefined);setOp(undefined);
    }catch(error){
      if(!controller.signal.aborted){
        if(error instanceof FolderSizeError||error instanceof ShareSizeError)setFolderLimitError(true);
        else setError(error instanceof Error?error.message:'Could not prepare the folder.');
      }
    }finally{if(folderController.current===controller){folderController.current=null;setFolderStatus(null);}}
  }
  function panel(){
    if(windowId===undefined){setError('Could not identify the browser window.');return;}
    // Chrome requires this call in the click handler, before any asynchronous work.
    const opening=chrome.sidePanel.open({windowId});
    const draft:PanelDraft={view,file,shareFiles,capId,code,level,archive,wordMode,dpi,pages,grayscale,opId:op?.id,created:Date.now()};
    void Promise.all([opening,put('popup-draft',draft).then(()=>put('popup-handoff',draft.created))])
      .then(()=>window.close()).catch(error=>{
        void remove('popup-handoff');
        console.warn('Side panel opening failed:',error instanceof Error?error.message:String(error));
        setError('Could not open the side panel.');
      });
  }
  function launchDrivePicker(){
    const remaining=MAX_BYTES-shareSelection.current.reduce((n,f)=>n+f.size,0);
    const start=async()=>{
      if(popup){
        await put(DRIVE_POPUP_DRAFT,shareSelection.current);
        setDriveDraftActive(true);
      }
      const response=await chrome.runtime.sendMessage({type:'drive-picker-open',remaining,target:popup?'popup':'panel'}) as {ok:boolean;message?:string};
      if(!response?.ok)throw new Error(response?.message||'Chrome did not acknowledge the Google Drive launch.');
    };
    // Only the dedicated side-panel button calls panel(). Chrome may close
    // this popup when the picker window opens, so save the draft first.
    void start().catch(e=>setError(e instanceof Error?e.message:'Google Drive launch failed.'));
  }
  useEffect(()=>{
    if(!driveDraftReady||busy||running||folderStatus)return;
    let checking=false,alive=true;
    const poll=()=>{
      if(checking)return;checking=true;
      void (async()=>{
        const session=(await chrome.storage.session.get(PICKER_SESSION))[PICKER_SESSION] as PickerSession|undefined;
        if(!alive)return;
        if(!session||session.target!==(popup?'popup':'panel')){setDriveStatus('');return;}
        setDriveStatus(session.state==='opening'||session.state==='picking'?'Google Drive selection window is open.':
          session.state==='importing'?'Importing Google Drive files…':'');
        if(session.state==='error'){
          setError(session.message||'Google Drive import failed. Please try again.');
          await chrome.storage.session.remove(PICKER_SESSION);return;
        }
        if(session.state!=='complete')return;
        if(popup){
          let combined:File[]|undefined;
          try{combined=await commitPickerDraft(PICKER_RESULT,DRIVE_POPUP_DRAFT,shareSelection.current);}
          catch(error){
            const rejected=await take<File[]>(PICKER_RESULT);
            if(rejected)await Promise.all(rejected.map(releaseImportedFile));
            if(alive)setError(error instanceof Error?error.message:'Could not save the imported files.');
            await chrome.storage.session.remove(PICKER_SESSION);return;
          }
          if(!combined)return;
          if(alive){setDriveDraftActive(true);setView('share');setShareTab('files');replaceShareFiles(combined);setError('');setDriveStatus('');}
          await chrome.storage.session.remove(PICKER_SESSION);
          return;
        }
        const files=await take<File[]>(PICKER_RESULT);
        if(!files)return;
        if(!alive){await Promise.all(files.map(releaseImportedFile));return;}
        setView('share');setShareTab('files');
        if(!addShareFiles(files))await Promise.all(files.map(releaseImportedFile));
        await chrome.storage.session.remove(PICKER_SESSION);
      })().catch(()=>undefined).finally(()=>{checking=false;});
    };
    poll();const timer=setInterval(poll,700);
    return ()=>{alive=false;clearInterval(timer);};
  },[popup,driveDraftReady,busy,running,folderStatus]);
  useEffect(()=>{
    if(popup)return;
    let polling=false;
    const timer=setInterval(()=>{if(polling)return;polling=true;void (async()=>{
      const handoff=await get<number>('popup-handoff');
      if(handoff){
        const draft=await get<PanelDraft>('popup-draft');
        if(draft&&Date.now()-draft.created<60000){
          setView(draft.view);if(draft.view==='share')replaceShareFiles(draft.shareFiles||(draft.file?[draft.file]:[]));else setFile(draft.file);setCapId(draft.capId);setCode(draft.code);
          setLevel(draft.level);setArchive(draft.archive);setWordMode(draft.wordMode);
          setDpi(draft.dpi);setPages(draft.pages);setGrayscale(draft.grayscale);
          if(draft.opId){const current=await getOperation(draft.opId);if(current)setOp(current);}
        }
        await remove('popup-handoff');await remove('popup-draft');
      }
      const f=await get<File>('pendingFile');if(f){if(view==='share')replaceShareFiles([f]);else setFile(f);await remove('pendingFile');}
      const pending=await take<Pending>('pending');
      if(pending&&Date.now()-pending.created<60000)applyPending(pending);
    })().catch(()=>undefined).finally(()=>{polling=false;});},500);
    return ()=>clearInterval(timer);
  },[popup,view]);
  async function run(selectedCapId=capId){
    if(!file||running||busy||folderController.current||submitting.current)return;
    if(view==='share'){
      try{validateShareFiles(shareSelection.current);}
      catch(e){if(e instanceof ShareSizeError)setShareSizeError(e);else setError(e instanceof Error?e.message:'Invalid selection.');return;}
    }
    if(view!=='share'&&!actionAllowed(view==='receive'?'share':view,kind) && !(view==='compress'&&archive)){setError('This file is not supported for this action.');return;}
    if(view==='convert'&&!choices.some(c=>c.id===selectedCapId)){setError('Choose an output format.');return;}
    if(view==='convert'){
      try{validateSize(file.size,conversionLimit(kind));}catch(e){setError(e instanceof Error?e.message:'Invalid file.');return;}
    }
    if(view==='receive')return;
    submitting.current=true;setBusy(true);setError('');
    try{
      const id=crypto.randomUUID();
      const options:Record<string,string>=view==='convert'?(selectedCapId==='pdf-to-word'?{mode:wordMode}:['pdf-to-png','pdf-to-jpg'].includes(selectedCapId)?{dpi,pages,grayscale:String(grayscale)}:{}):view==='compress'?(archive?{archive:'true'}:kind==='pdf'?{mode:'quality',level}:{}):{};
      const next:SavedOp={id,action:view,state:'running',capId:selectedCapId,options,inputName:file.name,inputKind:kind};
      if(view==='share')await put('files:'+id,shareSelection.current);else await put('file:'+id,file);
      await put('op:'+id,next);await put('latest',next);setOp(next);
      const response=await chrome.runtime.sendMessage({type:'run',id});
      if(!response?.ok){const failed={...next,state:'error' as const,message:'Could not start processing.'};await put('op:'+id,failed);setOp(failed);}
    }catch(e){setError(e instanceof Error?e.message:'Could not start.');}
    finally{submitting.current=false;setBusy(false);}
  }
  useEffect(()=>{
    if(view!=='share'||busy||!file||autoShare.current!==file)return;
    autoShare.current=undefined;
    setContextStatus('');
    void run();
  },[view,busy,file]);
  async function importUrl(){
    try{
      const url=new URL(pendingUrl);
      if(!['https:','http:'].includes(url.protocol))throw new Error('Unsupported URL.');
      const permission=url.origin+'/*';
      if(!await chrome.permissions.request({origins:[permission]}))throw new Error('Website access was not granted.');
      setBusy(true);setError('');
      if(contextPending){
        const f=await fetchContextFile(url.href,contextPending.name);
        acceptContextFile(f,contextPending);return;
      }
      const response=await fetch(url.href,{redirect:'error',credentials:'omit'});
      if(!response.ok||!response.body)throw new Error('The file could not be accessed.');
      const length=Number(response.headers.get('content-length')||0);validateSize(length);
      const reader=response.body.getReader();const chunks:Uint8Array[]=[];let total=0;
      while(true){const item=await reader.read();if(item.done)break;total+=item.value.length;if(total>MAX_BYTES){await reader.cancel();validateSize(total);}chunks.push(item.value);}
      const name=safeFilename(decodeURIComponent(url.pathname.split('/').pop()||'download'));
      const f=new File(chunks.map(c=>new Uint8Array(c).buffer),name,{type:response.headers.get('content-type')||''});
      select(f);
    }catch(e){setError(e instanceof Error?e.message:'Could not import the file.');}finally{setBusy(false);}
  }
  async function download(blob:File,saveAs:boolean){
    const url=URL.createObjectURL(blob);
    try{await chrome.downloads.download({url,filename:safeFilename(blob.name),saveAs,conflictAction:'uniquify'});}
    catch{setError('Download could not be started.');}
    setTimeout(()=>URL.revokeObjectURL(url),60000);
  }
  async function receiveCode(){
    if(receiving.current||Date.now()<receiveRetryAt)return;
    setError('');setReceived([]);setReceivedText(undefined);if(!validCode(code)){setError('Enter a four-character sharing code.');return;}
    const controller=new AbortController();receiving.current=controller;setBusy(true);
    try{const result=await receiveContent(code.trim(),controller.signal);if(!controller.signal.aborted){if(result.type==='files')setReceived(result.files);else setReceivedText(result.text);}}
    catch(e){
      if(controller.signal.aborted)return;
      setReceived([]);setError(e instanceof Error?e.message:'Could not receive files.');
      if(e instanceof ReceiveLookupError&&e.retryAt>Date.now()){setReceiveNow(Date.now());setReceiveRetryAt(e.retryAt);}
    }finally{if(receiving.current===controller){receiving.current=null;setBusy(false);}}
  }
  async function toggleHover(){
    if(hoverBusy)return;
    setHoverBusy(true);
    try{if(hoverEnabled)await saveHoverPreference(false);else await enableHoverFromGesture();}
    finally{setHoverBusy(false);}
  }
  const drop=(e:DragEvent)=>{e.preventDefault();if(view==='share'){if(shareTab==='files')void prepareSources(signal=>droppedShareSources(e.dataTransfer,signal));}else selectFiles(Array.from(e.dataTransfer.files));};
  const hasSettings=(id:string)=>['pdf-to-word','pdf-to-png','pdf-to-jpg'].includes(id);
  function selectTarget(id:string,fromDrop=false){
    if(running||busy||submitting.current||!choices.some(c=>c.id===id))return;
    setCapId(id);setError('');
    if(fromDrop&&!hasSettings(id))void run(id);
  }
  return <main className={popup?'app popup':'app'}>
    {popup?<PopupHeader onPanel={panel} panelReady={windowId!==undefined} onSettings={()=>setSettings(!settings)} settingsOpen={settings}/>:
      <header><img src="/wordmark.png" alt="ZipDrop"/><button className="icon" onClick={()=>setSettings(!settings)} aria-label="Settings"><Settings size={19}/></button></header>}
    {popup?<PopupNavigation view={view} disabled={running||!!folderStatus} onSelect={v=>{reset();setView(v);}}/>:
      <nav>{(['share','receive','convert','compress'] as View[]).map(v=><button key={v} className={view===v?'active':''} disabled={running||!!folderStatus} onClick={()=>{reset();setView(v);}}>{v[0]!.toUpperCase()+v.slice(1)}</button>)}</nav>}
    {hoverConfigured===false&&<section><h2>Website hover actions</h2><p>Recommended. Allow website access to show ZipDrop actions beside supported files.</p><button disabled={hoverBusy} onClick={()=>void toggleHover().catch(()=>setError('Could not enable hover actions.'))}>Enable hover actions</button><button disabled={hoverBusy} onClick={()=>void saveHoverPreference(false).catch(()=>setError('Could not save your preference.'))}>Not now</button></section>}
    {hoverDenied&&<p role="status">Website hover actions are disabled because website permission was not granted. You can enable them in Settings.</p>}
    {settings&&<section><label><input type="checkbox" checked={hoverEnabled} disabled={hoverBusy} onChange={()=>void toggleHover().catch(()=>setError('Could not update hover actions.'))}/> Enable website hover actions</label><p>Website access is optional. Browser settings can revoke it.</p></section>}
    {contextStatus&&<section role="status"><p>{contextStatus}{contextProgress?' '+formatSize(contextProgress.bytes)+(contextProgress.total?' / '+formatSize(contextProgress.total):''):''}</p>
      {contextPending&&<button onClick={()=>contextCancel.current?.()}>Cancel retrieval</button>}</section>}
    {view==='receive'?<><ReceiveCode code={code} onChange={setCode} busy={busy} onReceive={()=>void receiveCode()} error={error} retrySeconds={retrySeconds}/>
      {receivedText!==undefined&&<ResultCard title="Received text"><p className="received-text-content">{receivedText}</p><button onClick={()=>void navigator.clipboard.writeText(receivedText).catch(()=>setError('Clipboard unavailable.'))}><Copy size={16}/> Copy text</button></ResultCard>}
      {received.length>0&&<ResultCard title="Received files">{received.map((f,i)=><ReceivedFileCard key={f.file_url+':'+i} file={f}/>)}</ResultCard>}</>:
      <><section className={view==='share'?'share-workspace':view==='convert'&&file?'conversion-input-hidden':undefined} onDragOver={e=>e.preventDefault()} onDrop={drop}>
        {view==='share'?<>
          <div className="share-workspace-heading"><span><Send size={20}/></span><div><h2>Share</h2><p>Upload files or text and get a 4-character code</p></div><small>No Login</small></div>
          <div className="share-workspace-tabs" role="tablist" aria-label="Share mode">
            <button type="button" role="tab" disabled={running||busy||!!folderStatus} aria-selected={shareTab==='files'} onClick={()=>setShareTab('files')}><Upload size={15}/> Upload Files</button>
            <button type="button" role="tab" disabled={running||busy||!!folderStatus} aria-selected={shareTab==='text'} onClick={()=>setShareTab('text')}><FileText size={15}/> Share Text</button>
          </div>
          {shareTab==='files'?<ShareSourceControls disabled={running||busy||!!folderStatus||(popup&&!driveDraftReady)} driveStatus={driveStatus} remaining={MAX_BYTES-shareFiles.reduce((n,f)=>n+f.size,0)}
            onFiles={openFiles} onFolder={()=>folderInput.current?.click()} onDrive={launchDrivePicker} onImport={addShareFiles}/>:<ShareTextPanel/>}
        </>:popup?<PopupUpload view={view} disabled={running||busy||!!folderStatus} onBrowse={openFiles}/>:
          <UploadDropZone className="drop" onBrowse={openFiles} disabled={running||busy||!!folderStatus}>
            <Upload size={26}/><p>Drag &amp; drop files here or click to browse</p><button type="button" disabled={running||busy||!!folderStatus} onClick={openFiles}>Choose File</button><small>Maximum 1 GB</small>
          </UploadDropZone>}
        <input ref={input} hidden type="file" multiple={view==='share'}
          onChange={e=>{filePickerOpen.current=false;selectFiles(Array.from(e.target.files||[]));e.target.value='';}}/>
        {view==='share'&&<input ref={node=>{folderInput.current=node;if(node)node.setAttribute('webkitdirectory','');}} hidden type="file" multiple
          onChange={e=>{const files=Array.from(e.target.files||[]);e.target.value='';if(files.length)void prepareSources(()=>({files:[],folders:folderPickerSources(files)}));}}/>}
        {pendingUrl&&<article><p>Access the linked file from {(()=>{try{return new URL(pendingUrl).hostname;}catch{return 'website';}})()}?</p><button disabled={busy} onClick={()=>void importUrl()}>Import linked file</button></article>}
        {view==='share'&&shareTab==='files'&&<ShareSelection files={shareFiles} error={shareSizeError} disabled={running||busy||!!folderStatus} onRemove={index=>{const f=shareSelection.current[index];if(f)void releaseImportedFile(f);replaceShareFiles(shareSelection.current.filter((_,i)=>i!==index));}} onClear={()=>{for(const f of shareSelection.current)void releaseImportedFile(f);replaceShareFiles([]);}}/>}
        {folderStatus&&<div role="status"><p>{folderStatus.phase}{folderStatus.progress!==undefined?' · '+folderStatus.progress+'%':''}</p><button onClick={()=>folderController.current?.abort()}>Cancel preparation</button></div>}
        {folderLimitError&&<div className="receive-alert" role="alert"><div><strong>File size limit exceeded</strong><p>The selected folder or total upload size exceeds the maximum supported limit. Please select a smaller folder or remove some files.</p></div></div>}
        {view!=='share'&&file&&<article className="file"><FileText size={20}/><div><strong>{file.name}</strong><p>{formatSize(file.size)}</p></div><button className="icon" disabled={running} onClick={reset} aria-label="Remove file"><X size={16}/></button></article>}
        {view==='share'&&shareTab==='files'&&<button className="primary" disabled={!file||running||busy||!!folderStatus} onClick={()=>void run()}><Send size={16}/> Upload &amp; Share</button>}
      </section>
      {view==='convert'&&file&&<ConversionOrbit file={file} kind={kind} choices={choices} selected={capId} disabled={running||busy} onSelect={id=>selectTarget(id,true)} onDropTarget={id=>selectTarget(id,true)} onReplace={openFiles}/>}
      {(view==='convert'?Boolean(capId&&hasSettings(capId)):view!=='share')&&
      <section className={view==='convert'?'conversion-settings':undefined}><h2>{view==='convert'?'Conversion settings':popup&&view==='compress'?'Compression settings':view[0]!.toUpperCase()+view.slice(1)+' file'}</h2>
        {view==='convert'&&capId==='pdf-to-word'&&<label>Conversion mode<select value={wordMode} onChange={e=>setWordMode(e.target.value)}><option value="editable">Editable Word</option><option value="visual-fidelity">Visual Fidelity</option></select></label>}
        {view==='convert'&&['pdf-to-png','pdf-to-jpg'].includes(capId)&&<><label>DPI<select value={dpi} onChange={e=>setDpi(e.target.value)}>{[72,150,200,300,600].map(n=><option key={n}>{n}</option>)}</select></label><label>Pages<input value={pages} onChange={e=>setPages(e.target.value)} placeholder="all, 1, 1-3"/></label><label><input type="checkbox" checked={grayscale} onChange={e=>setGrayscale(e.target.checked)}/> Grayscale</label></>}
        {view==='compress'&&kind&&kind!=='zip'&&<label><input type="checkbox" checked={archive} onChange={e=>setArchive(e.target.checked)}/> Create ZIP archive</label>}
        {view==='compress'&&kind==='pdf'&&!archive&&<label>Compression level<select value={level} onChange={e=>setLevel(e.target.value)}><option value="low">Low</option><option value="medium">Recommended</option><option value="high">High</option></select></label>}
        <p>{view==='share'?'Sharing uploads this file to ZipDrop for up to 15 minutes.':'Server conversion and compression send your file to ZipDrop.'}</p>
        <button className="primary" disabled={!file||running||busy||(view==='convert'&&!capId)} onClick={()=>void run()}><Send size={16}/> {popup&&view==='share'?'Upload & Share':view[0]!.toUpperCase()+view.slice(1)}</button>
      </section>}</>}
    {running&&<section><p role="status">{op?.action==='share'?(shareFiles.some(f=>preparedArchives.current.has(f))?'Uploading ZIP':'Uploading to ZipDrop'):op?.action==='convert'?'Converting':'Compressing'}{op?.progress!==undefined?' · '+op.progress+'%':'…'}</p><button onClick={()=>void chrome.runtime.sendMessage({type:'cancel',id:op?.id})}>Cancel</button></section>}
    {op?.state==='error'||op?.state==='cancelled'?<p role="alert">{op.message}</p>:null}
    {op?.state==='complete'&&(view!=='share'||shareTab==='files')&&<ResultCard title={op.action==='convert'?'Conversion complete':op.action==='share'&&shareFiles.some(f=>preparedArchives.current.has(f))?'Folder shared successfully.':'Complete'}>{op.action==='convert'&&op.inputName&&<p>Original: {op.inputName} {op.inputKind&&' · '+op.inputKind.toUpperCase()}</p>}{op.code&&<><strong className="code">{op.code}</strong>{op.expiresAt&&<p>Expires {new Date(op.expiresAt).toLocaleString()}</p>}<ActionGrid><ResultAction icon={Copy} onClick={()=>void navigator.clipboard.writeText(op.code!).catch(()=>setError('Clipboard unavailable.'))}>Copy code</ResultAction>{op.link&&<ResultAction icon={Link} onClick={()=>void navigator.clipboard.writeText(op.link!).catch(()=>setError('Clipboard unavailable.'))}>Copy download link</ResultAction>}</ActionGrid></>}
      {extracted.map((f,i)=><article className="result-item" key={i}><ResultFileInfo name={f.name} size={f.size} type={f.type}/><ActionGrid><ResultAction icon={Save} primary wide onClick={()=>void download(f,true)}>Save As</ResultAction></ActionGrid></article>)}
      {output&&<><ResultFileInfo name={output.name} size={output.size} type={output.type}/>{op.action==='compress'&&op.originalSize!==undefined&&op.originalSize>0&&<p>Original: {formatSize(op.originalSize)} · Size reduction: {((1-output.size/op.originalSize)*100).toFixed(1)}%</p>}<ActionGrid><ResultAction icon={Download} primary onClick={()=>void download(output,false)}>Download</ResultAction><ResultAction icon={Save} onClick={()=>void download(output,true)}>Save As</ResultAction><ResultAction icon={Share2} onClick={()=>{replaceShareFiles([output]);setView('share');setOp(undefined);setOutput(undefined);void remove('latest');}}>{op.action==='convert'?'Share with ZipDrop':'Share output'}</ResultAction>{actionAllowed('convert',detectFile(output.name,output.type))&&<ResultAction icon={Repeat2} onClick={()=>{setFile(output);setCapId('');setView('convert');setOp(undefined);setOutput(undefined);void remove('latest');}}>Convert again</ResultAction>}{(actionAllowed('compress',detectFile(output.name,output.type))||detectFile(output.name,output.type)==='zip')&&<ResultAction icon={Archive} onClick={()=>{setFile(output);setArchive(false);setView('compress');setOp(undefined);setOutput(undefined);void remove('latest');}}>Compress again</ResultAction>}</ActionGrid></>}
      <ActionGrid><ResultAction icon={RotateCcw} wide onClick={reset}>{op.action==='convert'?'Convert another file':'Reset'}</ResultAction></ActionGrid></ResultCard>}
    {error&&view!=='receive'&&<p role="alert">{error}</p>}
    <Explore popup={popup}/>
  </main>;
}

