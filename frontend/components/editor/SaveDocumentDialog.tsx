"use client";
import {useEffect,useRef,useState} from "react";

export function validDocumentName(value:string) {
  const name=value.trim().replace(/\.docx$/i,"").trim();
  return !!name && name.length<=180 && !/[<>:"/\\|?*\x00-\x1f]/.test(name) &&
    !/[. ]$/.test(name) && !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name) &&
    !/^untitled(?: document)?$/i.test(name);
}
export default function SaveDocumentDialog({suggestion,onSave,onDismiss,busy,error}:{
  suggestion:string; onSave:(name:string)=>void; onDismiss:()=>void; busy:boolean; error:string;
}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const [name,setName]=useState(suggestion);
  const [touched,setTouched]=useState(false);
  useEffect(()=>{const el=dialog.current;el?.showModal();return()=>el?.close();},[]);
  const valid=validDocumentName(name);
  return <dialog ref={dialog} className="zd-save-document-dialog" aria-labelledby="save-document-title"
    onCancel={e=>{e.preventDefault();if(!busy)onDismiss();}}
    style={{position:"fixed",inset:0,margin:"auto",width:"min(420px, calc(100% - 32px))",boxSizing:"border-box",
      padding:24,border:"1px solid var(--border)",borderRadius:16,background:"var(--bg-card)",color:"var(--text-primary)",boxShadow:"0 16px 48px #102b3a24"}}>
    <form onSubmit={e=>{e.preventDefault();setTouched(true);if(valid&&!busy)onSave(name.trim().replace(/\.docx$/i,"").trim()+".docx");}}>
      <h2 id="save-document-title" style={{fontSize:20,margin:"0 0 8px"}}>Save your document</h2>
      <p style={{fontSize:14,color:"var(--text-secondary)",margin:"0 0 18px"}}>Name this document to enable local autosave.</p>
      <label htmlFor="save-document-name" style={{fontSize:14,fontWeight:600}}>Document name</label>
      <div style={{display:"flex",alignItems:"center",gap:8,marginTop:8}}>
        <input id="save-document-name" autoFocus value={name} maxLength={185} onChange={e=>{setName(e.target.value);setTouched(true);}}
          placeholder="Document name" style={{flex:1,minWidth:0,padding:"10px 12px",border:"1px solid var(--border)",borderRadius:8,font:"inherit",color:"inherit",background:"var(--bg-card)"}}/>
        <span>.docx</span>
      </div>
      {(touched&&!valid||error)&&<p role="alert" style={{fontSize:13,color:"var(--danger, #b42318)"}}>{error||"Enter a valid document name."}</p>}
      <div style={{display:"flex",justifyContent:"flex-end",gap:10,marginTop:20}}>
        <button type="button" onClick={onDismiss} disabled={busy} style={{padding:"10px 14px",border:"1px solid var(--border)",borderRadius:8,background:"var(--bg-card)",color:"inherit"}}>Not now</button>
        <button type="submit" disabled={busy||!valid} style={{padding:"10px 14px",border:0,borderRadius:8,background:"var(--primary-teal)",color:"white"}}>{busy?"Saving…":"Save & Continue"}</button>
      </div>
    </form>
  </dialog>;
}
