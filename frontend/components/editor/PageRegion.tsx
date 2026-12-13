"use client";
import { useEffect, useRef, useState } from 'react';
import { EditorContent, useEditor, type Editor } from '@tiptap/react';
import {createPortal} from 'react-dom';
import {Bold,Italic,Underline,AlignLeft,AlignCenter,AlignRight,Table2,ImagePlus} from 'lucide-react';
import { DOMSerializer } from '@tiptap/pm/model';
import { editorExtensions } from '@/lib/editor/extensions';
import { layoutData, regionFor, regionVariant, sectionsFor, updateLayout } from '@/lib/editor/document-layout';
import type { MeasuredPage } from '@/lib/editor/paginated-types';
import type { ImportNode } from '@/lib/editor/docx/types';

function resolveFields(nodes: ImportNode[], page: number, total: number): ImportNode[] {
  return nodes.map(n => n.type === 'documentField' ? {...n,attrs:{...n.attrs,value:n.attrs?.kind==='PAGE'?String(page):n.attrs?.kind==='NUMPAGES'?String(total):new Date().toLocaleDateString()}} : {...n,content:n.content?resolveFields(n.content,page,total):undefined});
}
function RegionEditor({body,page,pages,kind,nodes,regionKey,onClose,insert}:{insert?:string;body:Editor;page:MeasuredPage;pages:MeasuredPage[];kind:'header'|'footer';nodes:ImportNode[];regionKey:string;onClose:()=>void}) {
  const ref=useRef<HTMLDivElement>(null),toolbar=useRef<HTMLDivElement>(null),inserted=useRef(false),[point,setPoint]=useState({left:0,top:100}),section=page.sectionIndex||0;
  const region=useEditor({extensions:editorExtensions,content:{type:'doc',content:nodes.length?nodes:[{type:'paragraph'}]},immediatelyRender:false,onUpdate:({editor})=>{const data=layoutData(body);updateLayout(body,{regions:{...data.regions,[regionKey]:editor.getJSON().content||[]},linkedRegions:{...data.linkedRegions,[regionKey]:false}});},editorProps:{handleKeyDown:(view,event)=>{if(event.key==='Tab'&&!view.state.selection.$from.parent.type.name.startsWith('table')){let table=false;for(let i=1;i<=view.state.selection.$from.depth;i++)if(view.state.selection.$from.node(i).type.name==='table')table=true;if(!table){event.preventDefault();view.dispatch(view.state.tr.insertText('\t'));return true;}}return false;}}});
  const commit=()=>{
    if(!region)return;
    const data=layoutData(body),content=region.getJSON().content||[];
    const existing=sectionsFor(body);
    const sections=(existing.length?existing:[{index:0,width:page.width,height:page.height,orientation:page.width>page.height?'landscape' as const:'portrait' as const,margins:page.margins,headerDistance:28,footerDistance:28,columns:1,breakType:'nextPage',headers:{},footers:{}}]).map(s=>({...s,margins:{...s.margins}}));
    const measured=region.view.dom.getBoundingClientRect().height/(Number(ref.current?.closest('#editor-canvas')?.getAttribute('data-zoom')||100)/100);
    const distance=sections[section]?.[kind==='header'?'headerDistance':'footerDistance']||30;
    if(sections[section])sections[section].margins[kind==='header'?'top':'bottom']=Math.max(sections[section].margins[kind==='header'?'top':'bottom'],Math.ceil(measured+distance+8));
    updateLayout(body,{regions:{...data.regions,[regionKey]:content},linkedRegions:{...data.linkedRegions,[regionKey]:false},...(sections.length?{sections}:{})});onClose();
  };
  useEffect(()=>{
    const outside=(event:PointerEvent)=>{if(!ref.current?.contains(event.target as globalThis.Node)&&!toolbar.current?.contains(event.target as globalThis.Node)&&!(event.target as Element).closest('.zd-image-toolbar,.zd-image-crop-dialog'))commit();};
    const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'){event.preventDefault();commit();body.commands.focus();}};
    document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);
    return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);};
  });
  useEffect(()=>{if(!region||inserted.current)return;inserted.current=true;if(insert)region.chain().focus('end').insertContent(insert==='PAGE_OF_TOTAL'?[{type:'text',text:'Page '},{type:'documentField',attrs:{kind:'PAGE',value:String(page.number)}},{type:'text',text:' of '},{type:'documentField',attrs:{kind:'NUMPAGES',value:String(pages.length)}}]:{type:'documentField',attrs:{kind:insert,value:insert==='DATE'?new Date().toLocaleDateString():String(page.number)}}).run();else region.commands.focus('end');},[region,insert,page.number,pages.length]);
  useEffect(()=>{const align=()=>{const box=ref.current?.getBoundingClientRect();if(!box)return;const host=ref.current?.closest('#editor-canvas')?.getBoundingClientRect();const width=Math.min(650,innerWidth-20);setPoint({left:Math.max(10,Math.min(box.left,innerWidth-width-10)),top:Math.max((host?.top||0)+6,Math.min(box.top-48,innerHeight-56))});};align();window.addEventListener('scroll',align,true);window.addEventListener('resize',align);return()=>{window.removeEventListener('scroll',align,true);window.removeEventListener('resize',align);};},[]);
  const chooseImage=()=>{const input=document.createElement('input');input.type='file';input.accept='image/png,image/jpeg,image/webp,image/gif';input.onchange=async()=>{if(input.files?.[0]&&region){const {insertImageFiles}=await import('@/lib/editor/image-files');await insertImageFiles(region,[input.files[0]]);}};input.click();};
  return <div ref={ref} data-region-editor={kind}>{createPortal(<div ref={toolbar} className="zd-region-toolbar" role="toolbar" aria-label={`Edit ${kind} toolbar`} style={{position:'fixed',left:point.left,top:point.top,zIndex:850}} onMouseDown={event=>{if(!(event.target instanceof HTMLSelectElement))event.preventDefault();}}>
    <strong>{kind==='header'?'Header':'Footer'}</strong>
    {([[Bold,'Bold',()=>region?.chain().focus().toggleBold().run()],[Italic,'Italic',()=>region?.chain().focus().toggleItalic().run()],[Underline,'Underline',()=>region?.chain().focus().toggleUnderline().run()],[AlignLeft,'Align left',()=>region?.chain().focus().setTextAlign('left').run()],[AlignCenter,'Align center',()=>region?.chain().focus().setTextAlign('center').run()],[AlignRight,'Align right',()=>region?.chain().focus().setTextAlign('right').run()]] as const).map(([Icon,label,run])=><button type="button" key={label} title={label} aria-label={label} onClick={run}><Icon size={16}/></button>)}
    <select aria-label="Tab alignment" defaultValue="left" onChange={event=>region?.chain().focus().updateAttributes('paragraph',{tabs:[{position:event.target.value==='center'?(page.usableWidth/2):event.target.value==='right'?page.usableWidth:48,align:event.target.value}]}).insertContent('\t').run()}><option value="left">Left tab</option><option value="center">Center tab</option><option value="right">Right tab</option></select>
    <button type="button" title="Insert table" aria-label="Insert region table" onClick={()=>region?.chain().focus().insertTable({rows:1,cols:2}).run()}><Table2 size={16}/></button><button type="button" title="Insert image" aria-label="Insert region image" onClick={chooseImage}><ImagePlus size={16}/></button>
    <select aria-label="Insert field" value="" onChange={event=>{const kind=event.target.value;if(kind)region?.chain().focus().insertContent({type:'documentField',attrs:{kind,value:kind==='DATE'?new Date().toLocaleDateString():String(kind==='PAGE'?page.number:pages.length)}}).run();}}><option value="">Insert field</option><option value="PAGE">Page Number</option><option value="NUMPAGES">Total Pages</option><option value="DATE">Date</option></select><button type="button" className="primary" onClick={commit}>Done</button>
  </div>,document.body)}<EditorContent editor={region}/></div>;
}
export default function PageRegion({body,page,pages,kind}:{body:Editor;page:MeasuredPage;pages:MeasuredPage[];kind:'header'|'footer'}){
  const [editing,setEditing]=useState(false),[insert,setInsert]=useState<string|undefined>(),section=page.sectionIndex||0;
  const variant=regionVariant(body,page,pages),nodes=regionFor(body,section,kind,variant),key=`${section}:${kind}:${variant}`;
  useEffect(()=>{const open=(event:Event)=>{const detail=(event as CustomEvent).detail;if(detail.editor===body&&detail.pageIndex===page.index&&detail.kind===kind){setInsert(detail.insert);setEditing(true);}};window.addEventListener('zipdrop:edit-region',open);return()=>window.removeEventListener('zipdrop:edit-region',open);},[body,page.index,kind]);
  let html='';
  try{const model=body.schema.nodeFromJSON({type:'doc',content:resolveFields(nodes,page.number,pages.length)});const holder=document.createElement('div');holder.append(DOMSerializer.fromSchema(body.schema).serializeFragment(model.content));html=holder.innerHTML;}catch{html='<p>Header/footer content is unavailable in this view.</p>';}
  const distance=sectionsFor(body)[section]?.[kind==='header'?'headerDistance':'footerDistance']||28;
  return <div data-page-region={kind} data-region-key={key} onDoubleClick={event=>{const box=event.currentTarget.getBoundingClientRect();if(event.clientY>=box.top&&event.clientY<=box.bottom){event.stopPropagation();setInsert(undefined);setEditing(true);}}} style={{position:'absolute',zIndex:editing?30:3,left:page.margins.left,right:page.margins.right,[kind==='header'?'top':'bottom']:distance,minHeight:20,maxHeight:editing?undefined:Math.max(20,page.margins[kind==='header'?'top':'bottom']-distance-8),overflow:editing?'visible':'hidden',fontSize:12,color:'var(--text-secondary)',pointerEvents:'auto',border:editing?'1px dashed var(--teal)':'1px solid transparent',background:editing?'white':undefined}}>
    {editing?<RegionEditor body={body} page={page} pages={pages} kind={kind} insert={insert} nodes={nodes} regionKey={key} onClose={()=>setEditing(false)}/>:<div title={`Double-click to edit ${kind}`} dangerouslySetInnerHTML={{__html:html||'<p style="opacity:.4">Double-click to add '+kind+'</p>'}}/>}
  </div>;
}
