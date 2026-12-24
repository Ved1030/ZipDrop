import { useEffect, useRef, useState, type FormEvent } from 'react';
import { File, Folder, Link2, Upload, Type, Download, X, Send, Copy, Check } from 'lucide-react';
import { importUrlFile, releaseImportedFile } from './shareImports';
import { API } from './api';
import { formatSize, validCode } from './core';
import { ShareSizeError } from './shareFilesPolicy';
import { UploadDropZone } from './UploadDropZone';

function DriveIcon(){return <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="#34a853" d="M8 3h6L6 18H0z"/><path fill="#4285f4" d="M0 18h18l4-6H4z"/><path fill="#fbbc04" d="M8 3h7l9 15h-7z"/></svg>}

export function ShareSourceControls({disabled,remaining,driveStatus,onFiles,onFolder,onDrive,onImport}:{disabled:boolean;remaining:number;driveStatus?:string;onFiles:()=>void;onFolder:()=>void;onDrive:()=>void;onImport:(files:File[])=>boolean}){
  const [urlOpen,setUrlOpen]=useState(false);
  return <>
    <div className="share-source-grid">
      <button type="button" disabled={disabled} onClick={onFiles}><File size={16}/> Files</button>
      <button type="button" disabled={disabled} onClick={onFolder}><Folder size={16}/> Folder</button>
      <button type="button" disabled={disabled} onClick={onDrive}><DriveIcon/> Google Drive</button>
      <button type="button" disabled={disabled} onClick={()=>setUrlOpen(true)}><Link2 size={16}/> From URL</button>
    </div>
    {driveStatus&&<small role="status">{driveStatus}</small>}
    <UploadDropZone className="drop share-drop" onBrowse={onFiles} disabled={disabled}>
      <span className="popup-upload-icon"><Upload size={23} aria-hidden="true"/></span><p>Drag &amp; drop files here or click to browse</p><small>Maximum 1 GB combined</small>
    </UploadDropZone>
    {urlOpen&&<UrlDialog remaining={remaining} onClose={()=>setUrlOpen(false)} onImport={onImport}/>}
  </>;
}

function UrlDialog({remaining,onClose,onImport}:{remaining:number;onClose:()=>void;onImport:(files:File[])=>boolean}){
  const [url,setUrl]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[status,setStatus]=useState('');
  const controller=useRef<AbortController|null>(null),dialog=useRef<HTMLDivElement>(null);
  const close=useRef(onClose);close.current=onClose;
  useEffect(()=>{
    const previous=document.activeElement as HTMLElement|null;dialog.current?.focus();
    const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){controller.current?.abort();close.current();}};
    document.addEventListener('keydown',key);
    return ()=>{document.removeEventListener('keydown',key);controller.current?.abort();previous?.focus();};
  },[]);
  async function submit(e:FormEvent){
    e.preventDefault();if(controller.current)return;
    const c=new AbortController();controller.current=c;setBusy(true);setError('');
    try{
      const file=await importUrlFile(url,remaining,c.signal,n=>setStatus('Importing · '+formatSize(n)));
      if(c.signal.aborted){await releaseImportedFile(file);return;}
      if(!onImport([file])){await releaseImportedFile(file);throw new Error('The selected file could not be added. Check the combined 1 GB limit.');}
      onClose();
    }catch(e){if(!c.signal.aborted)setError(e instanceof ShareSizeError?'File size limit exceeded. The combined size of your selected files exceeds 1 GB.':e instanceof Error?e.message:'Import failed. Please try again.');}
    finally{if(controller.current===c){controller.current=null;setBusy(false);setStatus('');}}
  }
  const closeDialog=()=>{controller.current?.abort();onClose();};
  return <div className="share-import-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)closeDialog();}}>
    <div className="share-import-dialog" role="dialog" aria-modal="true" aria-label="Import from URL" tabIndex={-1} ref={dialog}>
      <div className="share-dialog-heading"><span><Link2 size={19}/></span><h2>Import from URL</h2><button type="button" className="icon" aria-label="Close" onClick={closeDialog}><X size={16}/></button></div>
      <form onSubmit={submit}>
        <p>Enter a direct download link to import a file.</p>
        <label>File URL<input type="url" placeholder="https://example.com/file.pdf" value={url} onChange={e=>setUrl(e.target.value)} required disabled={busy}/></label>
        <div className="share-dialog-actions"><button type="button" onClick={closeDialog}>Cancel</button><button className="primary" disabled={busy||!url.trim()}><Download size={15}/> Import File</button></div>
      </form>
      {status&&<p role="status">{status}</p>}{error&&<p className="receive-alert" role="alert">{error}</p>}
      {busy&&<button type="button" onClick={()=>{controller.current?.abort();controller.current=null;setBusy(false);setStatus('');}}>Cancel import</button>}
    </div>
  </div>;
}

export function ShareTextPanel(){
  const [text,setText]=useState(''),[code,setCode]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[copied,setCopied]=useState(false),[expires,setExpires]=useState(0),[now,setNow]=useState(Date.now());
  const request=useRef<AbortController|null>(null);
  useEffect(()=>()=>request.current?.abort(),[]);
  useEffect(()=>{if(!expires)return;const timer=setInterval(()=>setNow(Date.now()),1000);return ()=>clearInterval(timer);},[expires]);
  async function submit(e:FormEvent){
    e.preventDefault();if(!text.trim()||request.current)return;
    const controller=new AbortController();request.current=controller;setBusy(true);setError('');setCode('');
    try{
      const response=await fetch(API+'/api/share-text',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text}),signal:controller.signal});
      const data=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(data.error||'Text sharing failed. Please try again.');
      if(!validCode(data.code||''))throw new Error('Invalid share response.');
      setCode(data.code);setNow(Date.now());setExpires(Date.now()+15*60*1000);
    }catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:'Text sharing failed.');}
    finally{request.current=null;setBusy(false);}
  }
  const seconds=Math.max(0,Math.ceil((expires-now)/1000));
  return <form className="share-text-panel" onSubmit={submit}>
    <label><span><Type size={15}/> Type or paste text, notes, or code</span>
      <textarea value={text} onChange={e=>setText(e.target.value.slice(0,50000))} maxLength={50000} placeholder="Paste your text here..." rows={7}/></label>
    <small>{text.length}/50000</small>
    {error&&<p role="alert" className="receive-alert">{error}</p>}
    <button className="primary" disabled={busy||!text.trim()}><Send size={16}/> {busy?'Sharing…':'Share Text'}</button>
    {code&&<div className="share-text-result"><strong>Your share code</strong><div className="code">{code}</div>
      <p>{seconds?'Expires in '+String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0'):'Expired'}</p>
      <button type="button" onClick={()=>void navigator.clipboard.writeText(code).then(()=>{setCopied(true);setTimeout(()=>setCopied(false),1500);}).catch(()=>setError('Clipboard unavailable.'))}>{copied?<Check size={15}/>:<Copy size={15}/>} {copied?'Copied':'Copy code'}</button>
    </div>}
  </form>;
}
