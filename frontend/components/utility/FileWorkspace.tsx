"use client";

import {useState} from "react";
import {ArrowRight,FileCog,FileType,FileUp,Hash,LoaderCircle} from "lucide-react";
import ToolUploadArea from "@/components/tool/ToolUploadArea";
import { ToolWorkspaceAction } from "@/components/tool/ToolWorkspaceFrame";
import {HASH_LIMIT,hashAlgorithms,type HashAlgorithm} from "@/lib/utility/hashing";
import {METADATA_LIMIT} from "@/lib/utility/metadata";
import type {UtilityResult} from "@/lib/utility/jobs";
import {downloadBlob,formatBytes} from "./files";
import {styles,Toggle,UtilitySettingsHeading,UtilityWorkspace} from "./UtilityWorkspace";
import {useUtilityWorker} from "./useUtilityWorker";
import extra from "./utility.module.css";
import hashUi from "./hashWorkspace.module.css";
import ui from "./utilityStandard.module.css";

export type FileUtility = "file-hash"|"file-type"|"metadata";
const hashSizes: Record<number,HashAlgorithm> = {32:"MD5",40:"SHA-1",64:"SHA-256",96:"SHA-384",128:"SHA-512"};
const button="btn-ghost";

export default function FileWorkspace({id,tip}:{id:FileUtility;tip:string}){
  const hash=id==="file-hash", detector=id==="file-type";
  const limit=hash?HASH_LIMIT:detector?undefined:METADATA_LIMIT;
  const [file,setFile]=useState<File>();
  const [selection,setSelection]=useState(0);
  const [dragging,setDragging]=useState(false);
  const [notice,setNotice]=useState("");
  const [selectionError,setSelectionError]=useState("");
  const [algorithms,setAlgorithms]=useState<HashAlgorithm[]>(["SHA-256"]);
  const [uppercase,setUppercase]=useState(false);
  const [expected,setExpected]=useState("");
  const [compare,setCompare]=useState(true);
  const [header,setHeader]=useState(true);
  const [headerLength,setHeaderLength]=useState(16);
  const [raw,setRaw]=useState(false);
  const [highlight,setHighlight]=useState(true);
  const [gps,setGps]=useState(false);
  const [metadata,setMetadata]=useState<Extract<UtilityResult,{kind:"metadata"}>["value"]>();
  const job=useUtilityWorker();
  const action=hash?"Generate Hashes":detector?"Detect type":"Read metadata";
  const select=(candidate?:File)=>{
    job.reset();setMetadata(undefined);setGps(false);setNotice("");setSelectionError("");
    if(!candidate)setSelection(value=>value+1);
    if(candidate && limit && candidate.size>limit){
      setFile(undefined);setSelectionError(`Choose a file of ${formatBytes(limit)} or less.`);return;
    }
    setFile(candidate);
  };
  const process=()=>{
    if(!file)return;
    setNotice("");setMetadata(undefined);setGps(false);
    if(hash){job.start({kind:"hash",file,algorithms});return;}
    job.start({kind:detector?"file-type":"metadata",file},result=>{
      if(result.kind==="metadata")setMetadata(result.value);
    });
  };
  const copy=async(text:string)=>{
    try{await navigator.clipboard.writeText(text);setNotice("Copied.");}
    catch{setNotice("Clipboard access is unavailable. Select the result to copy it manually.");}
  };
  const hashes=job.result?.kind==="hash"?job.result.value:undefined;
  const digestRows=hashes?.map(([name,value])=>[name,uppercase?value.toUpperCase():value] as const);
  const expectedValue=expected.trim();
  const matchAlgorithm=/^[a-f\d]+$/i.test(expectedValue)?hashSizes[expectedValue.length]:undefined;
  const matching=hashes?.find(([algorithm])=>algorithm===matchAlgorithm);
  const type=job.result?.kind==="file-type"?job.result.value:undefined;
  const typeRows=type?[
    ["Detected format",type.format],["MIME type",type.mime??"Unknown"],["Detected extension",type.ext?`.${type.ext}`:"Unknown"],
    ["File size",`${type.size.toLocaleString()} bytes`],["Filename extension",type.nameExtension?`.${type.nameExtension}`:"None"],
    ...(compare?[["Extension check",type.comparison]]:[]),
    ...(header?[["Header bytes",type.header.slice(0,headerLength).join(" ")||"Empty file"]]:[]),
  ]:[];
  const fields=metadata?.fields.filter(field=>gps||!field.gps)??[];
  const hasGps=metadata?.fields.some(field=>field.gps);
  const fieldGroups=highlight && fields.some(field=>field.sensitive)
    ? [{title:"Properties",fields:fields.filter(field=>!field.sensitive)},
      {title:"Potentially sensitive fields",fields:fields.filter(field=>field.sensitive)}].filter(group=>group.fields.length)
    : [{title:"",fields}];
  const json=()=>JSON.stringify({format:metadata?.type,fields:Object.fromEntries(fields.map(field=>[field.key,field.value]))},null,2);
  const settings=<>
    <UtilitySettingsHeading>{hash?"Hash Options":detector?"Detection Options":"Metadata Options"}</UtilitySettingsHeading>
    {hash?<>
      <div className={hashUi.options} aria-label="Hash algorithms">
        {hashAlgorithms.map(algorithm=><label key={algorithm} className={hashUi.option}>
          <span><Hash size={17} aria-hidden="true"/><strong>{algorithm}</strong></span>
          <input type="checkbox" role="switch" checked={algorithms.includes(algorithm)} onChange={event=>{
            job.reset();
            setAlgorithms(current=>event.target.checked
              ? hashAlgorithms.filter(value=>value===algorithm||current.includes(value))
              : current.filter(value=>value!==algorithm));
          }}/>
        </label>)}
      </div>
      <label className={`${styles.field} ${hashUi.format}`}>Hexadecimal output<select aria-label="Hexadecimal output" value={uppercase?"upper":"lower"}
        onChange={event=>setUppercase(event.target.value==="upper")}>
        <option value="lower">Lowercase</option><option value="upper">Uppercase</option>
      </select></label>
      {!algorithms.length&&<p>Select at least one algorithm.</p>}
    </>:detector?<>
      <Toggle label="Compare with file extension" checked={compare} onChange={setCompare}/>
      <Toggle label="Show header bytes" checked={header} onChange={setHeader}/>
      {header&&<label className={styles.field}>Preview length<select aria-label="Preview length" value={headerLength}
        onChange={event=>setHeaderLength(Number(event.target.value))}>
        {[8,16,32,64].map(size=><option key={size} value={size}>First {size} bytes</option>)}
      </select></label>}
    </>:<>
      <Toggle label="Highlight potentially sensitive fields" checked={highlight} onChange={setHighlight}/>
      <Toggle label="Show raw field names" checked={raw} onChange={setRaw}/>
    </>}
    <ToolWorkspaceAction>    <div className={hash?hashUi.generate:ui.generate}><button type="button" className={`btn-cyan ${hash?"":styles.primary}`}
      disabled={!file||job.busy||(hash&&!algorithms.length)} onClick={process}>
      {!hash&&(job.busy?<LoaderCircle size={17} aria-hidden="true"/>:<ArrowRight size={17} aria-hidden="true"/>)}{action}</button>
      {job.busy&&<button type="button" className={button} onClick={()=>{job.reset();setNotice("Processing cancelled.");}}>Cancel</button>}
    </div></ToolWorkspaceAction>
    {job.busy&&hash&&file&&file.size>0&&<progress max={file.size} value={job.progress} aria-label="Hash progress"/>}
    <p role="status" className={styles.status}>{job.busy
      ? hash&&file?.size ? `Processing… ${Math.floor(job.progress/file.size*100)}%`:"Processing…"
      : notice}</p>
    {(job.error||selectionError)&&<p role="alert" className={styles.error}>{job.error||selectionError}</p>}
  </>;
  const hashText=digestRows?.map(([algorithm,value])=>`${algorithm}: ${value}`).join("\n")??"";
  const hashResult=hash&&digestRows ? <div className={hashUi.result}>
    <div className={hashUi.resultHeader}>
      <div><h2>Hashes generated</h2><p>{file?.name} · {file?formatBytes(file.size):""}</p></div>
      <span className={hashUi.resultCount}>{digestRows.length} {digestRows.length===1?"algorithm":"algorithms"}</span>
    </div>
    <div className={hashUi.results}>
      {digestRows.map(([name,value])=><div className={hashUi.resultCard} key={name}>
        <div className={hashUi.resultLabel}><Hash size={18} aria-hidden="true"/><strong>{name}</strong>
        <button className={hashUi.copy} type="button" onClick={()=>void copy(value)}>Copy</button></div>
        <code className={hashUi.digest}>{value}</code>
      </div>)}
    </div>
    <label className={`${styles.field} ${hashUi.compare}`}>Compare with expected hash
      <input type="text" maxLength={132} spellCheck={false} value={expected} onChange={event=>setExpected(event.target.value)}/>
    </label>
    {expectedValue&&<p role="status" className={hashUi.comparisonStatus} data-match={matching?matching[1]===expectedValue.toLowerCase():undefined}>{!matchAlgorithm?"Enter a valid hexadecimal hash with 32, 40, 64, 96, or 128 characters."
      : !matching?`Generate ${matchAlgorithm} to compare this hash.`
      : `${matchAlgorithm}: ${matching[1]===expectedValue.toLowerCase()?"Match":"Mismatch"}`}</p>}
    <div className={styles.toolbar}>
      <button type="button" className={button} onClick={()=>void copy(hashText)}>Copy all</button>
      <button type="button" className={button} onClick={()=>downloadBlob(new Blob([hashText],{type:"text/plain;charset=utf-8"}),"hashes.txt")}>Download .txt</button>
    </div>
  </div> : undefined;
  const fileResult=!hash && (type || metadata) ? <div className={ui.fileResult}>
    <div className={ui.resultHeader}>
      <div><h2>{detector ? "File type detected" : "Metadata"}</h2><p>{file?.name} · {file?formatBytes(file.size):""}</p></div>
    </div>
    {type&&<>
      <div><table className={ui.dataTable}><tbody>
        {typeRows.map(([name,value])=><tr key={name}><th scope="row">{name}</th><td className={name==="Header bytes"?ui.technical:undefined}>{value}</td></tr>)}
      </tbody></table></div>
      <div className={styles.toolbar}><button type="button" className={button}
        onClick={()=>void copy(typeRows.map(pair=>pair.join(": ")).join("\n"))}>Copy result</button></div>
    </>}
    {metadata&&<>
      <p>{metadata.type}</p>
      {fields.length?fieldGroups.map(group=><div className={ui.fieldGroup} key={group.title}>
        {group.title&&<h3>{group.title}</h3>}<table className={ui.dataTable}><tbody>
        {group.fields.map((field,index)=><tr key={`${field.key}-${index}`} data-sensitive={Boolean(highlight&&field.sensitive)}>
          <th scope="row">{raw?field.key:field.label}</th><td>{field.value}</td>
        </tr>)}
      </tbody></table></div>):<p>No visible metadata fields found.</p>}
      {hasGps&&<div className={styles.toolbar}><button type="button" className={button} aria-expanded={gps}
        onClick={()=>setGps(value=>!value)}>{gps?"Hide GPS":"Reveal GPS"}</button></div>}
      <p>{metadata.note}</p>
      <div className={styles.toolbar}>
        <button type="button" className={button} onClick={()=>void copy(json())}>Copy as JSON</button>
        <button type="button" className={button} onClick={()=>downloadBlob(new Blob([json()],{type:"application/json"}),"metadata.json")}>Download JSON</button>
        <button type="button" className={button} disabled={!metadata.canClean||job.busy} onClick={()=>{
          if(file)job.start({kind:"clean",file},result=>{if(result.kind==="clean")downloadBlob(result.value,result.value.name);});
        }}>Download cleaned copy</button>
      </div>
    </>}
  </div> : undefined;
  return <UtilityWorkspace tip={tip} importSources={!hash} settings={<div className={hash?hashUi.settings:ui.settings}>{settings}</div>} result={hashResult ?? fileResult} className={hash?hashUi.workspace:ui.workspace}>
    <div className={hash?hashUi.upload:ui.upload}>
      <ToolUploadArea key={selection} label="Drag and drop a file" subLabel={detector?"Only bounded file ranges are read.":"Select a file from your device."}
        browseLabel="Choose File"
        dropContent={hash?<><span className={hashUi.dropIcon}><FileUp size={20} aria-hidden="true"/><ArrowRight size={15} aria-hidden="true"/><Hash size={20} aria-hidden="true"/></span>
          <strong>Drag and drop a file</strong><small>Maximum file size: 500 MB</small><span className={`btn-cyan ${hashUi.browse}`}>Choose File</span></>:
          <><span className={ui.dropIcon}>{detector?<FileType size={24} aria-hidden="true"/>:<FileCog size={24} aria-hidden="true"/>}</span>
            <strong>Drag and drop a file</strong><small>{detector?"Only bounded file ranges are read.":"Maximum file size: 50 MB"}</small>
            <span className={`btn-cyan ${ui.browse}`}>Choose File</span></>}
        icon={hash?<span className={extra.hashDropIcon}><FileUp size={20} aria-hidden="true"/><ArrowRight size={15} aria-hidden="true"/><Hash size={20} aria-hidden="true"/></span>:detector?<FileType size={24} aria-hidden="true"/>:<FileCog size={24} aria-hidden="true"/>} onFileSelect={files=>{if(files?.[0])select(files[0]);}} dragActive={dragging}
        setDragActive={setDragging} maxFileSize={limit} formatBytes={formatBytes}>
      </ToolUploadArea>
    </div>
    {file&&<div className={`${extra.fileRow} ${hash?"":ui.fileRow}`}><span><strong>{file.name}</strong> · {formatBytes(file.size)}
      {job.busy?" · Processing…":job.result||metadata?" · Ready":" · Selected"}</span>
      <button type="button" className={button} onClick={()=>select()}>Clear</button>
    </div>}
  </UtilityWorkspace>;
}
