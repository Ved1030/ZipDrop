import { useEffect, useRef, useState } from 'react';
import { Download, Eye, File, FilePenLine, FileText, FileImage, FileType, Image, Share2, Copy, X } from 'lucide-react';
import { downloadUrl, type ReceivedFile } from './api';
import { safeFilename } from './core';
import { requestSharedDownload } from './downloadRetry';
import { ActionGrid, ResultAction, ResultFileInfo } from './ResultCard';
import { forwardReceivedFile, previewReceivedFile, receivedEditorUrl, receivedKind, receivedPreviewKind } from './receivedActions';

type Preview=Awaited<ReturnType<typeof previewReceivedFile>>;
export function ReceivedFileCard({file}:{file:ReceivedFile}){
  const kind=receivedKind(file), previewKind=receivedPreviewKind(file);
  const [error,setError]=useState('');
  const [forwarding,setForwarding]=useState(false);
  const [progress,setProgress]=useState(0);
  const [code,setCode]=useState('');
  const [previewOpen,setPreviewOpen]=useState(false);
  const [preview,setPreview]=useState<Preview>();
  const forwardController=useRef<AbortController|null>(null);
  const previewController=useRef<AbortController|null>(null);
  const objectUrl=useRef('');
  function clearPreview(){
    previewController.current?.abort();previewController.current=null;
    if(objectUrl.current){URL.revokeObjectURL(objectUrl.current);objectUrl.current='';}
  }
  useEffect(()=>()=>{forwardController.current?.abort();clearPreview();},[]);
  function download(){
    setError('');try{void requestSharedDownload(downloadUrl(file.file_url),safeFilename(file.file_name)).catch(()=>setError('Download could not be started.'));}
    catch{setError('Unsupported download URL.');}
  }
  function edit(){
    setError('');try{
      const url=receivedEditorUrl(file);if(!url)throw new Error('No editor is available for this file.');
      void chrome.tabs.create({url}).catch(()=>setError('The editor could not be opened.'));
    }catch(e){setError(e instanceof Error?e.message:'The editor could not be opened.');}
  }
  async function forward(){
    if(forwardController.current)return;
    setError('');setCode('');setProgress(0);setForwarding(true);
    const controller=new AbortController();forwardController.current=controller;
    try{const next=await forwardReceivedFile(file,controller.signal,setProgress);if(!controller.signal.aborted)setCode(next);}
    catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:'Could not forward the file.');}
    finally{if(forwardController.current===controller){forwardController.current=null;setForwarding(false);}}
  }
  async function togglePreview(){
    setError('');if(previewOpen){clearPreview();setPreview(undefined);setPreviewOpen(false);return;}
    setPreviewOpen(true);setPreview(undefined);
    const controller=new AbortController();previewController.current=controller;
    try{
      const result=await previewReceivedFile(file,controller.signal);
      if(controller.signal.aborted){if('url' in result)URL.revokeObjectURL(result.url);return;}
      if('url' in result)objectUrl.current=result.url;
      setPreview(result);
    }catch(e){if(!controller.signal.aborted){setError(e instanceof Error?e.message:'Preview could not be loaded.');setPreviewOpen(false);}}
  }
  const editorLabel=kind==='image'?'Edit Image':kind==='pdf'?'Edit PDF':kind==='document'||(kind==='text'&&/\.(txt|md|markdown)$/i.test(file.file_name))?'Edit Document':undefined;
  return <article className="result-item received-file-card" data-kind={kind||'other'}>
    <ResultFileInfo name={file.file_name} size={file.file_size} type={file.mime_type}
      icon={kind==='image'?FileImage:kind==='pdf'?FileType:kind==='document'||kind==='text'?FileText:File}/>
    <ActionGrid>
      <ResultAction icon={Download} primary onClick={download}>Download</ResultAction>
      {editorLabel&&<ResultAction icon={kind==='image'?Image:FilePenLine} onClick={edit}>{editorLabel}</ResultAction>}
      <ResultAction icon={Share2} disabled={forwarding} onClick={()=>void forward()}>Forward</ResultAction>
      {previewKind&&<ResultAction icon={Eye} aria-expanded={previewOpen} onClick={()=>void togglePreview()}>Preview</ResultAction>}
    </ActionGrid>
    {forwarding&&<div className="received-action-status" role="status">Forwarding · {progress}% <button type="button" onClick={()=>forwardController.current?.abort()}><X size={14}/> Cancel</button></div>}
    {code&&<div className="received-action-status" role="status"><span>Forward code: <strong>{code}</strong></span><button type="button" onClick={()=>void navigator.clipboard.writeText(code).catch(()=>setError('Clipboard unavailable.'))}><Copy size={14}/> Copy</button></div>}
    {previewOpen&&<div className="received-preview" aria-label="File preview">
      {!preview?<p role="status">Loading preview…</p>:'text' in preview?<><p>Plain text preview, up to 128 KB</p><pre>{preview.text}</pre></>:
        preview.kind==='image'?<img src={preview.url} alt={'Preview of '+file.file_name}/>:<iframe title={'PDF preview of '+file.file_name} src={preview.url}/>} 
    </div>}
    {error&&<div className="receive-alert" role="alert">{error}</div>}
  </article>;
}
