"use client";

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import type { DocumentLayout, PageInfo, PaginatedEditorHandle } from "@/lib/editor/paginated-types";
import { editorExtensions } from "@/lib/editor/extensions";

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
  const [pageCount, setPageCount] = useState(1);
  const [editorWidth, editorHeight] = dimensions(layout);
  const gap = 24;
  const contentWidth = Math.max(160, editorWidth - layout.margins.left - layout.margins.right);
  const scheduleMeasureRef = useRef<(currentEditor: Editor) => void>(() => undefined);

  const editor = useEditor({
    extensions: editorExtensions,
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
      onContentChange?.(html);
      scheduleMeasureRef.current(updated);
    },
    onSelectionUpdate: ({ editor: selected }) => scheduleMeasureRef.current(selected),
  });

  const publishPages = useCallback((count: number, currentEditor: Editor) => {
    const html = currentEditor.getHTML();
    onPagesChange?.(Array.from({ length: count }, (_, index) => ({
      id: `page-${index}`, index, width: editorWidth, height: editorHeight, thumbnailWidth: 110,
      thumbnailHeight: Math.round((editorHeight / editorWidth) * 110),
      thumbnailHtml: `<div class="zd-thumb-viewport" style="position:relative;width:110px;height:155px;overflow:hidden;background:#fff"><div class="zd-page zd-tiptap-page" style="transform:scale(${110 / editorWidth});transform-origin:top left;width:${editorWidth}px;min-height:${editorHeight}px;padding:${layout.margins.top}px ${layout.margins.right}px ${layout.margins.bottom}px ${layout.margins.left}px;box-sizing:border-box;background:#fff">${html}</div></div>`,
    })));
  }, [editorHeight, editorWidth, layout.margins.bottom, layout.margins.left, layout.margins.right, layout.margins.top, onPagesChange]);

  const measurePages = useCallback((currentEditor: Editor) => {
    if (typeof document === "undefined") return;
    const measure = document.createElement("div");
    measure.className = "zd-tiptap-measure zd-tiptap-document";
    measure.innerHTML = currentEditor.getHTML();
    measure.style.cssText = `position:fixed;left:-100000px;top:0;visibility:hidden;pointer-events:none;width:${contentWidth}px;padding:${layout.margins.top}px ${layout.margins.right}px ${layout.margins.bottom}px ${layout.margins.left}px;box-sizing:border-box;line-height:inherit;`;
    document.body.appendChild(measure);
    const explicitBreaks = measure.querySelectorAll("hr[data-page-break], hr[data-section-break]").length + 1;
    const measuredPages = Math.max(1, explicitBreaks, Math.ceil(measure.scrollHeight / editorHeight));
    measure.remove();
    setPageCount((previous) => previous === measuredPages ? previous : measuredPages);
    publishPages(measuredPages, currentEditor);
  }, [contentWidth, editorHeight, layout.margins.bottom, layout.margins.left, layout.margins.right, layout.margins.top, publishPages]);

  const scheduleMeasure = useCallback((currentEditor: Editor) => {
    if (measureFrameRef.current !== null) return;
    measureFrameRef.current = window.setTimeout(() => { measureFrameRef.current = null; measurePages(currentEditor); }, 400);
  }, [measurePages]);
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
          onContentChange?.(latestHtmlRef.current);
          scheduleMeasure(editor);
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
      onContentChange?.(latestHtmlRef.current);
      scheduleMeasure(editor);
    }
  }, [docxBuffer, editor, initialHtml, loadKey, onContentChange, scheduleMeasure]);

  useEffect(() => () => { if (measureFrameRef.current !== null) window.clearTimeout(measureFrameRef.current); }, []);

  useImperativeHandle(ref, () => ({
    getHTML: () => editor?.getHTML() || latestHtmlRef.current,
    setHTML: (html: string) => { editor?.commands.setContent(sanitizeEditorHtml(html) || "<p></p>"); latestHtmlRef.current = editor?.getHTML() || html; if (editor) scheduleMeasure(editor); },
    focus: (position?: "start" | "end") => { if (editor) editor.commands.focus(position || "start"); },
    scrollToPage: (index: number) => { hostRef.current?.scrollTo({ left: Math.max(0, index) * (editorWidth + gap), behavior: "smooth" }); onActivePageChange?.(Math.max(0, Math.min(index, pageCount - 1))); },
    exec: () => false, queryState: () => false,
    insertPageBreak: () => { editor?.chain().focus().insertContent("<hr data-page-break=\"true\" />").run(); },
    requestReflow: () => { if (editor) scheduleMeasure(editor); },
    setSpellCheck: (on: boolean) => { if (editor) editor.setOptions({ editorProps: { ...editor.options.editorProps, attributes: { ...editor.options.editorProps.attributes, spellcheck: String(on) } } }); },
    getActiveArticle: () => hostRef.current, getSelectionStyles: () => editor ? editor.getAttributes("textStyle") : {}, getSelectionBlock: () => null,
    selectAll: () => { editor?.commands.selectAll(); }, focusEnd: () => { editor?.commands.focus("end"); },
  }), [editor, editorWidth, onActivePageChange, pageCount, scheduleMeasure]);

  const totalWidth = Math.max(editorWidth, pageCount * editorWidth + (pageCount - 1) * gap);
  return (
    <div id="editor-canvas" ref={hostRef} className="zd-canvas zd-tiptap-canvas" onScroll={(event) => { const index = Math.round(event.currentTarget.scrollLeft / (editorWidth + gap)); onActivePageChange?.(Math.max(0, Math.min(index, pageCount - 1))); }} style={{ flex: 1, minWidth: 0, overflow: "auto", background: "var(--editor-workspace)", padding: "24px 0 64px", position: "relative" }}>
      <div className="zd-page-strip" style={{ position: "relative", width: totalWidth, minHeight: editorHeight, margin: "0 auto" }}>
        {Array.from({ length: pageCount }, (_, index) => <div key={`page-bg-${index}`} className="zd-page-background" style={{ width: editorWidth, height: editorHeight, left: index * (editorWidth + gap), position: "absolute", top: 0, background: "#fff", border: "1px solid var(--border)", boxShadow: "0 1px 3px rgba(var(--text-primary-rgb),.10), 0 8px 24px rgba(var(--text-primary-rgb),.08)", transform: `scale(${zoom / 100})`, transformOrigin: "top left", pointerEvents: "none" }} />)}
        <EditorContent editor={editor} className={showPageBreaks ? "zd-editor-flow" : "zd-editor-flow zd-hide-page-breaks"} style={{ position: "relative", zIndex: 1, width: totalWidth, height: editorHeight, minHeight: editorHeight, padding: `${layout.margins.top}px ${layout.margins.right}px ${layout.margins.bottom}px ${layout.margins.left}px`, boxSizing: "border-box", columnCount: Math.max(1, pageCount * layout.columns), columnGap: gap, columnFill: "auto", columnWidth: `${Math.max(120, contentWidth / layout.columns)}px`, transform: `scale(${zoom / 100})`, transformOrigin: "top left", background: "transparent" }} />
        {Array.from({ length: pageCount }, (_, index) => <div key={`page-overlay-${index}`} className="zd-page-overlay" style={{ width: editorWidth, height: editorHeight, left: index * (editorWidth + gap), position: "absolute", top: 0, zIndex: 2, transform: `scale(${zoom / 100})`, transformOrigin: "top left", pointerEvents: "none" }}>
          {(index === 0 ? layout.firstPageHeaderText || layout.headerText : layout.headerText) && <div className="zd-page-header">{index === 0 ? layout.firstPageHeaderText || layout.headerText : layout.headerText}</div>}
          {(index === 0 ? layout.firstPageFooterText || layout.footerText : layout.footerText) && <div className="zd-page-footer">{index === 0 ? layout.firstPageFooterText || layout.footerText : layout.footerText}{layout.showPageNumbers ? `  •  ${index + 1}` : ""}</div>}
        </div>)}
      </div>
    </div>
  );
});

export default TipTapDocumentCanvas;
