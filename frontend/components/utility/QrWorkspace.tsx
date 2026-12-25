"use client";

import Image from "next/image";
import {useEffect,useRef,useState} from "react";
import {AppWindow, AudioLines, CalendarDays, Check, Contact, Copy, Download, Eye, Facebook, File as FileIcon, FileText, Globe, ImageIcon, Instagram, Link2, Mail, MessageCircle, QrCode, RotateCcw, Search, SlidersHorizontal, Smartphone, Star, Type, Upload, Video, Wifi} from "lucide-react";
import {defaultQrSettings,generateQr,QR_LIMIT,type QrInput,type QrSettings,type UrlMode} from "@/lib/utility/qr";
import {MAX_SHARE_BYTES} from "@/lib/sharePolicy";
import ToolInfoBlock from "@/components/tool/ToolInfoBlock";
import { ToolSettingsSidebar, ToolWorkspaceAction, ToolWorkspaceTarget, ToolWorkspaceInformation } from "@/components/tool/ToolWorkspaceFrame";
import {downloadBlob} from "./files";
import {styles,Toggle} from "./UtilityWorkspace";
import ui from "./qrWorkspace.module.css";

const types = [
  ["website","Website",Globe,"Open a website URL","teal"],
  ["wifi","Wi-Fi",Wifi,"Connect to a Wi-Fi network","blue"],
  ["text","Text",Type,"Display plain text","orange"],
  ["email","Email",Mail,"Open a prefilled email","blue"],
  ["sms","SMS",Smartphone,"Open a text message","purple"],
  ["whatsapp","WhatsApp",MessageCircle,"Start a WhatsApp chat","green"],
  ["vcard","vCard",Contact,"Save contact details","blue"],
  ["facebook","Facebook",Facebook,"Open a Facebook page","blue"],
  ["instagram","Instagram",Instagram,"Open an Instagram profile","purple"],
  ["review","Review",Star,"Open a customer review page","orange"],
  ["apps","Apps",AppWindow,"Open an app store listing","blue"],
  ["video","Video",Video,"Open a video link","blue"],
  ["pdf","PDF",FileText,"View or download a PDF","red"],
  ["images","Images",ImageIcon,"Open an image or gallery","purple"],
  ["mp3","MP3",AudioLines,"Play an audio file","purple"],
  ["event","Event",CalendarDays,"Add a calendar event","red"],
  ["file","File",FileIcon,"Open a file or create a share","teal"],
] as const;

const uploadTypes: Partial<Record<UrlMode,string>> = {
  pdf: ".pdf,application/pdf",
  images: "image/*",
  video: "video/*",
  mp3: ".mp3,audio/mpeg",
  file: "",
};
const apiOrigin = process.env.NEXT_PUBLIC_API_URL || "https://api.getzipdrop.com";
const formatFileSize = (size:number) => new Intl.NumberFormat(undefined,{maximumFractionDigits:1}).format(
  size>=1_000_000 ? size/1_000_000 : size>=1000 ? size/1000 : size
) + (size>=1_000_000 ? " MB" : size>=1000 ? " KB" : " B");

type Mode = QrInput["mode"];
type Field = [key: string, label: string, kind?: string];
const fields: Partial<Record<Mode, Field[]>> = {
  text:[["text","Plain text","textarea"]],
  email:[["recipient","Recipient","email"],["subject","Subject"],["message","Message","textarea"]],
  sms:[["phone","International phone number","tel"],["message","Message","textarea"]],
  whatsapp:[["phone","International phone number","tel"],["message","Message","textarea"]],
  vcard:[["name","Full name"],["phone","International phone number","tel"],["email","Email","email"],["company","Company"],["title","Designation"],["website","Website"]],
  event:[["title","Event title"],["start","Start (local time)","datetime-local"],["end","End (local time)","datetime-local"],["location","Location"],["description","Description","textarea"]],
  wifi:[["network","Network name"],["password","Wi-Fi password","password"]],
};
const patterns = ["square","rounded","dots","classy","classy-rounded","extra-rounded"] as const;
const corners = ["square","dot","extra-rounded"] as const;
const defaults = {...defaultQrSettings,margin:4,pattern:patterns[0] as typeof patterns[number],corner:corners[0] as typeof corners[number],logoSize:16};
type Design = typeof defaults;
type Renderer = InstanceType<typeof import("qr-code-styling").default>;

function toInput(mode:Mode, values:Record<string,string>, encryption:"WPA"|"WEP"|"nopass", hidden:boolean):QrInput {
  if (!fields[mode]) return {mode:mode as UrlMode,url:values.url ?? ""};
  const get=(key:string)=>values[key] ?? "";
  switch(mode){
    case "wifi":return {mode,network:get("network"),password:get("password"),encryption,hidden};
    case "text":return {mode,text:get("text")};
    case "email":return {mode,recipient:get("recipient"),subject:get("subject"),message:get("message")};
    case "sms":case "whatsapp":return {mode,phone:get("phone"),message:get("message")};
    case "vcard":return {mode,name:get("name"),phone:get("phone"),email:get("email"),company:get("company"),title:get("title"),website:get("website")};
    case "event":return {mode,title:get("title"),start:get("start"),end:get("end"),location:get("location"),description:get("description")};
    default: throw new Error("Choose a QR type.");
  }
}

async function logoData(file:File){
  if(!["image/png","image/jpeg","image/webp"].includes(file.type)||file.size>2_000_000){
    throw new Error("Choose a PNG, JPEG or WebP logo under 2 MB.");
  }
  const image=await createImageBitmap(file);
  try {
    const scale=Math.min(1,256/Math.max(image.width,image.height));
    const canvas=document.createElement("canvas");
    const width=Math.max(1,Math.round(image.width*scale));
    const height=Math.max(1,Math.round(image.height*scale));
    canvas.width=canvas.height=Math.max(width,height);
    canvas.getContext("2d")!.drawImage(image,(canvas.width-width)/2,(canvas.height-height)/2,width,height);
    return canvas.toDataURL("image/png");
  } finally {image.close();}
}

const patternLabels: Record<Design["pattern"],string> = {
  square:"Square",rounded:"Rounded",dots:"Dots","extra-rounded":"Extra rounded",classy:"Classy","classy-rounded":"Classy rounded",
};
const cornerLabels: Record<Design["corner"],string> = {square:"Square",dot:"Circle","extra-rounded":"Rounded"};

function StyleSample({shape,corner=false}:{shape:Design["pattern"]|"dot";corner?:boolean}){
  const radius=shape==="square"?1:shape==="classy"?2:shape==="rounded"?3:5;
  return <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none">
    {corner
      ? <rect x="4" y="4" width="16" height="16" rx={shape==="dot"?8:radius} stroke="currentColor" strokeWidth="1.7"/>
      : shape==="dots"
        ? [4,12,20].flatMap(x=>[4,12,20].map(y=><circle key={x*24+y} cx={x} cy={y} r="1.7" fill="currentColor"/>))
        : [2,13].flatMap(x=>[2,13].map(y=><rect key={x*24+y} x={x} y={y} width="9" height="9" rx={radius} stroke="currentColor" strokeWidth="1.5"/>))}
  </svg>;
}

export default function QrWorkspace({title,description}:{title:string;description:string}){

  const [mode,setMode]=useState<Mode>("website");
  const [query,setQuery]=useState("");
  const [view,setView]=useState<"customize"|"preview">("customize");
  const controlsRef=useRef<HTMLElement>(null);
  const outputRef=useRef<HTMLElement>(null);
  const [format,setFormat]=useState<"png"|"svg">("png");
  const [logoDragging,setLogoDragging]=useState(false);
  const [values,setValues]=useState<Record<string,string>>({});
  const [encryption,setEncryption]=useState<"WPA"|"WEP"|"nopass">("WPA");
  const [hidden,setHidden]=useState(false);
  const [design,setDesign]=useState(defaults);
  const [logo,setLogo]=useState("");
  const [source,setSource]=useState<"url"|"upload">("url");
  const [file,setFile]=useState<File|null>(null);
  const [share,setShare]=useState<{url:string;expiresAt:string|null}>();
  const [dragging,setDragging]=useState(false);
  const [progress,setProgress]=useState<number|null>(null);
  const uploadJob=useRef<AbortController|null>(null);
  const uploadInput=useRef<HTMLInputElement>(null);
  const accept=uploadTypes[mode as UrlMode];
  const uploadMode=accept!==undefined&&source==="upload";
  const [revision,setRevision]=useState(0);
  const [preview,setPreview]=useState("");
  const [warnings,setWarnings]=useState<string[]>([]);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [logoError,setLogoError]=useState("");
  const renderer=useRef<Renderer|null>(null);
  const logoRevision=useRef(0);
  const logoField=useRef<HTMLInputElement>(null);
  const populated=uploadMode?Boolean(share):Object.values(values).some(value=>value.trim());

  function invalidate(){
    renderer.current=null;
    setPreview("");
    setWarnings([]);
    setError("");
    setNotice("");
  }
  function customize<K extends keyof Design>(key:K,value:Design[K]){
    invalidate();
    setDesign(previous=>({...previous,[key]:value}));
  }
  function resetDesign(){
    invalidate();
    logoRevision.current++;
    if(logoField.current)logoField.current.value="";
    setLogo("");
    setLogoError("");
    setDesign(defaults);
    setRevision(previous=>previous+1);
  }
  function clearUpload(){
    uploadJob.current?.abort();
    uploadJob.current=null;
    if(uploadInput.current)uploadInput.current.value="";
    setProgress(null);
    setFile(null);
    setShare(undefined);
    setDragging(false);
  }
  useEffect(()=>()=>uploadJob.current?.abort(),[]);

  function selectFile(files:FileList|null){
    if(!files?.length)return;
    const next=files[0];
    const count=files.length;
    invalidate();
    clearUpload();
    if(count!==1||!next.size||next.size>MAX_SHARE_BYTES){
      setError("Choose one non-empty file up to 1 GB.");
      return;
    }
    if(accept && !accept.split(",").some(type=>
      type.startsWith(".")?next.name.toLowerCase().endsWith(type):type.endsWith("/*")?next.type.startsWith(type.slice(0,-1)):next.type===type
    )){
      setError("Choose a file that matches the selected QR type.");
      return;
    }
    setFile(next);
  }

  async function generate(){
    if(!uploadMode||share){
      invalidate();
      setRevision(value=>value+1);
      return;
    }
    if(!file||uploadJob.current)return;
    const controller=new AbortController();
    uploadJob.current=controller;
    invalidate();
    setProgress(0);
    try{
      const {uploadFile}=await import("@/utils/api");
      const form=new FormData();
      form.append("files",file);
      const result=await uploadFile(form,setProgress,controller.signal);
      if(controller.signal.aborted)return;
      const expiresAt=typeof result.expiresAt==="string"&&Number.isFinite(Date.parse(result.expiresAt))?result.expiresAt:null;
      setView("preview");
      setShare({url:apiOrigin.replace(/\/$/,"")+"/api/download/"+result.code+"/0",expiresAt});
    }catch(reason){
      if(!controller.signal.aborted)setError(reason instanceof Error?reason.message:"Could not share the file.");
    }finally{
      if(uploadJob.current===controller){
        uploadJob.current=null;
        setProgress(null);
      }
    }
  }

  useEffect(()=>{
    if(!populated)return;
    let active=true;
    let url="";
    const timer=window.setTimeout(async()=>{
      try {
        const input=share&&uploadMode ? {mode:"file" as const,url:share.url} : toInput(mode,values,encryption,hidden);
        const correction=logo?"H":design.correction;
        const qr=await generateQr(input,{...design,correction},true);
        const {default:QRCodeStyling}=await import("qr-code-styling");
        if(!active)return;
        // The bundled byte encoder stores each character as one byte.
        const bytes=String.fromCharCode(...new TextEncoder().encode(qr.payload));
        const qrRenderer=new QRCodeStyling({
          width:design.size,height:design.size,type:"svg",data:bytes,
          margin: Math.ceil(design.margin * design.size / (qr.count + 2 * design.margin)),
          qrOptions:{errorCorrectionLevel:correction,mode:"Byte"},
          dotsOptions:{type:design.pattern,color:design.dark},
          cornersSquareOptions:{type:design.corner,color:design.dark},
          cornersDotOptions:{type:design.corner==="square"?"square":"dot",color:design.dark},
          backgroundOptions:{color:design.transparent?"transparent":design.light},
          image:logo||undefined,
          imageOptions:{hideBackgroundDots:true,imageSize:(design.logoSize/100)**2/0.30,margin:0,saveAsBlob:true},
        });
        const blob=await qrRenderer.getRawData("svg");
        if(!active)return;
        if(!(blob instanceof Blob))throw new Error("Could not generate the preview.");
        url=URL.createObjectURL(blob);
        renderer.current=qrRenderer;
        setPreview(url);
        setWarnings(design.pattern==="dots"||design.pattern.startsWith("classy")
          ? [...qr.warnings,"Decorative modules may scan less reliably. Try square or rounded modules if scanning fails."]
          : qr.warnings);
      } catch(reason) {
        if(active)setError(reason instanceof Error?reason.message:"Could not generate a QR code.");
      }
    },180);
    return ()=>{active=false;window.clearTimeout(timer);if(url)URL.revokeObjectURL(url);};
  },[mode,values,encryption,hidden,design,logo,revision,populated,share,uploadMode]);

  async function exportImage(format:"png"|"svg",copy=false){
    const current=renderer.current;
    if(!current)return;
    try{
      const data=async()=>{
        const blob=await current.getRawData(format);
        if(!(blob instanceof Blob)||renderer.current!==current)throw new Error();
        return blob;
      };
      if(copy){
        await navigator.clipboard.write([new ClipboardItem({"image/png":data()})]);
        setNotice("Copied QR image.");
      }else downloadBlob(await data(),`qr-code.${format}`);
    }catch{setNotice(copy?"Image copy is unavailable. Download PNG instead.":"Could not download the current QR code.");}
  }

  function selectView(next:"customize"|"preview"){
    setView(next);
    (next==="preview"?outputRef:controlsRef).current?.focus();
  }

  async function selectLogo(file:File|undefined){
    if(!file)return;
    const version=++logoRevision.current;
    setLogoError("");
    try{
      const data=await logoData(file);
      if(version===logoRevision.current){invalidate();setLogo(data);}
    }catch(reason){
      if(version===logoRevision.current){
        if(logoField.current)logoField.current.value="";
        setLogoError(reason instanceof Error?reason.message:"Could not open the logo.");
      }
    }
  }

  const filtered=types.filter(([,name, ,detail])=>`${name} ${detail}`.toLowerCase().includes(query.trim().toLowerCase()));
  const contentFields=fields[mode] ?? [["url","URL","url"]];
  const primaryPatterns=["square","rounded","dots","extra-rounded"] as const;
  return <>
    <div className={`${ui.workspace} zw-flow`}>
      <section className={`zd-tool-card ${ui.panel} zw-primary`} aria-labelledby="qr-workspace">
        <header className={`${ui.identity} zw-qr-identity`}>
          <span className={ui.brandIcon}><QrCode size={24} aria-hidden="true"/></span>
          <div><h2 style={{fontSize:"1.25rem",fontWeight:750,lineHeight:1.2}}>{title}</h2><p>{description}</p></div>
        </header>
        <div className={ui.heading}>
          <h2 id="qr-workspace">Choose QR Code Type</h2>
          <label className={ui.search}><Search size={15} aria-hidden="true"/><input aria-label="Search QR types" placeholder="Search QR types…" value={query} onChange={event=>setQuery(event.target.value)}/></label>
        </div>
        <div className={ui.types} role="group" aria-labelledby="qr-workspace">
          {filtered.map(([id,name,Icon,detail,tone])=><button key={id} type="button" aria-label={name} aria-pressed={mode===id} className={ui.type}
            onClick={()=>{if(mode!==id){invalidate();clearUpload();setSource("url");setMode(id);setValues({});setEncryption("WPA");setHidden(false);}}}>
            <span className={ui.typeIcon} data-tone={tone}><Icon size={18} aria-hidden="true"/></span>
            <span className={ui.typeLabel}><strong>{name}</strong><small>{detail}</small></span>
            {mode===id&&<span className={ui.checkmark}><Check size={11} aria-hidden="true"/></span>}
          </button>)}
        </div>
        {!filtered.length&&<p role="status">No QR types match your search.</p>}
      <section className={ui.section} aria-labelledby="qr-content">
      <h2 id="qr-content">Content</h2>
      {accept!==undefined&&<div className={ui.sources} role="group" aria-label="File source">
        {([["url","Enter URL",Link2],["upload","Choose File",Upload]] as const).map(([id,label,Icon])=><button key={id} type="button" className="btn-ghost" aria-pressed={source===id}
          onClick={()=>{if(source!==id){invalidate();clearUpload();setSource(id);}}}><Icon size={15} aria-hidden="true"/>{label}</button>)}
      </div>}
      {uploadMode?<div className={ui.fileArea}>
        <input className={ui.visuallyHidden} ref={uploadInput} type="file" aria-label="Select a file" accept={accept} onChange={event=>selectFile(event.currentTarget.files)}/>
        <button type="button" className={`drag-zone ${ui.drop} ${dragging?"dragging":""}`} onClick={()=>uploadInput.current?.click()}
          onDragOver={event=>{event.preventDefault();setDragging(true);}} onDragLeave={()=>setDragging(false)}
          onDrop={event=>{event.preventDefault();setDragging(false);selectFile(event.dataTransfer.files);}}>
          <Upload size={20} aria-hidden="true"/><strong>Choose a file or drop it here</strong><small>Up to 1 GB</small>
        </button>
        {file&&<div className={ui.file}><span><strong>{file.name}</strong> · {formatFileSize(file.size)}</span>
          <button type="button" className="btn-ghost" onClick={()=>{invalidate();clearUpload();}}>Remove file</button>
        </div>}
        <p>Generating a file QR uploads it to ZipDrop. Anyone with the QR can download it until the share expires.</p>
        {share&&<p role="status">{share.expiresAt?<><strong>Access expires </strong><time dateTime={share.expiresAt}>{new Date(share.expiresAt).toLocaleString(undefined,{dateStyle:"medium",timeStyle:"long"})}</time>.</>:"ZipDrop did not report the exact expiry time for this share."} The QR stops providing file access after expiry.</p>}
      </div>:<div className={ui.fields}>
        {contentFields.filter(([key])=>key!=="password"||encryption!=="nopass").map(([key,label,kind])=>{
          const props={value:values[key]??"",maxLength:QR_LIMIT,autoComplete:"off",onChange:(event:React.ChangeEvent<HTMLInputElement|HTMLTextAreaElement>)=>{
            const value=event.target.value;invalidate();setValues(previous=>({...previous,[key]:value}));
          }};
          return <label className={styles.field} key={key}><span>{kind==="url"&&key==="url"?types.find(([id])=>id===mode)?.[1]+" URL":label}</span>{kind==="textarea"?<textarea rows={3} {...props}/>:<input aria-label={key==="url"?"URL":undefined} type={kind==="url"?"text":kind??"text"} inputMode={kind==="url"?"url":undefined} placeholder={kind==="url"?"https://example.com":undefined} {...props}/>}</label>;
        })}
        {mode==="wifi"&&<>
          <label className={styles.field}>Security<select aria-label="Security" value={encryption} onChange={event=>{invalidate();setEncryption(event.target.value as typeof encryption);}}>
            <option value="WPA">WPA / WPA2</option><option value="WEP">WEP</option><option value="nopass">Open network</option>
          </select></label>
          <Toggle label="Hidden network" checked={hidden} onChange={value=>{invalidate();setHidden(value);}}/>
        </>}
        {mode==="event"&&<p>Calendar QR support varies by scanner. Check the dates and time zone when importing.</p>}
      </div>}
      {error&&<p role="alert" className={styles.error}>{error}</p>}
      </section>

      <ToolWorkspaceTarget/></section>
      <ToolSettingsSidebar className={`zd-tool-card ${ui.panel} ${ui.settingsPanel}`} title="QR Settings">
        <h2 id="qr-design" className={ui.panelTitle}><SlidersHorizontal size={18} aria-hidden="true" />Customize &amp; Generate</h2>
        <div className={ui.switcher} role="group" aria-label="QR workspace view">
          <button type="button" aria-pressed={view==="customize"} onClick={()=>selectView("customize")}><SlidersHorizontal size={15} aria-hidden="true"/> Customize</button>
          <button type="button" aria-pressed={view==="preview"} onClick={()=>selectView("preview")}><Eye size={15} aria-hidden="true"/> Preview</button>
        </div>
        <div className={`${ui.designGrid} zw-qr-design`} data-view={view}>
          <section className={ui.controls} ref={controlsRef} tabIndex={-1} aria-label="Design controls">
            <fieldset className={ui.control}><legend>QR Color</legend>
              <div className={ui.swatches}>
                <label><input aria-label="Foreground" type="color" value={design.dark} onChange={event=>customize("dark",event.target.value)}/>Foreground</label>
                <label><input aria-label="Background" type="color" disabled={design.transparent} value={design.light} onChange={event=>customize("light",event.target.value)}/>Background</label>
              </div>
            </fieldset>
            <fieldset className={ui.control}><legend>Style (Pattern)</legend>
              <div className={`${ui.choices} ${ui.patternChoices}`}>
                {primaryPatterns.map(shape=><button type="button" key={shape} title={patternLabels[shape]} aria-label={patternLabels[shape]+" pattern"} aria-pressed={design.pattern===shape} onClick={()=>customize("pattern",shape)}><StyleSample shape={shape}/></button>)}
              </div>
            </fieldset>
            <fieldset className={ui.control}><legend>Corner Style</legend>
              <div className={`${ui.choices} ${ui.cornerChoices}`}>
                {corners.map(shape=><button type="button" key={shape} title={cornerLabels[shape]} aria-label={cornerLabels[shape]+" corner"} aria-pressed={design.corner===shape} onClick={()=>customize("corner",shape)}><StyleSample shape={shape} corner/></button>)}
              </div>
            </fieldset>
            <div className={ui.control}>
              <strong>Add Logo <span>(Optional)</span></strong>
              <input className={ui.visuallyHidden} ref={logoField} type="file" aria-label="Logo (optional, up to 2 MB)" accept="image/png,image/jpeg,image/webp" onChange={event=>void selectLogo(event.currentTarget.files?.[0])}/>
              <button type="button" className={`drag-zone ${ui.drop} ${logoDragging?"dragging":""}`} onClick={()=>logoField.current?.click()}
                onDragOver={event=>{event.preventDefault();setLogoDragging(true);}} onDragLeave={()=>setLogoDragging(false)}
                onDrop={event=>{event.preventDefault();setLogoDragging(false);void selectLogo(event.dataTransfer.files[0]);}}>
                <Upload size={20} aria-hidden="true"/><strong>{logo?"Replace Logo":"Upload Logo"}</strong><small>PNG, JPEG or WebP · 2 MB max</small>
              </button>
              {logoError&&<p role="alert">{logoError}</p>}
              {logo&&<div className={ui.logoOptions}>
                <label className={styles.field}>Logo width ({design.logoSize}%)<input type="range" min="8" max="20" value={design.logoSize} onChange={event=>customize("logoSize",Number(event.target.value))}/></label>
                <button type="button" className="btn-ghost" onClick={()=>{logoRevision.current++;invalidate();setLogo("");setLogoError("");if(logoField.current)logoField.current.value="";}}>Remove logo</button>
              </div>}
            </div>
            <label className={styles.field}>Error Correction
              <select aria-label="Error correction" disabled={Boolean(logo)} value={logo?"H":design.correction} onChange={event=>customize("correction",event.target.value as QrSettings["correction"])}>
                <option value="L">Low (L)</option><option value="M">Medium (M)</option><option value="Q">Quartile (Q)</option><option value="H">High (H)</option>
              </select>
            </label>
            <fieldset className={ui.control}><legend>Size (Resolution)</legend>
              <div className={`${ui.choices} ${ui.sizeChoices}`}>
                {[256,512,1024,2048].map(size=><button key={size} type="button" aria-pressed={design.size===size} onClick={()=>customize("size",size)}>{size} px</button>)}
              </div>
            </fieldset>
            <details className={ui.advanced}>
              <summary>More options</summary>
              <fieldset className={ui.control}><legend>Additional patterns</legend>
                <div className={ui.choices}>
                  {(["classy","classy-rounded"] as const).map(shape=><button type="button" key={shape} title={patternLabels[shape]} aria-label={patternLabels[shape]+" pattern"} aria-pressed={design.pattern===shape} onClick={()=>customize("pattern",shape)}><StyleSample shape={shape}/></button>)}
                </div>
              </fieldset>
              <label className={styles.field}>Quiet margin (modules)<select aria-label="Quiet margin (modules)" value={design.margin} onChange={event=>customize("margin",Number(event.target.value))}>
                {[0,2,4,6,8,12].map(value=><option key={value}>{value}</option>)}
              </select></label>
              <Toggle label="Transparent background" checked={design.transparent} onChange={value=>customize("transparent",value)}/>
            </details>
          </section>
          <ToolWorkspaceAction><section className={ui.output} ref={outputRef} tabIndex={-1} aria-label="QR code preview">
            <div className={ui.preview}>
              {preview?<Image unoptimized src={preview} alt="Generated QR code" width={design.size} height={design.size}/>:<div><QrCode size={38} aria-hidden="true"/><p>{populated&&!error?"Generating preview…":"Your QR code will appear here."}</p></div>}
            </div>
            {uploadMode&&!share&&<button type="button" className={`btn-cyan ${ui.generate}`} onClick={()=>void generate()} disabled={progress!==null||!file}>
              {progress!==null?`Uploading… ${progress}%`:"Generate QR Code"}
            </button>}
            <div className={ui.download}>
              <button type="button" className="btn-cyan" disabled={!preview} onClick={()=>void exportImage(format)}><Download size={15} aria-hidden="true"/>Download QR Code</button>
              <select aria-label="Download format" value={format} onChange={event=>setFormat(event.target.value as typeof format)}><option value="png">PNG</option><option value="svg">SVG</option></select>
            </div>
            <div className={ui.secondary}>
              <button type="button" className="btn-ghost" disabled={!preview} onClick={()=>void exportImage("png",true)}><Copy size={14} aria-hidden="true"/> Copy Image</button>
              <button type="button" className="btn-ghost" onClick={resetDesign}><RotateCcw size={14} aria-hidden="true"/> Reset</button>
            </div>
            {notice&&<p role="status">{notice}</p>}
            {warnings.map(warning=><p className={ui.warning} key={warning}>{warning}</p>)}
          </section></ToolWorkspaceAction>
        </div>
      </ToolSettingsSidebar>
    </div>
    <ToolWorkspaceInformation>
      <ToolInfoBlock title="How it works" items={["Use a dark foreground and a light background.","Keep a four-module quiet margin.","Use high error correction when adding a logo."]} variant="notes"/>
      <ToolInfoBlock title="Privacy & Security" items={["Text and URL QR codes are generated in your browser.","File QR codes upload the selected file for sharing until its access expires.","Reset clears the current selection; it does not cancel an existing share."]} variant="privacy"/>
    </ToolWorkspaceInformation>
  </>;
}
