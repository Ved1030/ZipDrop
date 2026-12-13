"use client";
import {useEffect,useRef} from 'react';
import {createPortal} from 'react-dom';
import {FileText} from 'lucide-react';
export const downloadFormats=['docx','pdf','doc','odt','rtf','html','txt'] as const;
export interface MenuAnchor{left:number;right:number;top:number;bottom:number}
/** Shared download menu for the header and File > Download. */
export function WordDownloadMenu({anchor,placement='below',onChoose,onClose}:{anchor:MenuAnchor;placement?:'below'|'side';onChoose:(format:string)=>void;onClose:()=>void}){
 const ref=useRef<HTMLDivElement>(null);
 useEffect(()=>{const outside=(event:PointerEvent)=>{if((event.target as HTMLElement).closest('button[aria-label="Download"]'))return;if(!ref.current?.contains(event.target as Node))onClose();};const key=(event:KeyboardEvent)=>{if(event.key==='Escape'){event.preventDefault();onClose();}};document.addEventListener('pointerdown',outside);document.addEventListener('keydown',key);window.addEventListener('resize',onClose);return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',key);window.removeEventListener('resize',onClose);};},[onClose]);
 const width=Math.min(220,window.innerWidth-24),height=downloadFormats.length*33+12;
 const left=placement==='side'?(anchor.right+width+6<innerWidth?anchor.right+4:anchor.left-width-4):anchor.right-width;
 return createPortal(<div ref={ref} className="zd-word-menu zd-download-options" role="menu" aria-label="Download formats" style={{position:'fixed',zIndex:780,width,left:Math.max(12,Math.min(left,innerWidth-width-12)),top:Math.max(12,Math.min(placement==='side'?anchor.top:anchor.bottom+5,innerHeight-height-12))}}>{downloadFormats.map(format=><button key={format} type="button" role="menuitem" aria-label={`Download as ${format.toUpperCase()}`} onMouseDown={event=>event.preventDefault()} onClick={()=>{onChoose(format);onClose();}}><FileText size={16}/><span>{format.toUpperCase()}</span></button>)}</div>,document.body);
}
