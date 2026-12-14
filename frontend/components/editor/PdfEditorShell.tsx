"use client";
import dynamic from 'next/dynamic';
import type {NativePdfEditorProps} from '@/components/pdf-editor/NativePdfEditor';
const NativePdfEditor=dynamic(()=>import('@/components/pdf-editor/NativePdfEditor'),{ssr:false});
const LegacyPdfEditor=dynamic(()=>import('./LegacyPdfEditorShell'),{ssr:false});
/** Native is the default. Roll back explicitly with ?pdfEngine=legacy or localStorage zipdrop.pdf.engine=legacy. */
function useLegacyPdfEditor(){if(typeof window==='undefined')return false;const query=new URLSearchParams(window.location.search);if(query.get('pdfEngine')==='legacy')return true;try{return window.localStorage.getItem('zipdrop.pdf.engine')==='legacy';}catch{return false;}}
export default function PdfEditorShell(props:NativePdfEditorProps){return useLegacyPdfEditor()?<LegacyPdfEditor {...props}/>:<NativePdfEditor {...props}/>;}
