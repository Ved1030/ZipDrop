import { useState, type DragEvent } from 'react';
import { File, FileArchive, FileCode, FileImage, FileSpreadsheet, FileText, Presentation, Grip, type LucideIcon } from 'lucide-react';
import type { Capability, FileKind } from './core';

const dragType='application/x-zipdrop-conversion';
const icons:Record<string,LucideIcon>={pdf:FileText,doc:FileText,docx:FileText,xls:FileSpreadsheet,xlsx:FileSpreadsheet,csv:FileSpreadsheet,ppt:Presentation,pptx:Presentation,jpg:FileImage,png:FileImage,webp:FileImage,svg:FileImage,html:FileCode,zip:FileArchive,txt:FileText,rtf:FileText};
const labels:Record<string,string>={'pdf-to-pdfa':'PDF/A','pdf-to-jpg':'JPG','pdf-to-png':'PNG'};
export function formatLabel(cap:Capability){return labels[cap.id]||cap.output.toUpperCase();}
function category(kind:string){
  if(['pdf','pdfa'].includes(kind))return 'pdf';
  if(['doc','docx','rtf'].includes(kind))return 'word';
  if(['xls','xlsx','csv'].includes(kind))return 'sheet';
  if(['ppt','pptx'].includes(kind))return 'slides';
  if(['jpg','png','webp','svg'].includes(kind))return 'image';
  return 'text';
}
export function ConversionOrbit({file,kind,choices,selected,disabled,onSelect,onDropTarget,onReplace}:{
  file:File;kind?:FileKind;choices:Capability[];selected:string;disabled:boolean;
  onSelect:(id:string)=>void;onDropTarget:(id:string)=>void;onReplace:()=>void;
}){
  const [dragging,setDragging]=useState(false);
  const [over,setOver]=useState('');
  const InputIcon=icons[kind||'']||File;
  function start(event:DragEvent<HTMLButtonElement>){
    if(disabled){event.preventDefault();return;}
    event.dataTransfer.setData(dragType,'input');event.dataTransfer.effectAllowed='move';setDragging(true);
  }
  function end(){setDragging(false);setOver('');}
  function accept(event:DragEvent<HTMLButtonElement>,id:string){
    event.preventDefault();event.stopPropagation();
    if(!disabled&&event.dataTransfer.getData(dragType)==='input'){end();onDropTarget(id);}
    else end();
  }
  const target=(cap:Capability,index:number,count:number)=>{
    const angle=2*Math.PI*index/count-Math.PI/2;
    const label=formatLabel(cap);
    const Icon=icons[label.toLowerCase()]||icons[cap.output]||File;
    return <button key={cap.id} type="button" title={cap.label} aria-label={label}
      aria-pressed={selected===cap.id} disabled={disabled}
      className={'orbit-target'+(selected===cap.id?' selected':'')+(dragging?' compatible':'')+(over===cap.id?' over':'')}
      data-category={category(label==='PDF/A'?'pdf':label.toLowerCase())}
      style={{'--x':50+37*Math.cos(angle)+'%','--y':50+37*Math.sin(angle)+'%'} as React.CSSProperties}
      onClick={()=>onSelect(cap.id)}
      onDragOver={event=>{if(dragging&&!disabled){event.preventDefault();event.dataTransfer.dropEffect='move';setOver(cap.id);}}}
      onDragLeave={()=>setOver('')} onDrop={event=>accept(event,cap.id)}>
      <span className="hex-face"><Icon size={18}/><span>{label}</span></span>
    </button>;
  };
  return <section className="conversion-panel">
    <h2>Convert file</h2>
    <p>Drag your file to a format or select a format to convert. Some formats require settings first.</p>
    {choices.length>0?<div className="orbit-container"><div className="conversion-orbit">
      <button type="button" className="orbit-input" data-category={category(kind||'')} draggable={!disabled}
        disabled={disabled} onDragStart={start} onDragEnd={end} onClick={onReplace}
        title={file.name} aria-label={'Input file '+file.name+'. Drag to a format, or click to replace.'}>
        <span className="hex-face"><InputIcon size={23}/><strong>{kind?.toUpperCase()||'File'}</strong></span>
      </button>
      {choices.slice(0,8).map((cap,i)=>target(cap,i,Math.min(choices.length,8)))}
    </div></div>:<p>No conversion is available for this file.</p>}
    {choices.length>8&&<details><summary>More formats</summary><div className="extra-formats">{choices.slice(8).map(c=><button key={c.id} onClick={()=>onSelect(c.id)}>{formatLabel(c)}</button>)}</div></details>}
    <p className="orbit-file"><Grip size={15}/> <span>{file.name}</span></p>
    <button type="button" onClick={onReplace} disabled={disabled}>Replace file</button>
    <small>Conversion uploads your file to ZipDrop’s server.</small>
  </section>;
}
