"use client";

import { useEffect, useRef, useState } from "react";
import { Eye, EyeOff, FileText, Lock, UploadCloud } from "lucide-react";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import UnifiedToolPage from "./UnifiedToolPage";
import UnifiedToolHeader from "./UnifiedToolHeader";
import ToolInfoBlock from "./ToolInfoBlock";
import ToolActionButton from "./ToolActionButton";
import { downloadBlob } from "../utility/files";
import { Modes } from "../utility/UtilityWorkspace";
import css from "./pdfSecurity.module.css";

const API = process.env.NEXT_PUBLIC_API_URL || "https://api.getzipdrop.com";
const limit = 50 * 1024 * 1024;
const restrictions = ["printing", "copying", "editing"];
const unlockModes = [
  ["unlock", "Unlock with password", "Open a locked PDF with its current password."],
  ["restrictions", "Remove restrictions", "Use the owner password to remove permission limits."],
] as const;
const protectModes = [
  ["open", "Password to open", "Require a password to view the PDF."],
  ["restrict", "Restrict actions only", "Open without a password and restrict selected actions."],
] as const;

function PasswordField({label,value,onChange}:{label:string;value:string;onChange:(value:string)=>void}){
  const [visible,setVisible]=useState(false);
  return <div className={css.password}>
    <label>{label}<input value={value} type={visible?"text":"password"} autoComplete="off" maxLength={1024}
      onChange={event=>onChange(event.target.value)}/></label>
    <button type="button" className="btn-ghost" aria-label={(visible?"Hide ":"Show ")+label.toLowerCase()} onClick={()=>setVisible(!visible)}>
      {visible?<EyeOff size={16}/>:<Eye size={16}/>}
    </button>
  </div>;
}

export default function PdfSecurityTool({action}:{action:"protect"|"unlock"}){
  const protect=action==="protect";
  const title=protect?"Protect PDF":"Unlock PDF";
  const [mode,setMode]=useState<string>(protect?"open":"unlock");
  const [file,setFile]=useState<File|null>(null);
  const [password,setPassword]=useState("");
  const [confirmation,setConfirmation]=useState("");
  const [revision,setRevision]=useState(6);
  const [blocks,setBlocks]=useState(restrictions);
  const [suffix,setSuffix]=useState(false);
  const [dragging,setDragging]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [needsUnlock,setNeedsUnlock]=useState(false);
  const [result,setResult]=useState<{blob:Blob;name:string}>();
  const input=useRef<HTMLInputElement>(null);
  const job=useRef<AbortController|null>(null);
  const strength=password.length>=12 && /[^\p{L}\d]/u.test(password) && /\d/.test(password) ? 3 : password.length>=8 ? 2 : password?1:0;
  const incompatible=protect && (password.includes("\0") || (revision===4 ? !/^[\x20-\x7e]{0,32}$/.test(password) : new TextEncoder().encode(password).length>127));

  useEffect(()=>()=>job.current?.abort(),[]);
  function clearResult(){setError("");setNeedsUnlock(false);setResult(undefined);}
  function select(next:File|undefined){
    clearResult();
    setFile(null);
    if(!next)return;
    if(!/\.pdf$/i.test(next.name)||!next.size||next.size>limit){setError("Choose a non-empty PDF up to 50 MB.");return;}
    setFile(next);
  }
  async function submit(){
    if(!file||job.current)return;
    clearResult();
    if(protect&&(!password||password!==confirmation)){setError("Enter matching passwords.");return;}
    if(incompatible){setError("Use up to 127 UTF-8 bytes for AES-256 or 32 printable ASCII characters for AES-128.");return;}
    if(mode==="restrict"&&!blocks.length){setError("Select at least one action to block.");return;}
    const controller=new AbortController();
    job.current=controller;
    setBusy(true);
    try {
      const body=new FormData();
      body.append("file",file);
      body.append("options",JSON.stringify({mode,password,confirmation,revision,blocks}));
      const response=await fetch(API+"/api/pdf/"+action,{method:"POST",body,signal:controller.signal});
      if(!response.ok){
        const failure=await response.json().catch(()=>null);
        setNeedsUnlock(failure?.code==="ALREADY_ENCRYPTED");
        throw new Error(failure?.error || "The PDF could not be processed.");
      }
      if(!response.headers.get("content-type")?.startsWith("application/pdf"))throw new Error("The server did not return a PDF.");
      const blob=await response.blob();
      if(controller.signal.aborted)return;
      const name=file.name.replace(/\.pdf$/i,"")+(protect?"-protected":suffix?"-unlocked":"")+".pdf";
      setResult({blob,name});
      setPassword("");setConfirmation("");
    } catch(reason) {
      if(!controller.signal.aborted)setError(reason instanceof Error?reason.message:"The PDF could not be processed.");
    } finally {
      job.current=null;
      setBusy(false);
    }
  }

  return <><Navbar/><UnifiedToolPage
    toolId={action+"-pdf"} showFooterMessage={false}
    header={<UnifiedToolHeader title={title} backHref="/conversion/pdf-tools" backLabel="PDF Tools" icon={<Lock size={22}/>}
      description={protect?"Add a password or control who can print, copy or edit your PDF.":"Remove PDF password protection or restrictions you are authorized to change."}
      relatedLinks={[{href:protect?"/pdf/unlock":"/pdf/protect",label:protect?"Unlock PDF":"Protect PDF"},{href:"/compression/pdf",label:"Compress PDF"},{href:"/conversion/pdf-tools",label:"All PDF tools"}]}/>}
    upload={<fieldset className={css.group} disabled={busy}>
      <legend>PDF file</legend>
      <input ref={input} className={css.hidden} type="file" aria-label="PDF file" accept="application/pdf,.pdf" onChange={e=>{select(e.target.files?.[0]);e.target.value="";}}/>
      <button type="button" className={`drag-zone ${css.drop} ${dragging?"dragging":""}`} onClick={()=>input.current?.click()}
        onDragOver={e=>{e.preventDefault();setDragging(true);}} onDragLeave={()=>setDragging(false)}
        onDrop={e=>{e.preventDefault();setDragging(false);select(e.dataTransfer.files[0]);}}>
        <UploadCloud size={25}/><strong>Drag and drop a PDF here</strong><span>Choose file · max 50 MB</span>
      </button>
      {file&&<div className={css.file}><FileText size={18}/><strong>{file.name}</strong><span>{(file.size/1024).toFixed(1)} KB</span>
        <button type="button" className="btn-ghost" onClick={()=>select(undefined)}>Remove</button></div>}
      <PasswordField label={protect?(mode==="restrict"?"Owner password":"Password"):(mode==="restrictions"?"Owner password":"Current password")} value={password} onChange={value=>{setPassword(value);clearResult();}}/>
      {protect&&<>
        <PasswordField label="Confirm password" value={confirmation} onChange={value=>{setConfirmation(value);clearResult();}}/>
        <div className={css.strength}><span>Password strength</span><meter aria-label="Password strength" min={0} max={3} value={strength}/><strong>{["","Weak","Fair","Strong"][strength]}</strong></div>
        <small>{revision===6?"AES-256 accepts up to 127 UTF-8 bytes.":"AES-128 accepts up to 32 printable ASCII characters."}</small>
      </>}
      {error&&<p role="alert" className={css.error}>{error} {needsUnlock&&<Link href="/pdf/unlock">Unlock PDF</Link>}</p>}
      <ToolInfoBlock title={protect?"Keep your password safe":"Only unlock PDFs you have permission to modify"} items={protect?["Use a strong, unique password."]:[]} variant="notes"/>
    </fieldset>}
    controls={<fieldset className={css.group} disabled={busy}>
      <Modes choices={protect?protectModes:unlockModes} value={mode} onChange={value=>{setMode(value);clearResult();setPassword("");setConfirmation("");}}/>
      {!protect&&<label><input type="checkbox" checked={suffix} onChange={e=>{setSuffix(e.target.checked);clearResult();}}/> Add -unlocked to the file name</label>}
      {mode==="restrict"&&<fieldset className={css.group}><legend>Permissions</legend>
        <div className={css.permissions}>{restrictions.map(flag=><label key={flag}><input type="checkbox" checked={blocks.includes(flag)} onChange={e=>{setBlocks(current=>e.target.checked?[...current,flag]:current.filter(value=>value!==flag));clearResult();}}/> Block {flag}</label>)}</div>
        <small>PDF viewers enforce these permissions. Some viewers may ignore them.</small>
      </fieldset>}
      {protect&&<label className={css.encryption}>Encryption<select value={revision} onChange={e=>{setRevision(Number(e.target.value));clearResult();}}>
        <option value={6}>AES-256 (recommended)</option><option value={4}>AES-128 (compatibility)</option>
      </select></label>}
    </fieldset>}
    action={<><ToolActionButton onClick={()=>void submit()} disabled={!file} loading={busy} icon={<Lock size={16}/>}>{title}</ToolActionButton>
      {protect&&!busy&&<button type="button" className={`btn-ghost ${css.download}`} onClick={()=>{select(undefined);setPassword("");setConfirmation("");setBlocks(restrictions);setRevision(6);setMode("open");}}>Reset</button>}
      {busy&&<button type="button" className="btn-ghost" onClick={()=>job.current?.abort()}>Cancel</button>}
      {result&&<button type="button" className={`btn-ghost ${css.download}`} onClick={()=>downloadBlob(result.blob,result.name)}>Download {protect?"protected":"unlocked"} PDF</button>}
    </>}
    instructions={<ToolInfoBlock title="Tips for best results" items={protect?["Use AES-256 unless an older viewer requires AES-128.","Use an owner password for permissions-only protection."]:["Enter the current password for a locked PDF.","Removing owner restrictions requires the owner password when one is set."]} variant="notes"/>}
    privacy={<ToolInfoBlock title="Privacy & Security" items={["ZipDrop sends the file and password to its server for processing.","Passwords are passed directly to the worker. Temporary PDF files are cleaned up after the request."]} variant="privacy"/>}
  /></>;
}
