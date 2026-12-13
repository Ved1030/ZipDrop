"use client";
import { useEffect, useState } from 'react';
import type { Editor } from '@tiptap/react';
import {selectTablePart,setSelectedCellStyle} from '@/lib/editor/table-actions';
import {Square,Rows3,Columns3,Table2} from 'lucide-react';
export default function TableControls({editor}:{editor:Editor|null}){
  const [,refresh]=useState(0),[open,setOpen]=useState(false);
  useEffect(()=>{if(!editor)return;const change=()=>refresh(v=>v+1);editor.on('selectionUpdate',change);editor.on('update',change);return()=>{editor.off('selectionUpdate',change);editor.off('update',change);};},[editor]);
  useEffect(()=>{if(!open)return;const dismiss=(event:KeyboardEvent)=>{if(event.key==='Escape')setOpen(false);};document.addEventListener('keydown',dismiss);return()=>document.removeEventListener('keydown',dismiss);},[open]);
  useEffect(()=>{const show=(event:Event)=>{if((event as CustomEvent).detail.editor===editor)setOpen(true);};window.addEventListener('zipdrop:table-menu',show);return()=>window.removeEventListener('zipdrop:table-menu',show);},[editor]);
  if(!editor)return null;
  const button={fontSize:12,padding:'4px 7px',border:'1px solid var(--border)',borderRadius:4,background:'white',color:'var(--text-primary)'};
  const cell=editor.isActive('tableHeader')?'tableHeader':'tableCell';
  const editCell=(values:Record<string,unknown>)=>setSelectedCellStyle(editor,values);
  return <div className="ed-table-menu-root" style={{position:'relative'}}><button disabled={!editor.isActive('table')} style={button} onMouseDown={e=>e.preventDefault()} onClick={()=>setOpen(v=>!v)}>Table</button>{open&&editor.isActive('table')&&<><div style={{position:'fixed',inset:0,zIndex:409}} onClick={()=>setOpen(false)}/><div className="ed-layout-popover" role="dialog" aria-label="Table properties" style={{position:'absolute',zIndex:410,top:'100%',left:0,display:'grid',gap:7,width:275,maxWidth:'calc(100vw - 24px)',maxHeight:'70vh',overflowY:'auto',padding:10,border:'1px solid var(--border)',borderRadius:5,background:'white',boxShadow:'0 5px 18px #0002'}}>
    <div className="zd-table-select-actions">{([['cell',Square],['row',Rows3],['column',Columns3],['table',Table2]] as const).map(([kind,Icon])=><button key={kind} style={button} title={`Select ${kind}`} aria-label={`Select entire ${kind}`} onMouseDown={e=>e.preventDefault()} onClick={()=>selectTablePart(editor,kind)}><Icon size={14}/>{kind}</button>)}</div>
    <div style={{display:'flex',gap:4,flexWrap:'wrap'}}>{[['+ Row',()=>editor.chain().focus().addRowAfter().run()],['− Row',()=>editor.chain().focus().deleteRow().run()],['+ Column',()=>editor.chain().focus().addColumnAfter().run()],['− Column',()=>editor.chain().focus().deleteColumn().run()],['Merge',()=>editor.chain().focus().mergeCells().run()],['Split',()=>editor.chain().focus().splitCell().run()],['Header row',()=>editor.chain().focus().toggleHeaderRow().run()]].map(([label,action])=><button key={String(label)} style={button} onMouseDown={e=>e.preventDefault()} onClick={action as ()=>void}>{String(label)}</button>)}</div>
    <label><input type="checkbox" checked={!!editor.getAttributes('tableRow').preventSplit} onChange={e=>editor.chain().focus().updateAttributes('tableRow',{preventSplit:e.target.checked}).run()}/> Prevent row splitting</label>
    <label>Cell shading <input aria-label="Cell shading" type="color" value={/^#[0-9a-f]{6}$/i.test(editor.getAttributes(cell).backgroundColor||'')?editor.getAttributes(cell).backgroundColor:'#ffffff'} onChange={e=>editor.chain().focus().setCellAttribute('backgroundColor',e.target.value).run()}/></label>
    <label>Vertical alignment <select value={editor.getAttributes(cell).ooxml?.verticalAlign||'top'} onChange={e=>editCell({verticalAlign:e.target.value})}><option>top</option><option>center</option><option>bottom</option></select></label>
    <label>Borders <select onChange={e=>editCell({borders:Object.fromEntries(['top','right','bottom','left'].map(side=>[side,e.target.value==='none'?'0px solid #ffffff':'1px solid #444444']))})}><option>All</option><option value="none">None</option></select></label>
    <span style={{fontSize:11}}>Drag column borders to resize. Oversized merged or unequal multi-cell rows retain all content on an expanded page.</span><button style={button} onClick={()=>setOpen(false)}>Done</button>
  </div></>}</div>;
}
