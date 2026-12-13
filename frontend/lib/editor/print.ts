import type { Editor } from '@tiptap/core';
import { DOMSerializer } from '@tiptap/pm/model';
import type { MeasuredPage } from './paginated-types';
import { noteReferences, regionFor, regionVariant, sectionsFor } from './document-layout';

/** Print only measured document pages, in an isolated, same-origin window. */
export async function printDocument(editor:Editor){
  const canvas=editor.view.dom.closest<HTMLElement>('#editor-canvas');
  const pages=JSON.parse(canvas?.dataset.layoutMap||'[]') as MeasuredPage[];
  if(!pages.length)throw new Error('Wait for document layout before printing.');
  const target=window.open('','_blank');if(!target)throw new Error('Allow the print window in your browser.');
  const holder=target.document;holder.open();holder.write('<!doctype html><html><head><title>Print document</title></head><body></body></html>');holder.close();
  const base=holder.createElement('base');base.href=document.baseURI;holder.head.append(base);
  const computed=getComputedStyle(editor.view.dom);Object.assign(holder.body.style,{fontFamily:computed.fontFamily,fontSize:computed.fontSize,lineHeight:computed.lineHeight});
  for(const source of document.querySelectorAll('link[rel="stylesheet"],style'))holder.head.append(source.cloneNode(true));
  const style=holder.createElement('style');style.textContent=`body{margin:0;background:white;color:black}.zd-print-page{box-sizing:border-box;position:relative;background:white;overflow:hidden;break-after:page}.zd-print-page:last-child{break-after:auto}.zd-print-page .zd-tiptap-document{min-height:0;display:flex;flex-direction:column}.zd-image-toolbar,.zd-image-handles,[data-image-control]{display:none!important}@media print{body{margin:0}@page{size:${pages[0].width}px ${pages[0].height}px;margin:0}}`;holder.head.append(style);
  const notes=noteReferences(editor);
  for(const page of pages){const article=holder.createElement('article');article.className='zd-print-page';article.style.cssText=`width:${page.width}px;height:${page.height}px;padding:${page.margins.top}px ${page.margins.right}px ${page.margins.bottom}px ${page.margins.left}px`;
    article.style.page=`zipdrop-page-${page.index}`;style.textContent+=`@page zipdrop-page-${page.index}{size:${page.width}px ${page.height}px;margin:0}`;
    const region=(kind:'header'|'footer')=>{const el=holder.createElement('div'),nodes=regionFor(editor,page.sectionIndex||0,kind,regionVariant(editor,page,pages));try{el.append(DOMSerializer.fromSchema(editor.schema).serializeFragment(editor.schema.nodeFromJSON({type:'doc',content:nodes}).content,{document:holder}));}catch{/* Unsupported source region remains preserved in DOCX. */}const section=sectionsFor(editor)[page.sectionIndex||0];el.style.cssText=`position:absolute;left:${page.margins.left}px;right:${page.margins.right}px;${kind==='header'?'top':'bottom'}:${section?.[kind==='header'?'headerDistance':'footerDistance']||28}px;font-size:12px`;article.append(el);};region('header');region('footer');
    const body=holder.createElement('div');body.className='zd-tiptap-document';body.innerHTML=canvas?.querySelector<HTMLElement>(`[data-print-page="${page.index}"]`)?.innerHTML||'';
    // The map's HTML is held separately from its lightweight diagnostic dataset.
    if(!body.innerHTML)body.innerHTML=(editor.storage as unknown as {advancedDocumentLayout?:{printPages:string[]}}).advancedDocumentLayout?.printPages?.[page.index]||'';
    Array.from(body.children).forEach(node=>{if('style' in node)(node as HTMLElement).style.left='0';});
    article.append(body);
    const refs=notes.filter(n=>n.kind==='footnote'&&n.pos>=page.from&&n.pos<page.to);if(refs.length){const box=holder.createElement('div');box.style.cssText=`position:absolute;bottom:${page.margins.bottom}px;left:${page.margins.left}px;right:${page.margins.right}px;font:12px/17px sans-serif;border-top:1px solid #888`;for(const note of refs){const p=holder.createElement('p');p.textContent=`${note.number}. ${note.text}`;box.append(p);}article.append(box);}
    article.querySelectorAll<HTMLElement>('[data-document-field]').forEach(el=>{el.textContent=el.dataset.documentField==='PAGE'?String(page.number):el.dataset.documentField==='NUMPAGES'?String(pages.length):new Date().toLocaleDateString();});holder.body.append(article);
  }
  await Promise.race([holder.fonts.ready,new Promise(resolve=>setTimeout(resolve,4000))]);
  await Promise.race([Promise.allSettled(Array.from(holder.images).map(img=>img.decode())),new Promise(resolve=>setTimeout(resolve,4000))]);
  target.focus();target.print();
}
