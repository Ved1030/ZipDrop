"use client";

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState,useMemo, type CSSProperties } from "react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import type { Extensions, JSONContent } from "@tiptap/core";
import type { DocumentLayout, PageInfo, PaginatedEditorHandle, MeasuredPage } from "@/lib/editor/paginated-types";
import { editorExtensions } from "@/lib/editor/extensions";
import { measuredPagination, paginationKey, manualPageBreak, paginationSpaceKey } from "@/lib/editor/measured-pagination";
import { advancedLayout } from "@/lib/editor/advanced-pagination";
import type { NativeImport } from "@/lib/editor/docx/types";
import type { ImportNode } from "@/lib/editor/docx/types";
import PageRegion from './PageRegion';
import { noteReferences, sectionsFor, regionFor, regionVariant, updateContents } from '@/lib/editor/document-layout';
import { DOMSerializer } from '@tiptap/pm/model';

interface Props {
  collaborationExtensions?: Extensions;
  initialModel?: JSONContent;
  privateSource?: {original:ArrayBuffer|null; baseline:ImportNode|null; session:NativeImport|null};
  initialHtml?: string;
  docxBuffer?: ArrayBuffer | null;
  nativeImport?: NativeImport | null;
  loadKey?: number;
  zoom: number;
  spellCheck: boolean;
  layout: DocumentLayout;
  showPageBreaks: boolean;
  onEditorReady?: (editor: Editor | null) => void;
  onPagesChange?: (pages: PageInfo[]) => void;
  onActivePageChange?: (index: number) => void;
  onContentChange?: (html: string) => void;
  viewMode?:'single'|'multiple'|'reading';
  onViewModeChange?:(mode:'single'|'multiple'|'reading')=>void;
}

const PAGE_SIZES: Record<string, [number, number]> = {
  A3: [1123, 1587], A4: [794, 1123], A5: [559, 794], Letter: [816, 1056], Legal: [816, 1344],
};

function dimensions(layout: DocumentLayout): [number, number] {
  const [baseWidth, baseHeight] = layout.pageSize === "Custom"
    ? [layout.customWidth || 794, layout.customHeight || 1123]
    : PAGE_SIZES[layout.pageSize] || PAGE_SIZES.A4;
  return layout.orientation === "landscape" ? [baseHeight, baseWidth] : [baseWidth, baseHeight];
}

/** Keep imported and pasted markup inside the safe, document-only subset. */
export function sanitizeEditorHtml(raw: string): string {
  if (!raw) return "";
  if (typeof document === "undefined") {
    return raw
      .replace(/<\s*(script|iframe|object|embed|form)[^>]*>[\s\S]*?<\/\s*\1\s*>/gi, "")
      .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  }
  const holder = document.createElement("div");
  holder.innerHTML = raw;
  holder.querySelectorAll("script,iframe,object,embed,form,base,meta,link").forEach((node) => node.remove());
  holder.querySelectorAll<HTMLElement>("*").forEach((node) => {
    for (const attr of Array.from(node.attributes)) {
      const name = attr.name.toLowerCase();
      if (name.startsWith("on") || name === "srcdoc") { node.removeAttribute(attr.name); continue; }
      if (name === "href" || name === "src" || name === "poster") {
        const value = attr.value.trim();
        const allowed = name === "href"
          ? /^(https?:|mailto:)/i.test(value)
          : /^(https?:|blob:|data:image\/(?:png|gif|jpe?g|webp);base64,)/i.test(value);
        if (!allowed) node.removeAttribute(attr.name);
      }
    }
  });
  return holder.innerHTML;
}

const TipTapDocumentCanvas = forwardRef<PaginatedEditorHandle, Props>(function TipTapDocumentCanvas(
  { collaborationExtensions, initialModel, privateSource, initialHtml = "", docxBuffer = null, nativeImport = null, loadKey = 0, zoom, spellCheck, layout, showPageBreaks, onEditorReady, onPagesChange, onActivePageChange, onContentChange,viewMode='single',onViewModeChange },
  ref,
) {
  const hostRef = useRef<HTMLDivElement>(null);
  const latestHtmlRef = useRef(initialHtml);
  const measureFrameRef = useRef<number | null>(null);
  const mapRef = useRef<MeasuredPage[]>([]);
  const thumbnailRef=useRef<string[]>([]),viewPositions=useRef<Array<{top:number;left:number}>>([]),viewScaleRef=useRef(1),activeRef=useRef(0);
  const [viewportWidth,setViewportWidth]=useState(1000);
  const [mobileViewport,setMobileViewport]=useState(false);
  useEffect(()=>{const media=window.matchMedia('(max-width:1023px)');const update=()=>setMobileViewport(media.matches);update();media.addEventListener('change',update);return()=>media.removeEventListener('change',update);},[]);
  useEffect(()=>{const host=hostRef.current;if(!host)return;const observer=new ResizeObserver(()=>setViewportWidth(host.clientWidth));observer.observe(host);setViewportWidth(host.clientWidth);return()=>observer.disconnect();},[]);
  const [measuredPages,setMeasuredPages]=useState<MeasuredPage[]>([]);
  const [editorWidth, editorHeight] = dimensions(layout);
  const gap = 24;
  const scheduleMeasureRef = useRef<(currentEditor: Editor) => void>(() => undefined);
  const contentCallbackRef = useRef(onContentChange);
  const latestMeasureRef = useRef<(editor: Editor)=>void>(()=>undefined);
  const layoutGenerationRef=useRef(0);
  const restoredModelEditor=useRef<Editor|null>(null);
  contentCallbackRef.current = onContentChange;

  const editor = useEditor({
    extensions: [...editorExtensions.map(extension => collaborationExtensions && extension.name === 'starterKit'
      ? extension.configure({ undoRedo: false }) : extension), measuredPagination, manualPageBreak, ...(collaborationExtensions || [])],
    ...(collaborationExtensions ? {} : { content: sanitizeEditorHtml(initialHtml) || "<p></p>" }),
    immediatelyRender: false,
    editorProps: {
      attributes: { class: "zd-tiptap-document", spellcheck: String(spellCheck), autocomplete: "off", autocorrect: "off", autocapitalize: "off" },
      transformPastedHTML: (html) => sanitizeEditorHtml(html),
    },
    onCreate: ({ editor: created }) => onEditorReady?.(created),
    onUpdate: ({ editor: updated }) => {
      const state=updated.state.doc.attrs.layoutData;
      const html = (state?`<span data-zd-layout="${encodeURIComponent(JSON.stringify(state))}" style="display:none"></span>`:'')+updated.getHTML();
      latestHtmlRef.current = html;
      contentCallbackRef.current?.(html);
      scheduleMeasureRef.current(updated);
    },
  }, [collaborationExtensions]);

  const measurePages = useCallback((e: Editor) => {
    if (e.isDestroyed) return;
    const before = e.state.doc;
    const notes=noteReferences(e);
    let measured=advancedLayout(e,{width:editorWidth,height:editorHeight,margins:layout.margins,scale:zoom/100,gap});
    let previousReserves='';
    // Reassign references after body reflow, with a hard bound preventing cycles.
    for(let pass=0;pass<3&&notes.some(n=>n.kind==='footnote');pass++){
      const reserves:Record<number,number>={};
      for(const page of measured.pages){const here=notes.filter(n=>n.kind==='footnote'&&n.pos>=page.from&&n.pos<page.to);if(here.length){const box=document.createElement('div');box.style.cssText=`position:fixed;left:-100000px;visibility:hidden;width:${page.usableWidth}px;font-size:12px;line-height:17px;border-top:1px solid #888;`;for(const note of here){const p=document.createElement('p');p.style.margin='4px 0';p.textContent=`${note.number} ${note.text}`;box.append(p);}document.body.append(box);reserves[page.index]=Math.min((page.height-page.margins.top-page.margins.bottom)*.6,Math.ceil(box.getBoundingClientRect().height)+8);box.remove();}}
      const signature=JSON.stringify(reserves);if(signature===previousReserves)break;previousReserves=signature;
      measured=advancedLayout(e,{width:editorWidth,height:editorHeight,margins:layout.margins,scale:zoom/100,gap,noteReserves:reserves});
    }
    const {pages,spaces:gaps}=measured;
    const endnotes=notes.filter(n=>n.kind==='endnote');
    if(endnotes.length&&pages.length){
      const last=pages[pages.length-1],measure=document.createElement('div');measure.style.cssText=`position:fixed;left:-100000px;width:${last.usableWidth}px;font:12px/17px var(--font-sans),sans-serif;visibility:hidden;`;document.body.append(measure);
      let html='<strong>Endnotes</strong>',height=24;
      const append=()=>{const previous=pages[pages.length-1];if(!previous.noteHtml&&previous.contentHeight+height+12<=previous.usableHeight){previous.noteHtml=html;previous.noteOffset=previous.contentHeight+12;previous.html+=`<div style="margin-top:12px;font-size:12px;line-height:17px">${html}</div>`;previous.contentHeight+=height+12;}else pages.push({...last,index:pages.length,number:pages.length+1,top:previous.top+previous.height+gap,from:e.state.doc.content.size,to:e.state.doc.content.size,html,contentHeight:height,notePage:true,noteHtml:html,noteOffset:0,fragments:[]});html='';height=0;};
      for(const note of endnotes){const p=document.createElement('p');p.textContent=`${note.number}. ${note.text}`;p.style.margin='4px 0';measure.replaceChildren(p);const h=measure.getBoundingClientRect().height;if(height+h>last.usableHeight&&height>24)append();html+=p.outerHTML;height+=h;}
      if(height)append();measure.remove();
    }
    const generation=++layoutGenerationRef.current;
    const prev=paginationKey.getState(e.state)?.find()||[];
    if(prev.length!==gaps.length||prev.some((d,i)=>d.spec.key!==paginationSpaceKey(gaps[i])))
      e.view.dispatch(e.state.tr.setMeta(paginationKey,gaps).setMeta("addToHistory",false));
    mapRef.current=pages;setMeasuredPages(pages);
    (e.storage as unknown as {advancedDocumentLayout:{printPages:string[]}}).advancedDocumentLayout.printPages=pages.map(p=>p.html);
    e.view.dom.querySelectorAll<HTMLElement>('[data-document-field]').forEach(el=>{const pos=e.view.posAtDOM(el,0),page=pages.find(p=>p.from<=pos&&p.to>pos);el.textContent=el.dataset.documentField==='PAGE'?String(page?.number||1):el.dataset.documentField==='NUMPAGES'?String(pages.length):new Date().toLocaleDateString();});
    e.view.dom.querySelectorAll<HTMLElement>('[data-document-note]').forEach(el=>{const ref=notes.find(n=>n.id===el.dataset.documentNote);if(ref)el.textContent=String(ref.number);});
    const previews=pages.map((p,index)=>{
      const previewRegion=(kind:'header'|'footer')=>{try{const model=e.schema.nodeFromJSON({type:'doc',content:regionFor(e,p.sectionIndex||0,kind,regionVariant(e,p,pages))});const holder=document.createElement('div');holder.append(DOMSerializer.fromSchema(e.schema).serializeFragment(model.content));holder.querySelectorAll<HTMLElement>('[data-document-field]').forEach(el=>{el.textContent=el.dataset.documentField==='PAGE'?String(p.number):el.dataset.documentField==='NUMPAGES'?String(pages.length):new Date().toLocaleDateString();});return holder.innerHTML;}catch{return '';}};
      const s=sectionsFor(e)[p.sectionIndex||0],height=p.height*110/p.width;
      return {id:`page-${index}`,index,width:p.width,height:p.height,thumbnailWidth:110,thumbnailHeight:height,thumbnailHtml:`<div class="zd-measured-thumbnail" style="width:110px;height:${height}px;overflow:hidden;content-visibility:auto;contain-intrinsic-size:110px ${height}px"><div style="position:relative;width:${p.width}px;height:${p.height}px;box-sizing:border-box;transform:scale(${110/p.width});transform-origin:top left"><div style="position:absolute;top:${s?.headerDistance||28}px;left:${p.margins.left}px;right:${p.margins.right}px;font-size:12px">${previewRegion('header')}</div><div style="padding:${p.margins.top}px ${p.margins.right}px ${p.margins.bottom}px ${p.margins.left}px"><div class="zd-tiptap-document">${p.html}</div></div><div style="position:absolute;bottom:${s?.footerDistance||28}px;left:${p.margins.left}px;right:${p.margins.right}px;font-size:12px">${previewRegion('footer')}</div></div></div>`};
    });
    previews.forEach((preview,index)=>{const page=pages[index],refs=notes.filter(n=>n.kind==='footnote'&&n.pos>=page.from&&n.pos<page.to);if(!refs.length&&!/data-document-(field|note)/.test(page.html))return;const holder=document.createElement('div');holder.innerHTML=preview.thumbnailHtml;holder.querySelectorAll<HTMLElement>('[data-document-field]').forEach(el=>{el.textContent=el.dataset.documentField==='PAGE'?String(page.number):el.dataset.documentField==='NUMPAGES'?String(pages.length):new Date().toLocaleDateString();});holder.querySelectorAll<HTMLElement>('[data-document-note]').forEach(el=>{const note=notes.find(n=>n.id===el.dataset.documentNote);if(note)el.textContent=String(note.number);});if(refs.length){const footer=document.createElement('div');footer.style.cssText=`position:absolute;bottom:${page.margins.bottom}px;left:${page.margins.left}px;right:${page.margins.right}px;font-size:12px;line-height:17px;border-top:1px solid #888`;refs.forEach(n=>{const p=document.createElement('p');p.textContent=`${n.number}. ${n.text}`;footer.append(p);});holder.firstElementChild?.firstElementChild?.append(footer);}preview.thumbnailHtml=holder.innerHTML;});
    thumbnailRef.current=previews.map(p=>p.thumbnailHtml);onPagesChange?.(previews);
    hostRef.current?.setAttribute('data-layout-map',JSON.stringify(pages.map(page=>({...page,html:undefined,noteHtml:undefined}))));
    // Anonymous inline boxes around block widgets can contribute a browser-only
    // line box after paste. Reconcile actual painted positions in one bounded pass.
    requestAnimationFrame(()=>{
      if(e.isDestroyed||e.view.composing||generation!==layoutGenerationRef.current||e.state.doc!==before||viewMode!=='single')return;
      const card=hostRef.current?.querySelector<HTMLElement>('[data-page-card="0"]');if(!card)return;
      const origin=card.getBoundingClientRect().top,scale=zoom/100;
      let shifted=0,changed=false;
      const adjusted=gaps.map(space=>{
        if(space.targetTop===undefined)return space;
        const widget=e.view.dom.querySelector<HTMLElement>(`.zd-pagination-spacer[data-pagination-position="${space.pos}"]`);
        if(!widget)return space;
        let actual=(widget.getBoundingClientRect().bottom-origin)/scale;
        // A substituted font can paint above a short imported line-height.
        // Check block starts too, retaining their positive paragraph spacing.
        if(space.targetGlyph || space.kind!=="inline"){
          let pos=space.pos;
          while(pos<e.state.doc.content.size&&pos<space.pos+80&&!e.state.doc.textBetween(pos,pos+1).trim())pos++;
          const point=e.view.domAtPos(pos,1);
          if(point.node.nodeType!==3||point.offset>=(point.node as Text).length)return space;
          const range=document.createRange();range.setStart(point.node,point.offset);range.setEnd(point.node,point.offset+1);
          if(space.glyphEnd){const end=e.view.domAtPos(space.glyphEnd,-1);range.setEnd(end.node,end.offset);}
          const rectangles=Array.from(range.getClientRects()).filter(r=>r.width>0&&r.height>0);
          if(!rectangles.length)return space;
          const glyphTop=(Math.min(...rectangles.map(r=>r.top))-origin)/scale;
          actual=space.targetGlyph ? glyphTop : Math.min(actual,glyphTop);
        }
        const delta=Math.round((space.targetTop-actual-shifted)*64)/64;
        if(Math.abs(delta)<.125)return space;
        const height=Math.max(0,space.height+delta);shifted+=height-space.height;changed=true;
        return {...space,height};
      });
      if(changed)e.view.dispatch(e.state.tr.setMeta(paginationKey,adjusted).setMeta('addToHistory',false));
      updateContents(e,pages,true);
    });
  },[editorHeight,editorWidth,layout.margins,zoom,onPagesChange,viewMode]);
  latestMeasureRef.current = measurePages;

  const scheduleMeasure = useCallback((currentEditor: Editor) => {
    if (measureFrameRef.current !== null) window.clearTimeout(measureFrameRef.current);
    const flush=()=>{if(currentEditor.isDestroyed)return;if(currentEditor.view.composing){measureFrameRef.current=window.setTimeout(flush,80);return;}measureFrameRef.current=null;latestMeasureRef.current(currentEditor);};
    measureFrameRef.current = window.setTimeout(flush, 80);
  }, []);
  scheduleMeasureRef.current = scheduleMeasure;

  useEffect(() => {
    if (!editor) return;
    onEditorReady?.(editor);
    scheduleMeasure(editor);
    return () => onEditorReady?.(null);
  }, [editor, onEditorReady, scheduleMeasure]);

  useEffect(() => {
    if (!editor) return;
    editor.setOptions({ editorProps: { ...editor.options.editorProps, attributes: { ...editor.options.editorProps.attributes, spellcheck: String(spellCheck) } } });
    scheduleMeasure(editor);
  }, [editor, scheduleMeasure, spellCheck]);

  useEffect(() => { if (editor) scheduleMeasure(editor); }, [editor, editorHeight, editorWidth, layout, zoom, scheduleMeasure,viewMode]);

  useEffect(() => {
    if (!editor || collaborationExtensions) return;
    let cancelled = false;
    // Tiptap node views can synchronously flush React updates. Run imports
    // after the current React commit, and discard work for superseded editors.
    queueMicrotask(() => {
    if (cancelled || editor.isDestroyed) return;
    if(initialModel){
      if(restoredModelEditor.current===editor)return;
      const model=editor.schema.nodeFromJSON(initialModel);model.check();
      editor.chain().setMeta('addToHistory',false).setContent(model.toJSON(),{emitUpdate:false}).run();
      let tr=editor.state.tr;
      for(const [key,value] of Object.entries(model.attrs))tr=tr.setDocAttribute(key,value);
      editor.view.dispatch(tr.setMeta('addToHistory',false));
      if(privateSource)Object.assign((editor.storage as unknown as {nativeImportAttributes:object}).nativeImportAttributes,privateSource);
      restoredModelEditor.current=editor;
      latestHtmlRef.current=editor.getHTML();scheduleMeasureRef.current(editor);return;
    }
    if (nativeImport) {
      const model=editor.schema.nodeFromJSON(nativeImport.document);model.check();
      editor.commands.setContent(model.toJSON(),{emitUpdate:false});
      // setContent replaces the root's content, not its attributes.
      editor.view.dispatch(editor.state.tr.setDocAttribute("importMetadata",nativeImport.document.attrs?.importMetadata||null).setMeta("addToHistory",false));
      const storage=editor.storage as unknown as {nativeImportAttributes:{session:NativeImport;original:ArrayBuffer|null;baseline:unknown}};
      storage.nativeImportAttributes.session=nativeImport;storage.nativeImportAttributes.original=docxBuffer;
      storage.nativeImportAttributes.baseline=editor.getJSON();
      latestHtmlRef.current=editor.getHTML();contentCallbackRef.current?.(latestHtmlRef.current);
      scheduleMeasureRef.current(editor);return;
    }
    if (docxBuffer) {
      const loadDocx = async () => {
        const scratch = document.createElement("div");
        const styles = document.createElement("div");
        scratch.setAttribute("aria-hidden", "true");
        scratch.style.cssText = "position:fixed;left:-100000px;top:0;width:794px;visibility:hidden;pointer-events:none;";
        styles.style.display = "none";
        document.body.append(scratch, styles);
        try {
          const preview = await import("docx-preview");
          await preview.renderAsync(docxBuffer, scratch, styles, { className: "docx", inWrapper: true, breakPages: true, renderHeaders: true, renderFooters: true, renderFootnotes: true, experimental: true });
          if (cancelled) return;
          const wrapper = scratch.querySelector(".docx-wrapper") || scratch;
          editor.commands.setContent(sanitizeEditorHtml(wrapper.innerHTML) || "<p></p>", { emitUpdate: false });
          latestHtmlRef.current = editor.getHTML();
          contentCallbackRef.current?.(latestHtmlRef.current);
          scheduleMeasureRef.current(editor);
        } catch (error) {
          if (cancelled || editor.isDestroyed) return;
          console.error("[editor] TipTap DOCX import failed:", error);
          editor.commands.setContent("<p>Unable to import this document.</p>", { emitUpdate: false });
        } finally { scratch.remove(); styles.remove(); }
      };
      void loadDocx();
      return;
    }
    if (loadKey > 0 || initialHtml) {
      const saved=document.createElement('div');saved.innerHTML=initialHtml;
      const encoded=saved.querySelector<HTMLElement>('[data-zd-layout]')?.dataset.zdLayout;
      editor.commands.setContent(sanitizeEditorHtml(initialHtml) || "<p></p>", { emitUpdate: false });
      if(encoded){try{const state=JSON.parse(decodeURIComponent(encoded));if(state&&typeof state==='object')editor.view.dispatch(editor.state.tr.setDocAttribute('layoutData',state).setMeta('addToHistory',false));}catch{/* Ignore invalid recovery metadata, retaining visible content. */}}
      latestHtmlRef.current = editor.getHTML();
      contentCallbackRef.current?.(latestHtmlRef.current);
      scheduleMeasureRef.current(editor);
    }
    });
    return () => { cancelled = true; };
  }, [collaborationExtensions, docxBuffer, editor, initialHtml, initialModel, privateSource, loadKey, nativeImport]);

  useEffect(() => {
    if (!editor) return;
    let alive=true;
    void document.fonts.ready.then(()=>{if(alive)scheduleMeasureRef.current(editor);});
    const resized=()=>scheduleMeasureRef.current(editor);
    window.addEventListener('resize',resized);
    document.fonts.addEventListener('loadingdone',resized);
    window.addEventListener('zipdrop:editor-fonts-loaded',resized);
    return()=>{alive=false;window.removeEventListener('resize',resized);document.fonts.removeEventListener('loadingdone',resized);window.removeEventListener('zipdrop:editor-fonts-loaded',resized);};
  },[editor]);

  useEffect(() => () => { if (measureFrameRef.current !== null) window.clearTimeout(measureFrameRef.current); }, []);

  useImperativeHandle(ref, () => ({
    getHTML: () => editor?.getHTML() || latestHtmlRef.current,
    setHTML: (html: string) => { editor?.commands.setContent(sanitizeEditorHtml(html) || "<p></p>"); latestHtmlRef.current = editor?.getHTML() || html; if (editor) scheduleMeasure(editor); },
    focus: (position?: "start" | "end") => { if (editor) editor.commands.focus(position || "start"); },
    scrollToPage: (index: number) => { const page=mapRef.current[index];if(page){activeRef.current=index;onActivePageChange?.(index);hostRef.current?.scrollTo({top:(viewMode==='single'?page.top*zoom/100:(viewPositions.current[index]?.top||0)*viewScaleRef.current),behavior:"instant"});} },
    exec: () => false, queryState: () => false,
    insertPageBreak: () => { editor?.chain().focus().insertContent({type:'manualPageBreak'}).run(); },
    requestReflow: () => { if (editor) scheduleMeasure(editor); },
    setSpellCheck: (on: boolean) => { if (editor) editor.setOptions({ editorProps: { ...editor.options.editorProps, attributes: { ...editor.options.editorProps.attributes, spellcheck: String(on) } } }); },
    getActiveArticle: () => hostRef.current, getSelectionStyles: () => editor ? editor.getAttributes("textStyle") : {}, getSelectionBlock: () => null,
    selectAll: () => { editor?.commands.selectAll(); }, focusEnd: () => { editor?.commands.focus("end"); },
  }), [editor, zoom, scheduleMeasure,viewMode,onActivePageChange]);

  const scale=zoom/100;
  const pages=useMemo(()=>measuredPages.length?measuredPages:[{top:0,height:editorHeight,width:editorWidth,html:""}],[editorWidth,editorHeight,measuredPages]);
  const canvasWidth=Math.max(editorWidth,...pages.map(p=>p.width));
  const total=pages[pages.length-1].top+pages[pages.length-1].height;
  const firstSection=editor?sectionsFor(editor)[0]:undefined;
  const bodyWidth=firstSection?.width||editorWidth,bodyMargins=firstSection?.margins||layout.margins;
  const notes=editor?noteReferences(editor):[];
  const presentation=viewMode!=='single',columns=(viewMode==='multiple'||viewMode==='reading')&&viewportWidth>=760?2:1;
  const previewScale=scale*Math.min(1,Math.max(150,viewportWidth-32)/(canvasWidth*columns+gap*(columns-1)));
  const previewWidth=canvasWidth*columns+gap*(columns-1);let previewHeight=0;
  const positions=pages.map((p,i)=>{if(i%columns===0){const top=previewHeight;previewHeight+=Math.max(...pages.slice(i,i+columns).map(x=>x.height))+gap;return {top,left:(canvasWidth-p.width)/2};}return {top:previewHeight-Math.max(...pages.slice(i-i%columns,i-i%columns+columns).map(x=>x.height))-gap,left:(i%columns)*(canvasWidth+gap)+(canvasWidth-p.width)/2};});
  viewPositions.current=positions;viewScaleRef.current=previewScale;
  const previousView=useRef({mode:viewMode,scale:presentation?previewScale:scale,columns});
  useEffect(()=>{const host=hostRef.current;if(!host)return;const nextScale=presentation?previewScale:scale,previous=previousView.current;previousView.current={mode:viewMode,scale:nextScale,columns};const frame=requestAnimationFrame(()=>{if(previous.mode!==viewMode||previous.columns!==columns){const index=Math.min(activeRef.current,pages.length-1);host.scrollTo({top:(presentation?viewPositions.current[index]?.top||0:pages[index]?.top||0)*nextScale,behavior:'instant'});}else if(previous.scale!==nextScale){host.scrollTop=Math.max(0,(host.scrollTop+host.clientHeight/2)*nextScale/previous.scale-host.clientHeight/2);}});return()=>cancelAnimationFrame(frame);},[viewMode,zoom,previewScale,presentation,scale,pages,columns]);
  return <div id="editor-canvas" data-horizontal-pan={mobileViewport&&canvasWidth*scale>viewportWidth-24?'true':'false'} data-view-mode={viewMode} data-view-scale={presentation?previewScale:scale} data-view-layout-map={presentation?JSON.stringify(mapRef.current.map((p,i)=>({...p,html:undefined,noteHtml:undefined,top:positions[i]?.top||0}))):undefined} data-show-page-breaks={showPageBreaks} data-zoom={zoom} ref={hostRef} onPointerDown={event=>{if(presentation||!editor||event.button!==0||(event.target as HTMLElement).closest('.tiptap,[data-page-region],button,input,select,a'))return;const card=Array.from(hostRef.current?.querySelectorAll<HTMLElement>('[data-page-card]')||[]).find(node=>{const box=node.getBoundingClientRect();return event.clientX>=box.left&&event.clientX<=box.right&&event.clientY>=box.top&&event.clientY<=box.bottom;});const page=card?mapRef.current[Number(card.dataset.pageCard)]:undefined;if(!page)return;const box=card!.getBoundingClientRect();if(event.clientY<box.top+page.margins.top*scale||event.clientY>box.bottom-page.margins.bottom*scale)return;event.preventDefault();const at=editor.view.posAtCoords({left:event.clientX,top:event.clientY})?.pos;editor.chain().focus().setTextSelection(Math.min(Math.max(1,at??Math.max(page.from+1,page.to-1)),editor.state.doc.content.size-1)).run();}} onClick={event=>{const link=(event.target as HTMLElement).closest<HTMLElement>('[data-heading-position]');if(link&&editor){event.preventDefault();const pos=Number(link.dataset.headingPosition);if(presentation){const index=mapRef.current.findIndex(p=>p.from<=pos&&p.to>pos);if(index>=0){activeRef.current=index;hostRef.current?.scrollTo({top:positions[index].top*previewScale,behavior:'smooth'});onActivePageChange?.(index);}}else editor.chain().focus().setTextSelection(pos+1).scrollIntoView().run();}}} onLoadCapture={()=>{if(editor)scheduleMeasure(editor);}} onScroll={event=>{
    let active=0,last=-1;const visual=presentation?positions:pages;visual.forEach((p,i)=>{if(p.top<=event.currentTarget.scrollTop/(presentation?previewScale:scale)+100&&p.top!==last){active=i;last=p.top;}});if(presentation&&positions[activeRef.current]?.top===positions[active]?.top)active=activeRef.current;activeRef.current=active;onActivePageChange?.(active);
  }} style={{flex:1,minWidth:0,overflow:"auto",overflowAnchor:'none',padding:"24px 16px 64px",position:'relative',background:showPageBreaks?undefined:'white'}}>
    {presentation&&<><p className="zd-view-hint">{viewMode==='reading'?'Reading view':'Side-by-side view'} · Double-click a page to edit</p><div className="zd-presentation-pages" style={{position:'relative',width:previewWidth*previewScale,height:previewHeight*previewScale,margin:'0 auto'}}>{mapRef.current.map((p,i)=><article key={i} data-view-page={i} aria-label={`Page ${i+1} preview`} className="zd-page-presentation" onClick={()=>{activeRef.current=i;onActivePageChange?.(i);}} onDoubleClick={()=>{onViewModeChange?.('single');requestAnimationFrame(()=>{editor?.commands.focus();editor?.commands.setTextSelection(Math.min((p.from||0)+1,editor.state.doc.content.size));hostRef.current?.scrollTo({top:p.top*scale,behavior:'instant'});});}} style={{position:'absolute',top:positions[i].top*previewScale,left:positions[i].left*previewScale,width:p.width,height:p.height,transform:`scale(${previewScale})`,transformOrigin:'top left',background:'white',border:showPageBreaks?'1px solid var(--border)':'1px solid transparent',boxShadow:showPageBreaks?'0 1px 5px #1b334818':'none'}} dangerouslySetInnerHTML={{__html:thumbnailRef.current[i]||''}}/>)}</div></>}
    <div aria-hidden={presentation||undefined} style={{width:presentation?0:canvasWidth*scale,height:presentation?0:total*scale,margin:"0 auto",position:presentation?'absolute':"relative",overflow:presentation?'hidden':mobileViewport?'clip':undefined,visibility:presentation?'hidden':undefined}}>
      <div style={{width:canvasWidth,position:"relative",transform:`scale(${scale})`,transformOrigin:"top left"}}>
      {pages.map((p,i)=><div key={i} data-page-card={i} style={{position:"absolute",top:p.top,left:(canvasWidth-p.width)/2,width:p.width,height:p.height,background:"white",border:showPageBreaks?"1px solid var(--border)":'1px solid transparent',pointerEvents:"none"}}/>)}
      {editor&&mapRef.current.map(page=><div key={`regions-${page.index}`} style={{position:'absolute',top:page.top,left:(canvasWidth-page.width)/2,width:page.width,height:page.height,pointerEvents:'none'}}><PageRegion body={editor} page={page} pages={mapRef.current} kind="header"/><PageRegion body={editor} page={page} pages={mapRef.current} kind="footer"/>
        {notes.some(n=>n.kind==='footnote'&&n.pos>=page.from&&n.pos<page.to)&&<div data-page-footnotes={page.index} style={{position:'absolute',bottom:page.margins.bottom,left:page.margins.left,right:page.margins.right,borderTop:'1px solid #888',fontSize:12,lineHeight:'17px',pointerEvents:'auto',background:'white'}}>{notes.filter(n=>n.kind==='footnote'&&n.pos>=page.from&&n.pos<page.to).map(n=><p key={n.id} style={{margin:'4px 0'}}><sup>{n.number}</sup> {n.text}</p>)}</div>}
      </div>)}
      <EditorContent editor={editor} className="zd-measured-flow" data-page-breaks={showPageBreaks} style={{position:"relative",left:(canvasWidth-bodyWidth)/2,width:bodyWidth,'--stage01a-content-height':`${Math.max(40,editorHeight-bodyMargins.top-bodyMargins.bottom)}px`,padding:`${bodyMargins.top}px ${bodyMargins.right}px ${bodyMargins.bottom}px ${bodyMargins.left}px`,boxSizing:"border-box"} as CSSProperties}/>
      {mapRef.current.map((page,index)=>{
        const next=mapRef.current[index+1];
        if(!next||!page.fragments?.some(f=>f.kind==='table-cell-line')||!next.fragments?.some(f=>f.kind==='table-cell-line'))return null;
        const bottom=page.margins.bottom,top=next.margins.top;
        return <div key={`cell-margin-${index}`} aria-hidden="true" className="zd-page-gap-mask" style={{position:'absolute',zIndex:2,pointerEvents:'none',left:(canvasWidth-page.width)/2+1,top:page.top+page.height-bottom,width:page.width-2,height:bottom+gap+top,background:`linear-gradient(to bottom,white 0px,white ${bottom-1}px,var(--border) ${bottom-1}px,var(--border) ${bottom}px,var(--editor-workspace) ${bottom}px,var(--editor-workspace) ${bottom+gap}px,var(--border) ${bottom+gap}px,var(--border) ${bottom+gap+1}px,white ${bottom+gap+1}px,white 100%)`}}/>;
      })}
      {mapRef.current.filter(p=>p.noteHtml).map(p=><div key={`endnotes-${p.index}`} data-document-endnotes style={{position:'absolute',top:p.top+p.margins.top+(p.noteOffset||0),left:(canvasWidth-p.width)/2+p.margins.left,width:p.usableWidth,fontSize:12,lineHeight:'17px'}} dangerouslySetInnerHTML={{__html:p.noteHtml!}}/>)}
      </div>
    </div>
  </div>;
});

export default TipTapDocumentCanvas;
