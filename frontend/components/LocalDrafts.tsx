"use client";
import {useEffect,useId,useRef,useState} from 'react';
import {FileImage,FileText,FolderOpen,Info,Trash2,X} from 'lucide-react';
import styles from './LocalDrafts.module.css';
import {cleanupSessions,deleteSession,listSessions,newSessionId,saveSession,sessionInput,sessionSourceSizes,type EditingSession} from '@/lib/editing-sessions';
import {deleteLegacyWordDrafts,listLegacyWordDrafts,readEditorRecoveryRecord} from '@/lib/editor/recovery';
import {clearLegacyPdfDrafts,deletePdfRecovery,listLegacyPdfDrafts,readPdfRecovery,restorePdfRecovery} from '@/lib/pdf-editor/recovery';

export default function LocalDrafts({currentId,compact=false}:{currentId?:string;compact?:boolean}){
  const dialog=useRef<HTMLDialogElement>(null);
  const headingId=useId();
  const [loading,setLoading]=useState(false);
  const [items,setItems]=useState<EditingSession[]>([]),[error,setError]=useState('');
  const [sizes,setSizes]=useState<Record<string,number>>({});
  const [legacy,setLegacy]=useState<Array<{key:string;name:string;timestamp:number}>>([]);
  const [legacyPdfs,setLegacyPdfs]=useState<Array<{key:string;name:string;savedAt:number}>>([]);
  const refresh=async()=>{setLoading(true);try{await cleanupSessions();const drafts=await listSessions();setItems(drafts);setSizes(await sessionSourceSizes(drafts.map(d=>d.id)).catch(()=>({} as Record<string,number>)));setLegacy(await listLegacyWordDrafts().catch(()=>[]));setLegacyPdfs(await listLegacyPdfDrafts().catch(()=>[]));setError('');}catch{setError('Local drafts are unavailable in this browser.');}finally{setLoading(false);}};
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
  return <><button type="button" className={styles.trigger} aria-label="Local drafts" title="Local drafts" onClick={()=>{dialog.current?.showModal();void refresh();}}><FolderOpen size={15}/>{!compact&&' Local drafts'}</button>
    <dialog ref={dialog} className={styles.dialog} aria-labelledby={headingId}>
      <header className={styles.header}>
        <span className={styles.icon}><FolderOpen size={22}/></span>
        <div><h2 id={headingId}>Local drafts</h2><p>Manage drafts saved in this browser.</p></div>
        <button type="button" className={styles.close} aria-label="Close local drafts" onClick={()=>dialog.current?.close()}><X size={20}/></button>
      </header>
      <div className={styles.body}>
        <div className={styles.notice}><Info size={18}/><p>Drafts stay in this browser and are eligible for removal seven days after the last save. On shared devices, delete drafts when finished.</p></div>
        {error&&<p role="alert" className={styles.error}>{error}</p>}
        {loading?<p role="status">Loading drafts…</p>:items.length===0&&legacy.length===0&&legacyPdfs.length===0&&!error&&<div className={styles.empty}><FolderOpen size={28}/><h3>No saved drafts</h3><p>Your locally saved editing sessions will appear here.</p></div>}
        {items.length>0&&<ul className={styles.list}>{items.map(item=>{
          const Icon=item.kind==='image'?FileImage:FileText;
          const href=item.kind==='image'?'/image-tools/editor?session='+item.id:'/editor?type='+item.kind+'&session='+item.id;
          return <li key={item.id} className={styles.item}>
            <span className={styles.fileIcon}><Icon size={19}/></span>
            <div className={styles.details}><strong>{item.filename}</strong><small>{item.kind.toUpperCase()} · {new Date(item.savedAt).toLocaleString()}{sizes[item.id]!==undefined?' · '+Math.ceil(sizes[item.id]/1024)+' KB':''}{item.id===currentId?' · Current':''}</small></div>
            <div className={styles.actions}><a href={href} target="_blank" rel="noopener noreferrer">Resume</a><button type="button" aria-label={'Delete '+item.filename} onClick={()=>void remove(item.id)}><Trash2 size={15}/> Delete</button></div>
          </li>;
        })}</ul>}
        {legacy.length>0&&<><h3>Older Word drafts</h3><p>Restore an older draft as a separate editing session.</p>
          <ul className={styles.list}>{legacy.map(item=><li key={item.key} className={styles.item}>
            <div className={styles.details}><strong>{item.name}</strong></div><div className={styles.actions}><button type="button" onClick={()=>void restoreLegacy(item.key)}>Restore copy</button><button type="button" onClick={()=>void removeLegacy(item.key,false)}>Delete</button></div>
          </li>)}</ul></>}
        {legacyPdfs.length>0&&<><h3>Older PDF drafts</h3><p>Restore an older draft as a separate editing session.</p>
          <ul className={styles.list}>{legacyPdfs.map(item=><li key={item.key} className={styles.item}>
            <div className={styles.details}><strong>{item.name}</strong></div><div className={styles.actions}><button type="button" onClick={()=>void restorePdf(item.key)}>Restore copy</button><button type="button" onClick={()=>void removeLegacy(item.key,true)}>Delete</button></div>
          </li>)}</ul></>}
      </div>
      <footer className={styles.footer}><button type="button" disabled={loading||!items.length&&!legacy.length&&!legacyPdfs.length} onClick={()=>void remove()}>Clear all drafts</button><button type="button" onClick={()=>dialog.current?.close()}>Close</button></footer>
    </dialog></>;
}
