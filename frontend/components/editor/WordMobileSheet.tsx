"use client";
import {useEffect,type ReactNode} from 'react';
import {MobileSheet} from './MobileEditorChrome';
import './word-mobile-panels.css';

/** Freeze the document while tools are open, retaining its exact scroll position. */
export default function WordMobileSheet({title,onClose,children}:{title:string;onClose:()=>void;children:ReactNode}){
 useEffect(()=>{const host=document.getElementById('editor-canvas');if(!host)return;const {overflow,touchAction}=host.style;const left=host.scrollLeft,top=host.scrollTop;host.style.overflow='hidden';host.style.touchAction='none';return()=>{host.style.overflow=overflow;host.style.touchAction=touchAction;host.scrollTo({left,top,behavior:'instant'});};},[]);
 return <MobileSheet title={title} onClose={onClose} className="zd-word-mobile-panel">{children}</MobileSheet>;
}
