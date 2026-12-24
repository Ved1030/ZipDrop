import { useEffect, useRef, useState, type DragEvent } from 'react';
import { Upload, Send, Download, FileText, RotateCcw, Copy, PanelRightOpen, Settings, ArrowRight, X } from 'lucide-react';
import { actionAllowed, conversionLimit, conversionsFor, detectFile, formatSize, MAX_BYTES, safeFilename, validCode, validateSize, type Action, type Operation } from './core';
import { get, getOperation, put, remove } from './store';
import { receive, downloadUrl, type ReceivedFile } from './api';
import { ReceiveCode } from './ReceiveCode';
import { ConversionOrbit } from './ConversionOrbit';
import { fetchContextFile } from './contextFiles';
import { PolicyGate } from './Onboarding';
import { Explore } from './Explore';
import { requestSharedDownload } from './downloadRetry';
type Pending={action:Action;url?:string;name?:string;context?:boolean;message?:string;created:number};
type SavedOp=Operation & {capId?:string;options?:Record<string,string>;inputName?:string;inputKind?:string};
type View=Action|'receive';
type PanelDraft={view:View;file?:File;capId:string;code:string;level:string;archive:boolean;wordMode:string;dpi:string;pages:string;grayscale:boolean;opId?:string;created:number};
export function App({popup=false}:{popup?:boolean}){
  return <PolicyGate popup={popup}><Workspace popup={popup}/></PolicyGate>;
}
function Workspace({popup}:{popup:boolean}){
  const [view,setView]=useState<View>('share');
  const [file,setFile]=useState<File>();
  const [capId,setCapId]=useState('');
  const [op,setOp]=useState<SavedOp>();
  const [output,setOutput]=useState<File>();
  const [extracted,setExtracted]=useState<File[]>([]);
  const [code,setCode]=useState('');
  const [received,setReceived]=useState<ReceivedFile[]>([]);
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
  const [settings,setSettings]=useState(false);
  const [hoverEnabled,setHoverEnabled]=useState(false);
  const [windowId,setWindowId]=useState<number>();
  const input=useRef<HTMLInputElement>(null);
  const submitting=useRef(false);
  const kind=file?detectFile(file.name,file.type):undefined;
  const choices=conversionsFor(kind);
  const running=op?.state==='running';
  useEffect(()=>{
    if(!popup)return;
    void chrome.windows.getCurrent().then(w=>setWindowId(w.id)).catch(()=>setError('Could not identify the browser window.'));
    let alive=true;
    void get<Operation>('latest').then(async latest=>{
      if(!latest||!alive)return;
      const current=await getOperation(latest.id);
      if(!alive||current?.state!=='running')return;
      const selected=await get<File>('file:'+current.id);
      if(alive){
        const saved=current as SavedOp;
        setOp(saved);setView(saved.action);setFile(selected);setCapId(saved.capId||'');
      }
    }).catch(()=>undefined);
    return ()=>{alive=false;};
  },[popup]);
  useEffect(()=>{
    if(!popup)return;
    const draft:PanelDraft={view,file,capId,code,level,archive,wordMode,dpi,pages,grayscale,opId:op?.id,created:Date.now()};
    void put('popup-draft',draft).catch(()=>setError('Could not save the panel handoff.'));
  },[popup,view,file,capId,code,level,archive,wordMode,dpi,pages,grayscale,op?.id]);
  useEffect(()=>{
    if(popup)return;
    let alive=true;
    void get<Pending>('pending').then(async p=>{
      if(!alive||!p||Date.now()-p.created>60000)return;
      await remove('pending');applyPending(p);
    });
    void get<Operation>('latest').then(async latest=>{if(alive&&latest){let current=await getOperation(latest.id);
      if(current?.state==='running'){
        const status=await chrome.runtime.sendMessage({type:'query-offscreen',id:current.id}).catch(()=>undefined);
        if(!status?.running){current={...current,state:'error',message:'Processing was interrupted. Check the share before retrying.'};await put('op:'+current.id,current);await remove('file:'+current.id);}
      }
      if(alive&&current)setOp(current);
    }});
    void chrome.storage.local.get('hoverEnabled').then(v=>{if(alive)setHoverEnabled(Boolean(v.hoverEnabled));});
    return ()=>{alive=false;};
  },[popup]);
  useEffect(()=>{
    if(!op?.id)return;
    let alive=true;
    const poll=async()=>{const current=await getOperation(op.id);if(!alive||!current)return;
      setOp(current);if(current.state==='complete'){setOutput(await get<File>('output:'+current.id));setExtracted(await get<File[]>('outputs:'+current.id)||[]);}};
    void poll();const timer=setInterval(()=>void poll(),700);
    return ()=>{alive=false;clearInterval(timer);};
  },[op?.id]);
  function reset(){if(op){void remove('output:'+op.id);void remove('outputs:'+op.id);void remove('op:'+op.id);}setOp(undefined);setOutput(undefined);setExtracted([]);setFile(undefined);setCapId('');setArchive(false);setError('');setReceived([]);setPendingUrl('');setContextPending(undefined);setBusy(false);void remove('latest');}
  function applyPending(p:Pending){
    setView(p.action);setFile(undefined);setCapId('');setOutput(undefined);setOp(undefined);
    setPendingUrl(p.url||'');setError(p.message||'');setContextPending(p.context&&p.url?p:undefined);
  }
  function acceptContextFile(f:File,p:Pending){
    const detected=detectFile(f.name,f.type);
    if(!detected||!actionAllowed(p.action,detected))throw new Error('This file does not support the selected action. Choose a supported file manually.');
    validateSize(f.size);
    if(p.action==='convert')validateSize(f.size,conversionLimit(detected));
    setFile(f);setCapId('');setOutput(undefined);setOp(undefined);setPendingUrl('');setContextPending(undefined);setError('');
  }
  useEffect(()=>{
    if(!contextPending?.url||popup)return;
    const p=contextPending;
    const controller=new AbortController();let active=true;
    const url=p.url!;
    void (async()=>{
      const origin=new URL(url).origin+'/*';
      if(!await chrome.permissions.contains({origins:[origin]})||!active)return;
      setBusy(true);
      try{const f=await fetchContextFile(url,p.name,controller.signal);if(active)acceptContextFile(f,p);}
      catch(error){if(active)setError(error instanceof Error?error.message:'Choose the downloaded file manually.');}
      finally{if(active)setBusy(false);}
    })().catch(error=>{if(active)setError(error instanceof Error?error.message:'Could not access the attachment. Choose it manually.');});
    return ()=>{active=false;controller.abort();};
  },[contextPending,popup]);
  function select(f?:File){
    if(!f)return;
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
  function panel(){
    if(windowId===undefined){setError('Could not identify the browser window.');return;}
    // Chrome requires this call in the click handler, before any asynchronous work.
    const opening=chrome.sidePanel.open({windowId});
    const draft:PanelDraft={view,file,capId,code,level,archive,wordMode,dpi,pages,grayscale,opId:op?.id,created:Date.now()};
    void Promise.all([opening,put('popup-draft',draft).then(()=>put('popup-handoff',draft.created))])
      .then(()=>window.close()).catch(error=>{
        void remove('popup-handoff');
        console.warn('Side panel opening failed:',error instanceof Error?error.message:String(error));
        setError('Could not open the side panel.');
      });
  }
  useEffect(()=>{
    if(popup)return;
    let polling=false;
    const timer=setInterval(()=>{if(polling)return;polling=true;void (async()=>{
      const handoff=await get<number>('popup-handoff');
      if(handoff){
        const draft=await get<PanelDraft>('popup-draft');
        if(draft&&Date.now()-draft.created<60000){
          setView(draft.view);setFile(draft.file);setCapId(draft.capId);setCode(draft.code);
          setLevel(draft.level);setArchive(draft.archive);setWordMode(draft.wordMode);
          setDpi(draft.dpi);setPages(draft.pages);setGrayscale(draft.grayscale);
          if(draft.opId){const current=await getOperation(draft.opId);if(current)setOp(current);}
        }
        await remove('popup-handoff');await remove('popup-draft');
      }
      const f=await get<File>('pendingFile');if(f){setFile(f);await remove('pendingFile');}
      const pending=await get<Pending>('pending');
      if(pending&&Date.now()-pending.created<60000){applyPending(pending);await remove('pending');}
    })().catch(()=>undefined).finally(()=>{polling=false;});},500);
    return ()=>clearInterval(timer);
  },[popup]);
  async function run(selectedCapId=capId){
    if(!file||running||busy||submitting.current)return;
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
      await put('file:'+id,file);await put('op:'+id,next);await put('latest',next);setOp(next);
      const response=await chrome.runtime.sendMessage({type:'run',id});
      if(!response?.ok){const failed={...next,state:'error' as const,message:'Could not start processing.'};await put('op:'+id,failed);setOp(failed);}
    }catch(e){setError(e instanceof Error?e.message:'Could not start.');}
    finally{submitting.current=false;setBusy(false);}
  }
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
    setError('');if(!validCode(code)){setError('Enter a four-character sharing code.');return;}
    setBusy(true);try{setReceived(await receive(code.trim()));}catch(e){setError(e instanceof Error?e.message:'Could not receive files.');}finally{setBusy(false);}
  }
  async function toggleHover(){
    if(hoverEnabled){await chrome.scripting.unregisterContentScripts({ids:['zipdrop-hover']}).catch(()=>undefined);await chrome.storage.local.set({hoverEnabled:false});setHoverEnabled(false);return;}
    const granted=await chrome.permissions.request({origins:['https://*/*','http://*/*']});
    if(!granted)return;
    await chrome.scripting.registerContentScripts([{id:'zipdrop-hover',js:['hover.js'],matches:['https://*/*','http://*/*'],runAt:'document_idle'}]).catch(e=>{throw e;});
    await chrome.storage.local.set({hoverEnabled:true});setHoverEnabled(true);
  }
  const drop=(e:DragEvent)=>{e.preventDefault();select(e.dataTransfer.files[0]);};
  const hasSettings=(id:string)=>['pdf-to-word','pdf-to-png','pdf-to-jpg'].includes(id);
  function selectTarget(id:string,fromDrop=false){
    if(running||busy||submitting.current||!choices.some(c=>c.id===id))return;
    setCapId(id);setError('');
    if(fromDrop&&!hasSettings(id))void run(id);
  }
  return <main className={popup?'app popup':'app'}>
    <header><img src="/wordmark.png" alt="ZipDrop"/>{!popup&&<button className="icon" onClick={()=>setSettings(!settings)} aria-label="Settings"><Settings size={19}/></button>}</header>
    <nav>{(['share','receive','convert','compress'] as View[]).map(v=><button key={v} className={view===v?'active':''} disabled={running} onClick={()=>{reset();setView(v);}}>{v[0]!.toUpperCase()+v.slice(1)}</button>)}</nav>
    {settings&&<section><label><input type="checkbox" checked={hoverEnabled} onChange={()=>void toggleHover().catch(()=>setError('Could not enable hover actions.'))}/> Enable website hover actions</label><p>Website access is optional. Browser settings can revoke it.</p></section>}
    {view==='receive'?<><ReceiveCode code={code} onChange={setCode} busy={busy} onReceive={()=>void receiveCode()}/>
      {received.length>0&&<section>{received.map((f,i)=><article key={i}><strong>{f.file_name}</strong><p>{formatSize(f.file_size)}</p><button onClick={()=>{try{void requestSharedDownload(downloadUrl(f.file_url),safeFilename(f.file_name)).catch(()=>setError('Download could not be started.'));}catch{setError('Unsupported download URL.');}}}><Download size={16}/> Save as</button></article>)}</section>}</>:
      <><section className={view==='convert'&&file?'conversion-input-hidden':undefined} onDragOver={e=>e.preventDefault()} onDrop={drop}>
        <div className="drop"><Upload size={26}/><p>Drop a file here</p><button disabled={running} onClick={()=>input.current?.click()}>Choose File</button><small>Maximum 1 GB</small></div>
        <input ref={input} hidden type="file" onChange={e=>{select(e.target.files?.[0]);e.target.value='';}}/>
        {pendingUrl&&<article><p>Access the linked file from {(()=>{try{return new URL(pendingUrl).hostname;}catch{return 'website';}})()}?</p><button disabled={busy} onClick={()=>void importUrl()}>Import linked file</button></article>}
        {file&&<article className="file"><FileText size={20}/><div><strong>{file.name}</strong><p>{formatSize(file.size)}</p></div><button className="icon" disabled={running} onClick={reset} aria-label="Remove file"><X size={16}/></button></article>}
      </section>
      {view==='convert'&&file&&<ConversionOrbit file={file} kind={kind} choices={choices} selected={capId} disabled={running||busy} onSelect={id=>selectTarget(id,true)} onDropTarget={id=>selectTarget(id,true)} onReplace={()=>input.current?.click()}/>}
      {(view==='convert'?Boolean(capId&&hasSettings(capId)):!popup)&&
      <section className={view==='convert'?'conversion-settings':undefined}><h2>{view==='convert'?'Conversion settings':view[0]!.toUpperCase()+view.slice(1)+' file'}</h2>
        {view==='convert'&&capId==='pdf-to-word'&&<label>Conversion mode<select value={wordMode} onChange={e=>setWordMode(e.target.value)}><option value="editable">Editable Word</option><option value="visual-fidelity">Visual Fidelity</option></select></label>}
        {view==='convert'&&['pdf-to-png','pdf-to-jpg'].includes(capId)&&<><label>DPI<select value={dpi} onChange={e=>setDpi(e.target.value)}>{[72,150,200,300,600].map(n=><option key={n}>{n}</option>)}</select></label><label>Pages<input value={pages} onChange={e=>setPages(e.target.value)} placeholder="all, 1, 1-3"/></label><label><input type="checkbox" checked={grayscale} onChange={e=>setGrayscale(e.target.checked)}/> Grayscale</label></>}
        {view==='compress'&&kind&&kind!=='zip'&&<label><input type="checkbox" checked={archive} onChange={e=>setArchive(e.target.checked)}/> Create ZIP archive</label>}
        {view==='compress'&&kind==='pdf'&&!archive&&<label>Compression level<select value={level} onChange={e=>setLevel(e.target.value)}><option value="low">Low</option><option value="medium">Recommended</option><option value="high">High</option></select></label>}
        <p>{view==='share'?'Sharing uploads this file to ZipDrop for up to 15 minutes.':'Server conversion and compression send your file to ZipDrop.'}</p>
        <button className="primary" disabled={!file||running||busy||(view==='convert'&&!capId)} onClick={()=>void run()}><Send size={16}/> {view[0]!.toUpperCase()+view.slice(1)}</button>
      </section>}</>}
    {popup&&<button className="primary" disabled={windowId===undefined} onClick={panel}><PanelRightOpen size={17}/> Open side panel</button>}
    {running&&<section><p role="status">Processing{op?.progress!==undefined?' · '+op.progress+'%':'…'}</p><button onClick={()=>void chrome.runtime.sendMessage({type:'cancel',id:op?.id})}>Cancel</button></section>}
    {op?.state==='error'||op?.state==='cancelled'?<p role="alert">{op.message}</p>:null}
    {op?.state==='complete'&&<section><h2>{op.action==='convert'?'Conversion complete':'Complete'}</h2>{op.action==='convert'&&op.inputName&&<p>Original: {op.inputName} {op.inputKind&&' · '+op.inputKind.toUpperCase()}</p>}{op.code&&<><strong className="code">{op.code}</strong>{op.expiresAt&&<p>Expires {new Date(op.expiresAt).toLocaleString()}</p>}<button onClick={()=>void navigator.clipboard.writeText(op.code!).catch(()=>setError('Clipboard unavailable.'))}> <Copy size={16}/> Copy code</button>{op.link&&<button onClick={()=>void navigator.clipboard.writeText(op.link!).catch(()=>setError('Clipboard unavailable.'))}>Copy download link</button>}</>}
      {extracted.map((f,i)=><article key={i}><strong>{f.name}</strong><p>{formatSize(f.size)}</p><button onClick={()=>void download(f,true)}><Download size={16}/> Save As</button></article>)}
      {output&&<><strong>{output.name}</strong><p>{op.action==='convert'&&detectFile(output.name,output.type)?detectFile(output.name,output.type)?.toUpperCase()+' · ':''}{formatSize(output.size)}</p>{op.action==='compress'&&op.originalSize!==undefined&&op.originalSize>0&&<p>Original: {formatSize(op.originalSize)} · Size reduction: {((1-output.size/op.originalSize)*100).toFixed(1)}%</p>}<button onClick={()=>void download(output,false)}><Download size={16}/> Download</button><button onClick={()=>void download(output,true)}>Save As</button><button onClick={()=>{setFile(output);setView('share');setOp(undefined);setOutput(undefined);void remove('latest');}}>{op.action==='convert'?'Share with ZipDrop':'Share output'} <ArrowRight size={16}/></button>{actionAllowed('convert',detectFile(output.name,output.type))&&<button onClick={()=>{setFile(output);setCapId('');setView('convert');setOp(undefined);setOutput(undefined);void remove('latest');}}>Convert again</button>}{(actionAllowed('compress',detectFile(output.name,output.type))||detectFile(output.name,output.type)==='zip')&&<button onClick={()=>{setFile(output);setArchive(false);setView('compress');setOp(undefined);setOutput(undefined);void remove('latest');}}>Compress again</button>}</>}
      <button onClick={reset}><RotateCcw size={16}/> {op.action==='convert'?'Convert another file':'Reset'}</button></section>}
    {error&&<p role="alert">{error}</p>}
    <Explore popup={popup}/>
  </main>;
}

