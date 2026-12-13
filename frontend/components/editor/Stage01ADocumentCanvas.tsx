"use client";

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState, type CSSProperties } from "react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import type { DocumentLayout, PageInfo, PaginatedEditorHandle, MeasuredPage } from "@/lib/editor/paginated-types";
import { editorExtensions } from "@/lib/editor/extensions";
import { measuredPagination, paginationKey, manualPageBreak } from "@/lib/editor/measured-pagination";

interface Props {
  initialHtml?: string;
  docxBuffer?: ArrayBuffer | null;
  nativeImport?: import("@/lib/editor/docx/types").NativeImport | null;
  loadKey?: number;
  zoom: number;
  spellCheck: boolean;
  layout: DocumentLayout;
  showPageBreaks: boolean;
  onEditorReady?: (editor: Editor | null) => void;
  onPagesChange?: (pages: PageInfo[]) => void;
  onActivePageChange?: (index: number) => void;
  onContentChange?: (html: string) => void;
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
  { initialHtml = "", docxBuffer = null, loadKey = 0, zoom, spellCheck, layout, showPageBreaks, onEditorReady, onPagesChange, onActivePageChange, onContentChange },
  ref,
) {
  const hostRef = useRef<HTMLDivElement>(null);
  const latestHtmlRef = useRef(initialHtml);
  const measureFrameRef = useRef<number | null>(null);
  const mapRef = useRef<MeasuredPage[]>([]);
  const [, refreshLayout] = useState(0);
  const [editorWidth, editorHeight] = dimensions(layout);
  const gap = 24;
  const scheduleMeasureRef = useRef<(currentEditor: Editor) => void>(() => undefined);
  const contentCallbackRef = useRef(onContentChange);
  const latestMeasureRef = useRef<(editor: Editor)=>void>(()=>undefined);
  contentCallbackRef.current = onContentChange;

  const editor = useEditor({
    extensions: [...editorExtensions, measuredPagination, manualPageBreak],
    content: sanitizeEditorHtml(initialHtml) || "<p></p>",
    immediatelyRender: false,
    editorProps: {
      attributes: { class: "zd-tiptap-document", spellcheck: String(spellCheck), autocomplete: "off", autocorrect: "off", autocapitalize: "off" },
      transformPastedHTML: (html) => sanitizeEditorHtml(html),
    },
    onCreate: ({ editor: created }) => onEditorReady?.(created),
    onUpdate: ({ editor: updated }) => {
      const html = updated.getHTML();
      latestHtmlRef.current = html;
      contentCallbackRef.current?.(html);
      scheduleMeasureRef.current(updated);
    },
  });

  const measurePages = useCallback((e: Editor) => {
    if (e.isDestroyed) return;
    const started = performance.now();
    const before = e.state.doc;
    const usable = Math.max(40, editorHeight-layout.margins.top-layout.margins.bottom);
    const gaps: Array<{pos:number;height:number}> = [];
    const pages: MeasuredPage[] = [];
    let used=0, top=0, html="", from=0, to=0, pendingBreak=false;
    const finish = () => {
      pages.push({index:pages.length,number:pages.length+1,top,width:editorWidth,height:Math.max(editorHeight,used+layout.margins.top+layout.margins.bottom),contentHeight:used,usableWidth:editorWidth-layout.margins.left-layout.margins.right,usableHeight:usable,margins:{...layout.margins},from,to,html,oversized:used>usable});
      top+=pages[pages.length-1].height+gap;used=0;html="";
    };
    e.state.doc.forEach((node,pos)=>{
      const el=e.view.nodeDOM(pos) as HTMLElement;
      if(!el?.getBoundingClientRect)return;
      const cs=getComputedStyle(el);
      const h=Math.round(el.getBoundingClientRect().height/(zoom/100)*64)/64+Math.round(parseFloat(cs.marginTop||"0")*64)/64+Math.round(parseFloat(cs.marginBottom||"0")*64)/64;
      if(el.matches("hr[data-page-break],hr[data-section-break]")) { pendingBreak=true;to=pos+node.nodeSize;return; }
      if(used>0 && (used+h>usable || pendingBreak)){
        gaps.push({pos,height:Math.max(0,usable-used)+layout.margins.bottom+gap+layout.margins.top});
        finish();from=pos;
      }
      pendingBreak=false;to=pos+node.nodeSize;
      used+=h;html+=el.outerHTML;
    });
    finish();
    const prev=paginationKey.getState(e.state)?.find()||[];
    if(prev.length!==gaps.length||prev.some((d,i)=>d.spec.key!==`gap-${gaps[i].pos}-${gaps[i].height}`))
      e.view.dispatch(e.state.tr.setMeta(paginationKey,gaps).setMeta("addToHistory",false));
    mapRef.current=pages;refreshLayout(value=>value+1);
    onPagesChange?.(pages.map((p,index)=>({id:`page-${index}`,index,width:editorWidth,height:p.height,thumbnailWidth:110,thumbnailHeight:p.height*110/editorWidth,thumbnailHtml:`<div class="zd-measured-thumbnail" style="width:110px;height:${p.height*110/editorWidth}px;overflow:hidden;content-visibility:auto;contain-intrinsic-size:110px ${p.height*110/editorWidth}px"><div style="width:${editorWidth}px;padding:${layout.margins.top}px ${layout.margins.right}px ${layout.margins.bottom}px ${layout.margins.left}px;box-sizing:border-box;transform:scale(${110/editorWidth});transform-origin:top left"><div class="zd-tiptap-document">${p.html}</div></div></div>`})));
    hostRef.current?.setAttribute('data-layout-map',JSON.stringify(pages.map(page=>({...page,html:undefined}))));
    hostRef.current?.setAttribute('data-layout-ms',String(performance.now()-started));
    hostRef.current?.setAttribute('data-model-unchanged',String(before.eq(e.state.doc)));
  },[editorHeight,editorWidth,layout.margins,zoom,onPagesChange]);
  latestMeasureRef.current = measurePages;

  const scheduleMeasure = useCallback((currentEditor: Editor) => {
    if (measureFrameRef.current !== null) return;
    measureFrameRef.current = window.setTimeout(() => { measureFrameRef.current = null; latestMeasureRef.current(currentEditor); }, 80);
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

  useEffect(() => { if (editor) scheduleMeasure(editor); }, [editor, editorHeight, editorWidth, layout, scheduleMeasure]);

  useEffect(() => {
    if (!editor) return;
    if (docxBuffer) {
      let cancelled = false;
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
          console.error("[editor] TipTap DOCX import failed:", error);
          editor.commands.setContent("<p>Unable to import this document.</p>", { emitUpdate: false });
        } finally { scratch.remove(); styles.remove(); }
      };
      void loadDocx();
      return () => { cancelled = true; };
    }
    if (loadKey > 0 || initialHtml) {
      editor.commands.setContent(sanitizeEditorHtml(initialHtml) || "<p></p>", { emitUpdate: false });
      latestHtmlRef.current = editor.getHTML();
      contentCallbackRef.current?.(latestHtmlRef.current);
      scheduleMeasureRef.current(editor);
    }
  }, [docxBuffer, editor, initialHtml, loadKey]);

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
    scrollToPage: (index: number) => { const page=mapRef.current[index]; if(page)hostRef.current?.scrollTo({top:page.top*zoom/100,behavior:"instant"}); },
    exec: () => false, queryState: () => false,
    insertPageBreak: () => { editor?.chain().focus().insertContent({type:'manualPageBreak'}).run(); },
    requestReflow: () => { if (editor) scheduleMeasure(editor); },
    setSpellCheck: (on: boolean) => { if (editor) editor.setOptions({ editorProps: { ...editor.options.editorProps, attributes: { ...editor.options.editorProps.attributes, spellcheck: String(on) } } }); },
    getActiveArticle: () => hostRef.current, getSelectionStyles: () => editor ? editor.getAttributes("textStyle") : {}, getSelectionBlock: () => null,
    selectAll: () => { editor?.commands.selectAll(); }, focusEnd: () => { editor?.commands.focus("end"); },
  }), [editor, zoom, scheduleMeasure]);

  const scale=zoom/100;
  const pages=mapRef.current.length?mapRef.current:[{top:0,height:editorHeight,html:""}];
  const total=pages[pages.length-1].top+pages[pages.length-1].height;
  return <div id="editor-canvas" ref={hostRef} onLoadCapture={()=>{if(editor)scheduleMeasure(editor);}} onScroll={event=>{
    let active=0;pages.forEach((p,i)=>{if(p.top<=event.currentTarget.scrollTop/scale+100)active=i;});onActivePageChange?.(active);
  }} style={{flex:1,minWidth:0,overflow:"auto",overflowAnchor:'none',padding:"24px 16px 64px"}}>
    <div style={{width:editorWidth*scale,height:total*scale,margin:"0 auto",position:"relative"}}>
      <div style={{width:editorWidth,position:"relative",transform:`scale(${scale})`,transformOrigin:"top left"}}>
      {pages.map((p,i)=><div key={i} data-page-card={i} style={{position:"absolute",top:p.top,width:editorWidth,height:p.height,background:"white",border:"1px solid var(--border)",pointerEvents:"none"}}/>)}
      <EditorContent editor={editor} className="zd-measured-flow" data-page-breaks={showPageBreaks} style={{position:"relative",width:editorWidth,'--stage01a-content-height':`${Math.max(40,editorHeight-layout.margins.top-layout.margins.bottom)}px`,padding:`${layout.margins.top}px ${layout.margins.right}px ${layout.margins.bottom}px ${layout.margins.left}px`,boxSizing:"border-box"} as CSSProperties}/>
      </div>
    </div>
  </div>;
});

export default TipTapDocumentCanvas;
