import type { Editor } from "@tiptap/react";
import type { DocumentLayout } from "../paginated-types";
import type { ImportNode,NativeImport } from "./types";
import { exportNativeDocx } from "./export";
import type { Node as ModelNode } from '@tiptap/pm/model';
export const DOCX_MIME="application/vnd.openxmlformats-officedocument.wordprocessingml.document";
export function safeDocumentName(name:string){return name.replace(/\.[^.]+$/,"").replace(/[<>:"/\\|?*\u0000-\u001f]/g,"_").replace(/[. ]+$/,"").slice(0,120)||"document";}
export function legacyExportEnabled(){return localStorage.getItem("zipdrop.docxExport.legacy")==="true"||new URLSearchParams(location.search).get("docxExport")==="legacy";}
export async function exportEditorDocx(editor:Editor,layout:DocumentLayout,title:string){
 const storage=(editor.storage as unknown as {nativeImportAttributes?:{session:NativeImport|null;original:ArrayBuffer|null;baseline:ImportNode|null}}).nativeImportAttributes;
 const model=editor.getJSON() as ImportNode;
 const pages=JSON.parse(editor.view.dom.closest<HTMLElement>('#editor-canvas')?.dataset.layoutMap||'[]') as Array<{from:number;to:number;number:number}>;
 // New content has no source OOXML defaults. Capture the actual displayed
 // typography in the export copy, leaving the editable model and source intact.
 const capture=(node:ModelNode,json:ImportNode,pos:number,inherited?:Record<string,unknown>)=>{
   let style=inherited;
   if(node.type.name==='documentField'){const kind=json.attrs?.kind;json.attrs={...json.attrs,value:kind==='PAGE'?String(pages.find(p=>p.from<=pos&&p.to>pos)?.number||1):kind==='NUMPAGES'?String(pages.length||1):new Date().toLocaleDateString()};}
   if(['paragraph','heading'].includes(node.type.name)&&!node.attrs.originId){
     const dom=editor.view.nodeDOM(pos);if(dom instanceof HTMLElement){const css=getComputedStyle(dom),size=parseFloat(css.fontSize);json.attrs={...json.attrs,lineHeight:json.attrs?.lineHeight||String(parseFloat(css.lineHeight)/size||1.15),spaceBefore:json.attrs?.spaceBefore??String(parseFloat(css.marginTop)||0),spaceAfter:json.attrs?.spaceAfter??String(parseFloat(css.marginBottom)||0)};style={fontFamily:css.fontFamily.split(',')[0].replace(/["']/g,''),fontSize:String(size)};}
   }
   if(node.isText&&style){const existing=json.marks?.find(m=>m.type==='textStyle');json.marks=[...(json.marks||[]).filter(m=>m.type!=='textStyle'),{type:'textStyle',attrs:{...style,...existing?.attrs}}];}
   node.forEach((child,offset,index)=>{const next=json.content?.[index];if(next)capture(child,next,node.type.name==='doc'?offset:pos+1+offset,style);});
 };
 capture(editor.state.doc,model,0);
 return exportNativeDocx(model,{...storage,layout,title});
}
export function saveExport(blob:Blob,name:string){const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
