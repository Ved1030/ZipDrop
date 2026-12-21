"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download, ImagePlus, Search, Type, Undo2, Redo2, Trash2, ZoomIn, ZoomOut } from "lucide-react";
import { PDFArray, PDFDocument, PDFName, StandardFonts, rgb } from "pdf-lib";
import EditorHeader from "./EditorHeader";

type PdfEdit = {
  id: string;
  kind: "text" | "image" | "annotation";
  page: number;
  x: number;
  y: number;
  text?: string;
  fontSize?: number;
  color?: string;
  dataUrl?: string;
  width?: number;
  height?: number;
  subtype?: "Highlight" | "Underline" | "StrikeOut" | "Square" | "Circle" | "Text";
  opacity?: number;
  strokeWidth?: number;
  contents?: string;
};

type PdfPageInfo = { width: number; height: number; rotation: number };
type PdfJsPage = { getViewport: (options: { scale: number }) => { width: number; height: number; viewBox?: number[] }; render: (options: { canvasContext: CanvasRenderingContext2D; viewport: unknown }) => { promise: Promise<void> }; getTextContent: () => Promise<{ items: Array<{ str?: string }> }> };
type PdfJsDocument = { numPages: number; getPage: (pageNumber: number) => Promise<PdfJsPage> };

const RECOVERY_PREFIX = "zipdrop_pdf_recovery_v1:";

function isSignedPdf(bytes: ArrayBuffer): boolean {
  const sample = new TextDecoder("latin1").decode(new Uint8Array(bytes));
  return /\/ByteRange\s*\[|\/Type\s*\/Sig|\/Sig\b/.test(sample);
}

function parseHexColor(value: string): { r: number; g: number; b: number } {
  const hex = /^#?([0-9a-f]{6})$/i.exec(value || "#078C91")?.[1] || "078c91";
  return { r: parseInt(hex.slice(0, 2), 16) / 255, g: parseInt(hex.slice(2, 4), 16) / 255, b: parseInt(hex.slice(4, 6), 16) / 255 };
}

function identityHash(value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function PdfPageView({
  pdf,
  pageNumber,
  zoom,
  edits,
  activeTool,
  onCanvasClick,
}: {
  pdf: PdfJsDocument;
  pageNumber: number;
  zoom: number;
  edits: PdfEdit[];
  activeTool: string;
  onCanvasClick: (page: number, x: number, y: number) => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textLayerRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(pageNumber === 1);
  const [size, setSize] = useState({ width: 612 * zoom, height: 792 * zoom });

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const observer = new IntersectionObserver(([entry]) => { if (entry?.isIntersecting) setVisible(true); }, { rootMargin: "480px" });
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!visible) return;
    void pdf.getPage(pageNumber).then(async (page) => {
      if (cancelled) return;
      const viewport = page.getViewport({ scale: zoom });
      const canvas = canvasRef.current;
      if (!canvas) return;
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      setSize({ width: viewport.width, height: viewport.height });
      await page.render({ canvasContext: canvas.getContext("2d")!, viewport }).promise;
      const textLayerHost = textLayerRef.current;
      if (textLayerHost) {
        textLayerHost.replaceChildren();
        const pdfjs = await import("pdfjs-dist");
        const source = await page.getTextContent();
        const layer = new pdfjs.TextLayer({ textContentSource: source as never, container: textLayerHost, viewport: viewport as never });
        await layer.render();
      }
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [pdf, pageNumber, visible, zoom]);

  const pageEdits = edits.filter((edit) => edit.page === pageNumber - 1);
  return (
    <div
      ref={hostRef}
      data-pdf-page={pageNumber}
      onClick={(event) => {
        if (activeTool === "select") return;
        const rect = event.currentTarget.getBoundingClientRect();
        onCanvasClick(pageNumber - 1, Math.max(0, (event.clientX - rect.left) / zoom), Math.max(0, (event.clientY - rect.top) / zoom));
      }}
      style={{ position: "relative", width: size.width, height: size.height, margin: "0 auto 24px", background: "#fff", boxShadow: "0 2px 14px rgba(var(--text-primary-rgb),.14)", cursor: activeTool === "select" ? "default" : "crosshair" }}
    >
      {visible && <canvas ref={canvasRef} aria-label={`PDF page ${pageNumber}`} style={{ display: "block", width: "100%", height: "100%" }} />}
      {visible && <div ref={textLayerRef} className="zd-pdf-text-layer" aria-label={`Selectable text from PDF page ${pageNumber}`} />}
      {pageEdits.map((edit) => edit.kind === "text" ? (
        <span key={edit.id} data-pdf-edit={edit.id} style={{ position: "absolute", left: edit.x * zoom, top: edit.y * zoom, fontSize: (edit.fontSize || 14) * zoom, color: edit.color || "#111827", whiteSpace: "pre-wrap", pointerEvents: "none" }}>{edit.text}</span>
      ) : edit.kind === "image" && edit.dataUrl ? (
        // Inserted images are previewed above the untouched PDF canvas; they are embedded on export.
        // eslint-disable-next-line @next/next/no-img-element
        <img key={edit.id} data-pdf-edit={edit.id} src={edit.dataUrl} alt="Inserted PDF image" style={{ position: "absolute", left: edit.x * zoom, top: edit.y * zoom, width: (edit.width || 160) * zoom, height: (edit.height || 100) * zoom, objectFit: "contain", pointerEvents: "none" }} />
      ) : edit.subtype === "Text" ? (
        <span key={edit.id} data-pdf-edit={edit.id} title={edit.contents || "PDF note"} style={{ position: "absolute", left: edit.x * zoom, top: edit.y * zoom, width: 22 * zoom, height: 22 * zoom, borderRadius: "50%", background: "#f3c74f", border: "2px solid #a47d00", pointerEvents: "none" }}>i</span>
      ) : (
        <span key={edit.id} data-pdf-edit={edit.id} style={{ position: "absolute", left: edit.x * zoom, top: edit.y * zoom, width: (edit.width || 140) * zoom, height: (edit.height || 28) * zoom, border: edit.subtype === "Square" || edit.subtype === "Circle" ? `${edit.strokeWidth || 2}px solid ${edit.color || "#e1a800"}` : "0", borderRadius: edit.subtype === "Circle" ? "50%" : 2, background: edit.subtype === "Highlight" ? "rgba(255,220,40,.32)" : "transparent", textDecoration: edit.subtype === "StrikeOut" ? "line-through" : edit.subtype === "Underline" ? "underline" : "none", pointerEvents: "none" }} />
      ))}
      <span style={{ position: "absolute", right: 8, bottom: 6, fontSize: 10, color: "#7b8794", pointerEvents: "none" }}>{pageNumber}</span>
    </div>
  );
}

export default function LegacyPdfEditorShell({
  fileName,
  pdfBuffer,
  documentIdentity,
  onBack,
  onFileSelect,
  onRename,
}: {
  fileName: string;
  pdfBuffer: ArrayBuffer;
  documentIdentity?: string;
  onBack: () => void;
  onFileSelect: (file: File) => void;
  onRename?: (name: string) => void;
}) {
  const [pdf, setPdf] = useState<PdfJsDocument | null>(null);
  const [pageInfo, setPageInfo] = useState<PdfPageInfo[]>([]);
  const [textByPage, setTextByPage] = useState<string[]>([]);
  const [edits, setEdits] = useState<PdfEdit[]>([]);
  const [future, setFuture] = useState<PdfEdit[][]>([]);
  const [activeTool, setActiveTool] = useState<"select" | "text" | "image" | "Highlight" | "Underline" | "StrikeOut" | "Square" | "Circle" | "Text">("select");
  const [zoom, setZoom] = useState(1);
  const [activePage, setActivePage] = useState(0);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [dirty, setDirty] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const signed = useMemo(() => isSignedPdf(pdfBuffer), [pdfBuffer]);

  const recoveryIdentity = documentIdentity?.trim() ? `source-${identityHash(documentIdentity.trim())}` : `name-${fileName.toLowerCase().slice(0, 256)}`;
  const recoveryKey = `${RECOVERY_PREFIX}${encodeURIComponent(recoveryIdentity)}`;

  useEffect(() => {
    let cancelled = false;
    setError("");
    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.js";
        // PDF.js transfers/detaches the supplied buffer in some worker configurations.
        // Keep the original bytes intact for pdf-lib export and signed-document checks.
        const pdfJsBytes = new Uint8Array(pdfBuffer.slice(0));
        const loaded = await pdfjs.getDocument({ data: pdfJsBytes }).promise as unknown as PdfJsDocument;
        if (cancelled) return;
        setPdf(loaded);
        const info: PdfPageInfo[] = [];
        const text: string[] = [];
        for (let index = 1; index <= loaded.numPages; index += 1) {
          const page = await loaded.getPage(index);
          const viewport = page.getViewport({ scale: 1 });
          info.push({ width: viewport.width, height: viewport.height, rotation: 0 });
          const content = await page.getTextContent();
          text.push(content.items.map((item) => item.str || "").join(" "));
        }
        if (!cancelled) { setPageInfo(info); setTextByPage(text); }
      } catch (caught) {
        if (!cancelled) setError(caught instanceof Error ? `Unable to open PDF: ${caught.message}` : "Unable to open PDF. It may be encrypted or corrupted.");
      }
    })();
    try {
      const stored = localStorage.getItem(recoveryKey);
      if (stored) setEdits(JSON.parse(stored) as PdfEdit[]);
    } catch { /* recovery is best effort */ }
    return () => { cancelled = true; };
  }, [pdfBuffer, recoveryKey]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const applyEdits = useCallback((next: PdfEdit[]) => {
    setEdits(() => { setFuture([]); setDirty(true); return [...next]; });
  }, []);

  const undo = useCallback(() => {
    setEdits((current) => {
      if (!current.length) return current;
      const previous = current.slice(0, -1);
      setFuture((stack) => [current, ...stack]);
      setDirty(true);
      return previous;
    });
  }, []);

  const redo = useCallback(() => {
    setFuture((stack) => {
      const [next, ...rest] = stack;
      if (!next) return stack;
      setEdits(next);
      setDirty(true);
      return rest;
    });
  }, []);

  useEffect(() => {
    try { localStorage.setItem(recoveryKey, JSON.stringify(edits)); } catch { /* quota or privacy mode */ }
  }, [edits, recoveryKey]);

  const addTextAt = useCallback((page: number, x: number, y: number) => {
    const text = window.prompt("Text to add to this PDF page:");
    if (!text) return;
    applyEdits([...edits, { id: `text-${Date.now()}`, kind: "text", page, x, y, text, fontSize: 14, color: "#111827" }]);
    setActiveTool("select");
  }, [applyEdits, edits]);

  const addImageAt = useCallback((page: number, x: number, y: number) => {
    imageInputRef.current?.setAttribute("data-page", String(page));
    imageInputRef.current?.setAttribute("data-x", String(x));
    imageInputRef.current?.setAttribute("data-y", String(y));
    imageInputRef.current?.click();
  }, []);

  const onCanvasClick = useCallback((page: number, x: number, y: number) => {
    if (signed) return;
    if (activeTool === "text") addTextAt(page, x, y);
    if (activeTool === "image") addImageAt(page, x, y);
    if (["Highlight", "Underline", "StrikeOut", "Square", "Circle", "Text"].includes(activeTool)) {
      const annotationType = activeTool as PdfEdit["subtype"];
      const contents = annotationType === "Text" ? window.prompt("Sticky note text:", "") || "" : "";
      applyEdits([...edits, { id: `annotation-${Date.now()}`, kind: "annotation", page, x, y, width: annotationType === "Circle" ? 42 : 150, height: annotationType === "Circle" ? 42 : 28, subtype: annotationType, color: annotationType === "Highlight" ? "#e1a800" : "#d64545", opacity: annotationType === "Highlight" ? .32 : .85, strokeWidth: 2, contents }]);
      setActiveTool("select");
    }
  }, [activeTool, addImageAt, addTextAt, applyEdits, edits, signed]);

  const insertImage = useCallback(async (file: File) => {
    const input = imageInputRef.current;
    if (!input) return;
    const dataUrl = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(reader.error); reader.readAsDataURL(file); });
    const image = new Image();
    image.onload = () => {
      const page = Number(input.dataset.page || activePage);
      const x = Number(input.dataset.x || 32);
      const y = Number(input.dataset.y || 32);
      const width = Math.min(240, image.width || 240);
      const height = width * ((image.height || 1) / (image.width || 1));
      applyEdits([...edits, { id: `image-${Date.now()}`, kind: "image", page, x, y, width, height, dataUrl }]);
      setActiveTool("select");
    };
    image.src = dataUrl;
  }, [activePage, applyEdits, edits]);

  const exportPdf = useCallback(async (): Promise<Blob | null> => {
    try {
      const document = await PDFDocument.load(pdfBuffer, { ignoreEncryption: false });
      const pages = document.getPages();
      const font = await document.embedFont(StandardFonts.Helvetica);
      for (const edit of edits) {
        const page = pages[edit.page];
        if (!page) continue;
        if (edit.kind === "text" && edit.text) {
          const size = edit.fontSize || 14;
          const color = parseHexColor(edit.color || "#111827");
          page.drawText(edit.text, { x: edit.x, y: page.getHeight() - edit.y - size, size, font, color: rgb(color.r, color.g, color.b) });
        }
        if (edit.kind === "image" && edit.dataUrl) {
          const bytes = Uint8Array.from(atob(edit.dataUrl.split(",")[1] || ""), (char) => char.charCodeAt(0));
          const image = edit.dataUrl.startsWith("data:image/png") ? await document.embedPng(bytes) : await document.embedJpg(bytes);
          page.drawImage(image, { x: edit.x, y: page.getHeight() - edit.y - (edit.height || 100), width: edit.width || 160, height: edit.height || 100 });
        }
        if (edit.kind === "annotation" && edit.subtype) {
          const color = parseHexColor(edit.color || "#e1a800");
          const bottom = page.getHeight() - edit.y - (edit.height || 28);
          const rect = [edit.x, bottom, edit.x + (edit.width || 150), bottom + (edit.height || 28)];
          const annotation = document.context.obj({
            Type: PDFName.of("Annot"),
            Subtype: PDFName.of(edit.subtype),
            Rect: rect,
            C: [color.r, color.g, color.b],
            CA: edit.opacity ?? .85,
            Contents: edit.contents || "",
            Border: [0, 0, edit.strokeWidth || 2],
          });
          if (edit.subtype === "Highlight" || edit.subtype === "Underline" || edit.subtype === "StrikeOut") {
            annotation.set(PDFName.of("QuadPoints"), document.context.obj([edit.x, bottom + (edit.height || 28), edit.x + (edit.width || 150), bottom + (edit.height || 28), edit.x, bottom, edit.x + (edit.width || 150), bottom]));
          }
          const reference = document.context.register(annotation);
          // A page commonly has no Annots entry yet. `lookup` throws when the
          // key is absent; use the nullable lookup so first annotations export
          // can create the array safely.
          const existing = page.node.lookupMaybe(PDFName.of("Annots"), PDFArray);
          if (existing) existing.push(reference);
          else page.node.set(PDFName.of("Annots"), document.context.obj([reference]));
        }
      }
      const bytes = await document.save({ useObjectStreams: true });
      return new Blob([bytes.buffer as ArrayBuffer], { type: "application/pdf" });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "PDF export failed.");
      return null;
    }
  }, [edits, pdfBuffer]);

  const download = useCallback(async () => {
    const blob = await exportPdf();
    if (!blob) return;
    downloadBlob(blob, fileName.replace(/\.pdf$/i, "") + "_edited.pdf");
    setDirty(false);
    setStatus("Edited PDF downloaded");
  }, [exportPdf, fileName]);

  const share = useCallback(async () => {
    const blob = await exportPdf();
    if (!blob) return;
    const code = window.prompt("Optional 4-character share code (A-Z, 0-9):", "")?.trim().toUpperCase() || "";
    if (code && !/^[A-Z0-9]{4}$/.test(code)) { setError("Share codes must be exactly four uppercase letters or digits."); return; }
    const form = new FormData();
    form.append("file", blob, fileName.replace(/\.pdf$/i, "") + "_edited.pdf");
    if (code) form.append("recipientCode", code);
    const response = await fetch("/api/send", { method: "POST", body: form });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) { setError(data.error || "Sharing failed."); return; }
    setStatus(`Shared successfully${data.code ? ` — code ${data.code}` : ""}`);
  }, [exportPdf, fileName]);

  const results = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    if (!query) return [];
    return textByPage.flatMap((text, index) => text.toLocaleLowerCase().includes(query) ? [{ page: index, snippet: text.slice(Math.max(0, text.toLocaleLowerCase().indexOf(query) - 35), Math.min(text.length, text.toLocaleLowerCase().indexOf(query) + query.length + 55)) }] : []);
  }, [search, textByPage]);

  const scrollToPage = (page: number) => {
    setActivePage(page);
    scrollRef.current?.querySelector(`[data-pdf-page="${page + 1}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const openFile = () => inputRef.current?.click();
  const rename = () => {
    const current = fileName.replace(/\.pdf$/i, "");
    const next = window.prompt("Rename PDF", current)?.trim();
    if (next && onRename) onRename(`${next}.pdf`);
  };

  return (
    <div className="zd-editor-shell zd-pdf-editor-shell" style={{ display: "flex", flexDirection: "column", height: "100dvh", background: "var(--editor-workspace)", color: "var(--text-primary)" }}>
      <EditorHeader fileName={fileName} isSaving={dirty} onBack={onBack} onDownload={() => void download()} onOpenFile={openFile} onShareEdited={() => void share()} onTogglePages={() => undefined} onToggleInfo={() => undefined} />
      <input ref={inputRef} hidden type="file" accept="application/pdf" onChange={(event) => { const file = event.target.files?.[0]; if (file) onFileSelect(file); }} />
      <input ref={imageInputRef} hidden type="file" accept="image/png,image/jpeg" onChange={(event) => { const file = event.target.files?.[0]; if (file) void insertImage(file); }} />
      <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 12px", background: "#fff", borderBottom: "1px solid var(--border)", flexWrap: "wrap" }}>
        <button type="button" onClick={() => setActiveTool("select")} aria-pressed={activeTool === "select"} className="tb">Select</button>
        <button type="button" onClick={() => setActiveTool("text")} aria-pressed={activeTool === "text"} className="tb"><Type size={14} /> Add text</button>
        <button type="button" onClick={() => setActiveTool("image")} aria-pressed={activeTool === "image"} className="tb"><ImagePlus size={14} /> Insert image</button>
        <span style={{ fontSize: 11, color: "var(--text-muted)", marginLeft: 4 }}>Annotate:</span>
        {(["Highlight", "Underline", "StrikeOut", "Square", "Circle", "Text"] as const).map((tool) => <button key={tool} type="button" className="tb" aria-pressed={activeTool === tool} onClick={() => setActiveTool(tool)}>{tool === "StrikeOut" ? "Strike" : tool === "Text" ? "Note" : tool}</button>)}
        <span style={{ width: 1, height: 22, background: "var(--border)" }} />
        <button type="button" className="tb" onClick={undo} disabled={!edits.length}><Undo2 size={14} /> Undo</button>
        <button type="button" className="tb" onClick={redo} disabled={!future.length}><Redo2 size={14} /> Redo</button>
        <button type="button" className="tb" onClick={() => setZoom((value) => Math.max(.5, value - .1))}><ZoomOut size={14} /></button>
        <span style={{ fontSize: 12, minWidth: 42, textAlign: "center" }}>{Math.round(zoom * 100)}%</span>
        <button type="button" className="tb" onClick={() => setZoom((value) => Math.min(2.5, value + .1))}><ZoomIn size={14} /></button>
        <label style={{ display: "flex", alignItems: "center", gap: 5, marginLeft: "auto", fontSize: 12 }}><Search size={14} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search PDF" style={{ width: 180, border: "1px solid var(--border)", borderRadius: 5, padding: "5px 7px" }} /></label>
        <button type="button" className="top-btn" onClick={() => void download()}><Download size={14} /> Download</button>
        <button type="button" className="tb" onClick={rename}>Rename</button>
      </div>
      {signed && <div style={{ padding: "8px 14px", background: "#fff8df", borderBottom: "1px solid #e5d28a", fontSize: 12, color: "#755b00" }}>This PDF is digitally signed. Editing and re-saving are disabled to preserve the signature.</div>}
      <div className="zd-pdf-editor-body" style={{ flex: 1, display: "flex", minHeight: 0 }}>
        <aside className="zd-pdf-pages-sidebar" style={{ width: 190, overflowY: "auto", padding: 12, background: "#fff", borderRight: "1px solid var(--border)" }}>
          <strong style={{ fontSize: 12 }}>Pages ({pageInfo.length})</strong>
          <div style={{ display: "grid", gap: 7, marginTop: 10 }}>{pageInfo.map((info, index) => <button key={index} type="button" onClick={() => scrollToPage(index)} aria-label={`Go to page ${index + 1}`} style={{ border: index === activePage ? "2px solid var(--primary-teal)" : "1px solid var(--border)", borderRadius: 5, background: "#fff", padding: 8, textAlign: "left", cursor: "pointer" }}><span style={{ display: "block", aspectRatio: `${info.width}/${info.height}`, background: "linear-gradient(135deg,#fff,#eef4f5)", marginBottom: 5 }} /><span style={{ fontSize: 11 }}>Page {index + 1}</span></button>)}</div>
        </aside>
        <main className="zd-pdf-editor-main" ref={scrollRef} onScroll={(event) => { const pages = Array.from(event.currentTarget.querySelectorAll<HTMLElement>("[data-pdf-page]")); const top = event.currentTarget.getBoundingClientRect().top; let closest = 0; let distance = Number.POSITIVE_INFINITY; pages.forEach((page, index) => { const delta = Math.abs(page.getBoundingClientRect().top - top - 12); if (delta < distance) { distance = delta; closest = index; } }); setActivePage(closest); }} style={{ flex: 1, overflow: "auto", padding: 24 }}>
          {!pdf && !error && <p style={{ textAlign: "center", color: "var(--text-secondary)" }}>Loading PDF…</p>}
          {error && <p role="alert" style={{ maxWidth: 560, margin: "20px auto", color: "var(--danger)" }}>{error}</p>}
          {!signed && <p style={{ maxWidth: 840, margin: "0 auto 12px", fontSize: 12, color: "var(--text-secondary)" }}>Existing PDF text is selectable and searchable. Direct mutation of embedded text objects is not supported safely in the browser; use <strong>Add text</strong> for new content.</p>}
          {pdf && pageInfo.map((_, index) => <PdfPageView key={index} pdf={pdf} pageNumber={index + 1} zoom={zoom} edits={edits} activeTool={signed ? "select" : activeTool} onCanvasClick={onCanvasClick} />)}
        </main>
        <aside className="zd-pdf-info-sidebar" style={{ width: 240, overflowY: "auto", padding: 14, background: "#fff", borderLeft: "1px solid var(--border)" }}>
          <strong style={{ fontSize: 13 }}>PDF editor</strong>
          <p style={{ fontSize: 12, color: "var(--text-secondary)", lineHeight: 1.5 }}>PDF.js keeps the source pages intact. pdf-lib adds only the text and images you explicitly place.</p>
          {results.length > 0 && <div style={{ marginTop: 12 }}><strong style={{ fontSize: 12 }}>Search results</strong>{results.map((result) => <button key={result.page} type="button" onClick={() => scrollToPage(result.page)} style={{ display: "block", width: "100%", border: 0, borderBottom: "1px solid var(--border)", background: "none", padding: "8px 0", textAlign: "left", cursor: "pointer", fontSize: 11 }}><b>Page {result.page + 1}</b><br />{result.snippet}</button>)}</div>}
          {status && <p style={{ color: "var(--primary-teal)", fontSize: 12 }}>{status}</p>}
          {edits.length > 0 && <div style={{ marginTop: 14 }}><strong style={{ fontSize: 12 }}>Placed objects</strong>{edits.map((edit) => <div key={edit.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, padding: "6px 0", borderBottom: "1px solid var(--border)", fontSize: 11 }}><span>{edit.kind === "text" ? `Text · page ${edit.page + 1}` : edit.kind === "image" ? `Image · page ${edit.page + 1}` : `${edit.subtype || "Annotation"} · page ${edit.page + 1}`}</span><button type="button" className="tb" aria-label={`Delete ${edit.kind} on page ${edit.page + 1}`} onClick={() => applyEdits(edits.filter((item) => item.id !== edit.id))}><Trash2 size={13} /></button></div>)}</div>}
          <button type="button" className="top-btn" style={{ width: "100%", marginTop: 16 }} onClick={() => void download()} disabled={signed}><Download size={14} /> Download edited PDF</button>
        </aside>
      </div>
    </div>
  );
}
