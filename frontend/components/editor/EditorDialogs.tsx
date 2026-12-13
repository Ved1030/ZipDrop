"use client";
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {X} from 'lucide-react';
import type {EditorDialogRequest} from '@/lib/editor/dialogs';
export default function EditorDialogs(){
 const [queue,setQueue]=useState<EditorDialogRequest[]>([]),[value,setValue]=useState('');const form=useRef<HTMLFormElement>(null),previous=useRef<HTMLElement|null>(null);const current=queue[0];
 useEffect(()=>{const receive=(e:Event)=>setQueue(q=>[...q,(e as CustomEvent<EditorDialogRequest>).detail]);window.addEventListener('zipdrop:dialog',receive);return()=>window.removeEventListener('zipdrop:dialog',receive);},[]);
 useEffect(()=>{if(!current)return;previous.current=document.activeElement as HTMLElement;setValue(current.value||'');requestAnimationFrame(()=>form.current?.querySelector<HTMLElement>('input,button')?.focus());},[current]);
 const close=(result:string|null)=>{current?.resolve(result);setQueue(q=>q.slice(1));previous.current?.focus({preventScroll:true});};
 return <><span data-editor-dialog-host/>{current&&createPortal(<div className="zd-editor-dialog-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)close(null);}}><form ref={form} role="dialog" aria-modal="true" aria-label={current.title} className="zd-editor-dialog" onSubmit={e=>{e.preventDefault();close(current.confirm||current.notice?'ok':value);}} onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();close(null);}if(e.key==='Tab'){const nodes=Array.from(form.current?.querySelectorAll<HTMLElement>('input,button')||[]);const i=nodes.indexOf(document.activeElement as HTMLElement);if(e.shiftKey&&i===0){e.preventDefault();nodes.at(-1)?.focus();}else if(!e.shiftKey&&i===nodes.length-1){e.preventDefault();nodes[0]?.focus();}}}}><header><strong>{current.title}</strong><button type="button" title="Close dialog" aria-label="Close dialog" onClick={()=>close(null)}><X size={16}/></button></header>{current.message&&<p>{current.message}</p>}{!current.confirm&&!current.notice&&<input aria-label={current.title} value={value} onChange={e=>setValue(e.target.value)} autoFocus/>}<footer>{!current.notice&&<button type="button" onClick={()=>close(null)}>Cancel</button>}<button className="zd-primary-action" type="submit">{current.confirm?'Continue':current.notice?'OK':'Apply'}</button></footer></form></div>,document.body)}</>;
}
