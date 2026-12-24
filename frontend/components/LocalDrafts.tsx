"use client";
import {useEffect,useRef,useState} from 'react';
import {cleanupSessions,deleteSession,listSessions,newSessionId,saveSession,sessionInput,type EditingSession} from '@/lib/editing-sessions';
import {deleteLegacyWordDrafts,listLegacyWordDrafts,readEditorRecoveryRecord} from '@/lib/editor/recovery';
import {clearLegacyPdfDrafts,deletePdfRecovery,listLegacyPdfDrafts,readPdfRecovery,restorePdfRecovery} from '@/lib/pdf-editor/recovery';

export default function LocalDrafts({currentId}:{currentId?:string}){
  const dialog=useRef<HTMLDialogElement>(null);
  const [items,setItems]=useState<EditingSession[]>([]),[error,setError]=useState('');
  const [legacy,setLegacy]=useState<Array<{key:string;name:string;timestamp:number}>>([]);
  const [legacyPdfs,setLegacyPdfs]=useState<Array<{key:string;name:string;savedAt:number}>>([]);
  const refresh=async()=>{try{await cleanupSessions();setItems(await listSessions());setLegacy(await listLegacyWordDrafts().catch(()=>[]));setLegacyPdfs(await listLegacyPdfDrafts().catch(()=>[]));setError('');}catch{setError('Local drafts are unavailable in this browser.');}};
  const restoreLegacy=async(key:string)=>{
    try{
      const record=await readEditorRecoveryRecord(key);
      if(!record?.original||!record.fileName.toLowerCase().endsWith('.docx'))throw Error();
      const mime='application/vnd.openxmlformats-officedocument.wordprocessingml.document';
      await saveSession({...sessionInput(newSessionId(),'word',record.fileName,mime,new Blob([record.original],{type:mime})),draft:record});
      await refresh();
    }catch{setError('Could not restore this older draft. The original draft was kept.');}
  };
  const restorePdf=async(key:string)=>{
    try{
      const record=await readPdfRecovery(key);if(!record)throw Error();
      const source=new Blob([record.bytes],{type:'application/pdf'});
      await saveSession({...sessionInput(newSessionId(),'pdf',record.name,'application/pdf',source),draft:restorePdfRecovery(record)});
      await refresh();
    }catch{setError('Could not restore this older PDF draft. The original draft was kept.');}
  };
  const removeLegacy=async(key:string,pdf:boolean)=>{
    if(!window.confirm('Delete this older local draft? This cannot be undone.'))return;
    try{if(pdf)await deletePdfRecovery(key);else await deleteLegacyWordDrafts(key);await refresh();}
    catch{setError('Could not delete this local draft.');}
  };
  useEffect(()=>()=>dialog.current?.close(),[]);
  const remove=async(id?:string)=>{
    if(!window.confirm(id?'Delete this local draft? This cannot be undone.':'Delete all local drafts? This cannot be undone.'))return;
    try{await deleteSession(id);if(!id){await deleteLegacyWordDrafts();await clearLegacyPdfDrafts();}await refresh();}catch{setError('Could not delete local drafts.');}
  };
  return <><button type="button" className="btn-secondary" onClick={()=>{dialog.current?.showModal();void refresh();}}>Local drafts</button>
    <dialog ref={dialog} style={{width:'min(480px, calc(100vw - 32px))',maxHeight:'80vh',overflow:'auto',border:'1px solid var(--border-color, #cbd5e1)',borderRadius:12,padding:24,color:'inherit',background:'var(--background, white)'}}>
      <h2>Local drafts</h2><p>Drafts stay in this browser and are eligible for removal seven days after the last save. On shared devices, delete drafts when finished.</p>
      {error&&<p role="alert">{error}</p>}
      {items.length===0&&legacy.length===0&&legacyPdfs.length===0&&!error&&<p>No saved drafts.</p>}
      <ul style={{listStyle:'none',padding:0}}>{items.map(item=><li key={item.id} style={{display:'flex',alignItems:'center',gap:12,padding:'10px 0',borderBottom:'1px solid #cbd5e1'}}>
        <a style={{flex:1,minWidth:0,overflowWrap:'anywhere'}} href={`${item.kind==='image'?'/image-tools/editor':'/editor'}?session=${item.id}`} target="_blank" rel="noopener noreferrer">{item.filename} · {item.kind}{item.id===currentId?' (current)':''}</a>
        <button type="button" onClick={()=>void remove(item.id)}>Delete</button>
      </li>)}</ul>
      {legacy.length>0&&<><h3>Older Word drafts</h3><p>Restore an older draft as a separate editing session.</p>
        <ul style={{listStyle:'none',padding:0}}>{legacy.map(item=><li key={item.key} style={{display:'flex',alignItems:'center',gap:12,padding:'8px 0'}}>
          <span style={{flex:1,minWidth:0,overflowWrap:'anywhere'}}>{item.name}</span><button type="button" onClick={()=>void restoreLegacy(item.key)}>Restore copy</button><button type="button" onClick={()=>void removeLegacy(item.key,false)}>Delete</button>
        </li>)}</ul></>}
      {legacyPdfs.length>0&&<><h3>Older PDF drafts</h3><ul style={{listStyle:'none',padding:0}}>{legacyPdfs.map(item=><li key={item.key} style={{display:'flex',alignItems:'center',gap:12,padding:'8px 0'}}>
        <span style={{flex:1,minWidth:0,overflowWrap:'anywhere'}}>{item.name}</span><button type="button" onClick={()=>void restorePdf(item.key)}>Restore copy</button><button type="button" onClick={()=>void removeLegacy(item.key,true)}>Delete</button>
      </li>)}</ul></>}
      <div style={{display:'flex',gap:12,justifyContent:'flex-end'}}><button type="button" disabled={!items.length&&!legacy.length&&!legacyPdfs.length} onClick={()=>void remove()}>Clear all drafts</button><button type="button" onClick={()=>dialog.current?.close()}>Close</button></div>
    </dialog></>;
}
