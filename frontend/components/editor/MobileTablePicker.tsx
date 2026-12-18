"use client";
import {useState,useRef} from 'react';
import WordMobileSheet from './WordMobileSheet';

export default function MobileTablePicker({onClose,onInsert}:{onClose:()=>void;onInsert:(rows:number,columns:number)=>void}){
 const [rows,setRows]=useState(3),[columns,setColumns]=useState(4),[error,setError]=useState('');
 const cells=useRef<HTMLDivElement>(null);
 const select=(event:React.PointerEvent)=>{const cell=document.elementFromPoint(event.clientX,event.clientY)?.closest<HTMLElement>('[data-table-cell]');if(cell&&cells.current?.contains(cell)){setRows(Number(cell.dataset.rows));setColumns(Number(cell.dataset.columns));}};
 const insert=()=>{if(!Number.isInteger(rows)||rows<1||rows>100||!Number.isInteger(columns)||columns<1||columns>20||rows*columns>1000){setError('Use 1–100 rows, 1–20 columns and at most 1,000 cells.');return;}onInsert(rows,columns);};
 return <WordMobileSheet title="Insert table" onClose={onClose}><div className="zd-mobile-table-picker">
  <div className="zd-mobile-table-values"><label>Rows<input aria-label="Table rows" type="number" inputMode="numeric" min={1} max={100} value={rows||''} onChange={e=>setRows(Number(e.target.value))}/></label><label>Columns<input aria-label="Table columns" type="number" inputMode="numeric" min={1} max={20} value={columns||''} onChange={e=>setColumns(Number(e.target.value))}/></label></div>
  <div ref={cells} className="zd-mobile-table-cells" role="group" aria-label="Choose table dimensions" onPointerDown={event=>{event.preventDefault();event.currentTarget.setPointerCapture(event.pointerId);select(event);}} onPointerMove={event=>{if(event.buttons||event.pointerType==='touch')select(event);}}>
   {Array.from({length:48},(_,i)=>{const r=Math.floor(i/8)+1,c=i%8+1;return <button key={i} type="button" data-table-cell data-rows={r} data-columns={c} aria-label={`${r} rows and ${c} columns`} aria-pressed={r<=rows&&c<=columns} onFocus={()=>{setRows(r);setColumns(c);}} onClick={()=>{setRows(r);setColumns(c);}}/>;})}
  </div><p className="zd-mobile-table-dimensions" aria-live="polite">{rows} rows × {columns} columns</p>{error&&<p role="alert">{error}</p>}<button type="button" className="zd-mobile-primary" onClick={insert}>Insert Table</button>
 </div></WordMobileSheet>;
}
