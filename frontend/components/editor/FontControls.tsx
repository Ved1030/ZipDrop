"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Editor } from "@tiptap/react";
import { Selection } from "@tiptap/pm/state";
import { ChevronDown, Minus, Plus, Search } from "lucide-react";
import { EDITOR_FONTS, fontPixels, fontStack, loadEditorFont, originalFont, resolvedFont, WORD_FONT_MAP } from "@/lib/editor/fonts";

function fontsInSelection(editor:Editor, attribute:"fontFamily"|"fontSize") {
  const {from,to,empty}=editor.state.selection;
  const values=new Set<string>();
  const value=(attrs:Record<string,unknown>)=>attribute==="fontFamily" ? originalFont(attrs.fontFamily) : String(Math.round((fontPixels(attrs.fontSize) || 11*96/72)*72/96*100)/100);
  if(empty) values.add(value(editor.getAttributes("textStyle")));
  else editor.state.doc.nodesBetween(from,to,node=>{if(node.isText)values.add(value(node.marks.find(m=>m.type.name==="textStyle")?.attrs || {}));});
  return values.size>1 ? "Mixed" : [...values][0] || (attribute==="fontFamily" ? "Calibri" : "11");
}

/** Only referenced font/weight/style combinations are fetched. Does not mutate content. */
export function useEditorFonts(editor:Editor|null) {
  useEffect(()=>{
    if(!editor)return;
    let timer:ReturnType<typeof setTimeout>;
    const scan=()=>{
      const requests=new Map<string,{name:string;bold:boolean;italic:boolean}>();
      const add=(name:string,bold=false,italic=false)=>requests.set(name+bold+italic,{name,bold,italic});
      add("Calibri");
      editor.state.doc.descendants(node=>{
        if(!node.isText)return;
        const attrs=node.marks.find(m=>m.type.name==="textStyle")?.attrs;
        add(originalFont(attrs?.fontFamily),node.marks.some(m=>m.type.name==="bold"),node.marks.some(m=>m.type.name==="italic"));
      });
      const marks=editor.state.storedMarks || editor.state.selection.$from.marks();
      add(originalFont(marks.find(m=>m.type.name==="textStyle")?.attrs.fontFamily),marks.some(m=>m.type.name==="bold"),marks.some(m=>m.type.name==="italic"));
      if(/[\u0900-\u097f]/.test(editor.state.doc.textContent))add("Noto Sans Devanagari");
      requests.forEach(r=>void loadEditorFont(r.name,r.bold,r.italic));
    };
    const changed=({transaction}:{transaction:{docChanged:boolean;storedMarksSet:boolean}})=>{
      if(transaction.docChanged || transaction.storedMarksSet){clearTimeout(timer);timer=setTimeout(scan,50);}
    };
    scan();editor.on("transaction",changed);
    return()=>{clearTimeout(timer);editor.off("transaction",changed);};
  },[editor]);
}

function FontOption({font,active,onChoose,index}:{font:string;active:boolean;onChoose:()=>void;index:number}) {
  const ref=useRef<HTMLButtonElement>(null);
  useEffect(()=>{
    const el=ref.current;if(!el)return;
    const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){void loadEditorFont(font);observer.disconnect();}},{root:el.closest('[role="listbox"]')});
    observer.observe(el);return()=>observer.disconnect();
  },[font]);
  useEffect(()=>{if(active)ref.current?.scrollIntoView({block:"nearest"});},[active]);
  const substitute=resolvedFont(font);
  return <button ref={ref} id={`editor-font-option-${index}`} type="button" role="option" aria-selected={active} className={`ed-font-option ${active?"active":""}`} onMouseDown={e=>e.preventDefault()} onClick={onChoose}>
    <span style={{fontFamily:fontStack(font)}}>{font}</span>{substitute!==font && <small>→ {substitute}</small>}
  </button>;
}

export function FontPicker({editor}:{editor:Editor}) {
  const [open,setOpen]=useState(false),[query,setQuery]=useState(""),[active,setActive]=useState(0),[,refresh]=useState(0);
  const [recent,setRecent]=useState<string[]>([]);
  const root=useRef<HTMLDivElement>(null),popup=useRef<HTMLDivElement>(null),input=useRef<HTMLInputElement>(null),saved=useRef<Selection>(editor.state.selection);
  const [position,setPosition]=useState({left:0,top:0});
  useEffect(()=>{
    try{const data=JSON.parse(localStorage.getItem("zipdrop.editor.recentFonts") || "[]");if(Array.isArray(data))setRecent(data.filter(x=>typeof x==="string").slice(0,8));}catch{/* unavailable storage */}
    const update=()=>refresh(v=>v+1);editor.on("transaction",update);return()=>{editor.off("transaction",update);};
  },[editor]);
  useEffect(()=>{
    if(!open)return;input.current?.focus();
    const align=()=>{const rect=root.current?.getBoundingClientRect();if(rect)setPosition({left:Math.max(8,Math.min(rect.left,window.innerWidth-296)),top:Math.max(8,Math.min(rect.bottom+6,window.innerHeight-390))});};align();
    const outside=(e:MouseEvent)=>{if(!root.current?.contains(e.target as Node)&&!popup.current?.contains(e.target as Node))setOpen(false);};
    document.addEventListener("mousedown",outside);window.addEventListener("resize",align);
    return()=>{document.removeEventListener("mousedown",outside);window.removeEventListener("resize",align);};
  },[open]);
  const documentFonts=new Set<string>();
  editor.state.doc.descendants(node=>{if(node.isText)documentFonts.add(originalFont(node.marks.find(m=>m.type.name==="textStyle")?.attrs.fontFamily));});
  let offset=0;
  const groups=[{label:"Document Fonts",fonts:[...documentFonts]},{label:"Recently Used",fonts:recent},{label:"All Fonts",fonts:[...Object.keys(WORD_FONT_MAP),...EDITOR_FONTS]}].map(group=>{const fonts=[...new Set(group.fonts)].filter(font=>font.toLowerCase().includes(query.toLowerCase()));const start=offset;offset+=fonts.length;return {...group,fonts,start};});
  const options=groups.flatMap(g=>g.fonts);
  const current=fontsInSelection(editor,"fontFamily"),substitute=resolvedFont(current);
  const restore=()=>{if(!editor.isDestroyed)editor.chain().focus().command(({tr})=>{tr.setSelection(saved.current);return true;}).run();};
  const choose=(font:string)=>{
    void loadEditorFont(font);editor.chain().focus().command(({tr})=>{tr.setSelection(saved.current);return true;}).setFontFamily(font).run();
    const next=[font,...recent.filter(f=>f!==font)].slice(0,8);setRecent(next);try{localStorage.setItem("zipdrop.editor.recentFonts",JSON.stringify(next));}catch{/* optional preference */}
    setOpen(false);
  };
  return <div ref={root} className="ed-font-picker">
    <button type="button" className="ed-font-trigger" aria-label="Font family" aria-haspopup="listbox" aria-expanded={open} title={current!=="Mixed" && substitute!==current ? `${current} rendered using ${substitute}` : current} onMouseDown={e=>e.preventDefault()} onClick={()=>{saved.current=editor.state.selection;setQuery("");setActive(0);setOpen(v=>!v);}}>
      <span>{current}{current!=="Mixed" && substitute!==current && <small aria-label={`Substitute: ${substitute}`}> ↔</small>}</span><ChevronDown size={12}/>
    </button>
    {open && createPortal(<div ref={popup} className="ed-font-popover" style={{position:"fixed",left:position.left,top:position.top}}><div className="ed-font-search"><Search size={14}/><input ref={input} role="combobox" aria-label="Search fonts" aria-controls="editor-font-list" aria-expanded={open} aria-activedescendant={options.length?`editor-font-option-${Math.min(active,options.length-1)}`:undefined} placeholder="Search fonts…" value={query} onChange={e=>{setQuery(e.target.value);setActive(0);}} onKeyDown={e=>{
      if(e.key==="ArrowDown" || e.key==="ArrowUp"){e.preventDefault();setActive(i=>(i+(e.key==="ArrowDown"?1:-1)+options.length)%Math.max(1,options.length));}
      if(e.key==="Enter" && options.length){e.preventDefault();choose(options[Math.min(active,options.length-1)]);}
      if(e.key==="Escape"){e.preventDefault();setOpen(false);restore();}
      if(e.key==="Tab")setOpen(false);
    }}/></div><div id="editor-font-list" role="listbox" aria-label="Fonts" className="ed-font-list">{groups.map(group=>(group.fonts.length>0 || !query) && <div role="group" aria-label={group.label} key={group.label}><div className="ed-font-group">{group.label}</div>{group.fonts.map((font,index)=><FontOption key={font} font={font} index={group.start+index} active={group.start+index===active} onChoose={()=>choose(font)}/>)}{group.fonts.length===0 && <div className="ed-font-note">No fonts yet</div>}</div>)}{options.length===0 && <p className="ed-font-group">No matching fonts</p>}</div><div className="ed-font-note">↔ Local substitute · original Word name preserved</div></div>,document.body)}
  </div>;
}

export function FontSizePicker({editor}:{editor:Editor}) {
  const [,refresh]=useState(0),[draft,setDraft]=useState<string|null>(null),[error,setError]=useState("");
  const saved=useRef<Selection|null>(null);
  useEffect(()=>{const update=()=>refresh(v=>v+1);editor.on("transaction",update);return()=>{editor.off("transaction",update);};},[editor]);
  const current=fontsInSelection(editor,"fontSize");
  const apply=(raw:string)=>{
    const size=Number(raw);if(!Number.isFinite(size)||size<1||size>1638){setError("Use a size from 1 to 1638 pt");return;}
    const chain=editor.chain().focus();const selection=saved.current;if(selection)chain.command(({tr})=>{tr.setSelection(selection);return true;});
    chain.setFontSize(String(size*96/72)).run();saved.current=null;setDraft(null);setError("");
  };
  return <div className="ed-font-size"><button type="button" title="Decrease font size" aria-label="Decrease font size" onMouseDown={e=>e.preventDefault()} onClick={()=>apply(String(Math.max(1,(Number(current)||11)-1)))}><Minus size={12}/></button>
    <input aria-label="Font size" title={error || "Font size (pt)"} aria-invalid={!!error} type="text" inputMode="decimal" list="editor-font-sizes" value={draft??(current==="Mixed"?"":current)} placeholder="Mixed" onFocus={()=>{saved.current=editor.state.selection;setDraft(current==="Mixed"?"":current);}} onChange={e=>setDraft(e.target.value)} onBlur={()=>{if(draft!==null && draft!=="" && draft!==current)apply(draft);else {setDraft(null);saved.current=null;}}} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();apply(e.currentTarget.value);}if(e.key==="Escape"){setDraft(null);saved.current=null;editor.commands.focus();}}}/>
    <datalist id="editor-font-sizes">{[8,9,10,11,12,14,16,18,20,24,28,32,36,48,72].map(n=><option key={n} value={n}/>)}</datalist>
    <button type="button" title="Increase font size" aria-label="Increase font size" onMouseDown={e=>e.preventDefault()} onClick={()=>apply(String(Math.min(1638,(Number(current)||11)+1)))}><Plus size={12}/></button>{error && <span role="alert" className="ed-font-size-error">{error}</span>}
  </div>;
}
