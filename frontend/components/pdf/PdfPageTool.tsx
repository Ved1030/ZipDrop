"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Check, Download, FileEdit, FileText, Hash, RotateCcw, Scissors, Trash2, Wand2, X } from "lucide-react";
import JSZip from "jszip";
import { PDFDocument, StandardFonts, degrees, rgb } from "pdf-lib";
import Navbar from "@/components/Navbar";
import Link from "next/link";
import UnifiedToolPage from "@/components/tool/UnifiedToolPage";
import UnifiedToolHeader from "@/components/tool/UnifiedToolHeader";
import ToolUploadArea from "@/components/tool/ToolUploadArea";
import ToolActionButton from "@/components/tool/ToolActionButton";
import ToolInfoBlock from "@/components/tool/ToolInfoBlock";
import PostProcessingActions from "@/components/tool/PostProcessingActions";
import styles from "./pdf-page-tool.module.css";

export type PdfToolMode = "delete" | "extract" | "rotate" | "numbers" | "watermark" | "edit";
const API_URL = process.env.NEXT_PUBLIC_API_URL || "https://api.getzipdrop.com";
const META: Record<PdfToolMode, { title: string; description: string; icon: typeof Trash2 }> = {
  delete: { title: "Delete PDF Pages", description: "Select and remove pages without changing the remaining PDF content.", icon: Trash2 },
  extract: { title: "Extract PDF Pages", description: "Select pages and create a new PDF or separate PDFs in a ZIP.", icon: Scissors },
  rotate: { title: "Rotate PDF Pages", description: "Rotate selected PDF pages by 90, 180 or 270 degrees.", icon: RotateCcw },
  numbers: { title: "Add Page Numbers to PDF", description: "Add formatted page numbers with custom placement and styling.", icon: Hash },
  watermark: { title: "Add Watermark to PDF", description: "Repeat a light diagonal text watermark across every selected page.", icon: Wand2 },
  edit: { title: "Edit a PDF in Word", description: "Convert a PDF into an editable DOCX file and continue working in ZipDrop's Word Editor.", icon: FileEdit },
};

function bytes(value: number) { return value < 1048576 ? `${Math.max(1, Math.round(value / 1024))} KB` : `${(value / 1048576).toFixed(1)} MB`; }
function normalizeRotation(value: number) { return ((value % 360) + 360) % 360; }
function parseRanges(input: string, total: number) { const pages = new Set<number>(); input.split(",").map((part) => part.trim()).filter(Boolean).forEach((part) => { const [startText, endText] = part.split(/[-–]/).map((part) => Number(part.trim())); if (!Number.isInteger(startText)) return; const end = Number.isInteger(endText) ? endText : startText; for (let page = Math.max(1, Math.min(startText, end)); page <= Math.min(total, Math.max(startText, end)); page += 1) pages.add(page - 1); }); return [...pages].sort((a, b) => a - b); }
function formatRanges(pages: number[]) { const sorted = [...new Set(pages)].sort((a, b) => a - b); const parts: string[] = []; let start = sorted[0]; let previous = sorted[0]; sorted.slice(1).forEach((page) => { if (page === previous + 1) { previous = page; return; } parts.push(start === previous ? `${start + 1}` : `${start + 1}-${previous + 1}`); start = page; previous = page; }); if (sorted.length) parts.push(start === previous ? `${start + 1}` : `${start + 1}-${previous + 1}`); return parts.join(", "); }
function validateRanges(input: string, total: number) { if (!input.trim()) return ""; const parts = input.split(",").map((part) => part.trim()).filter(Boolean); for (const part of parts) { const match = /^(\d+)(?:\s*[-–]\s*(\d+))?$/.exec(part); if (!match) return "Use page numbers or ranges such as 2, 1-5, 8."; const start = Number(match[1]); const end = Number(match[2] || match[1]); if (start < 1 || end < 1 || start > total || end > total) return `Page ranges must stay between 1 and ${total}.`; if (start > end) return "Range start cannot be greater than its end."; } return ""; }

export function PdfThumbnail({ file, page, selected, rotation, onClick, dataPageIndex }: { file: File; page: number; selected: boolean; rotation: number; onClick: () => void; dataPageIndex?: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => { let cancelled = false; (async () => { try { const pdfjs = await import("pdfjs-dist"); pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.js"; const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise; const pdfPage = await pdf.getPage(page + 1); const viewport = pdfPage.getViewport({ scale: .2, rotation: normalizeRotation((pdfPage.rotate || 0) + rotation) }); const canvas = canvasRef.current; if (!canvas || cancelled) return; canvas.width = viewport.width; canvas.height = viewport.height; await pdfPage.render({ canvas, canvasContext: canvas.getContext("2d")!, viewport }).promise; } catch { /* processing validates the source */ } })(); return () => { cancelled = true; }; }, [file, page, rotation]);
  return <button type="button" aria-pressed={selected} {...(dataPageIndex === undefined ? {} : { "data-split-page": dataPageIndex })} className={`${styles.thumb} ${selected ? styles.thumbSelected : ""}`} onClick={onClick}><span className={styles.thumbBadge}>{selected ? <Check size={12} /> : page + 1}</span><canvas ref={canvasRef} /><span>Page {page + 1}</span></button>;
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className={styles.field}><span className={styles.fieldLabel}>{label}{hint && <small>{hint}</small>}</span>{children}</label>;
}

function Segmented({ value, options, onChange }: { value: string; options: Array<{ value: string; label: string }>; onChange: (value: string) => void }) {
  return <div className={styles.segmented}>{options.map((option) => <button key={option.value} type="button" className={value === option.value ? styles.segmentActive : ""} onClick={() => onChange(option.value)}>{option.label}</button>)}</div>;
}

export default function PdfPageTool({ mode }: { mode: PdfToolMode }) {
  const meta = META[mode]; const Icon = meta.icon; const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null); const [pageCount, setPageCount] = useState(0); const [selected, setSelected] = useState<number[]>([]); const [rotations, setRotationState] = useState<Record<number, number>>({}); const [ranges, setRanges] = useState(""); const [pageRangeMode, setPageRangeMode] = useState<"all" | "custom">("all"); const [error, setError] = useState(""); const [processing, setProcessing] = useState(false); const [result, setResult] = useState<{ blob: Blob; filename: string } | null>(null); const [dragActive, setDragActive] = useState(false); const [separate, setSeparate] = useState(false);
  const setRotations = (next: Record<number, number>) => setRotationState((current) => { const values = Object.values(next); if (values.length && new Set(values).size === 1 && (values[0] === 90 || values[0] === 270)) { const delta = values[0] === 90 ? 90 : -90; const updated = { ...current }; Object.keys(next).forEach((page) => { updated[Number(page)] = normalizeRotation((current[Number(page)] ?? 0) + delta); }); return updated; } return next; });
  const [position, setPosition] = useState("bottom-center"); const [numberFormat, setNumberFormat] = useState("Page {n} of {total}"); const [fontSize, setFontSize] = useState(12); const [startNumber, setStartNumber] = useState(1); const [color, setColor] = useState("#777777"); const [watermark, setWatermark] = useState("CONFIDENTIAL"); const [opacity, setOpacity] = useState(.18); const [angle, setAngle] = useState(45); const [spacing, setSpacing] = useState(180);
  const allPages = useMemo(() => Array.from({ length: pageCount }, (_, index) => index), [pageCount]);
  const selectedPages = useMemo(() => {
    const scopedMode = mode === "numbers" || mode === "watermark";
    if (scopedMode && pageRangeMode === "all") return allPages;
    return ranges.trim() ? parseRanges(ranges, pageCount) : selected;
  }, [allPages, mode, pageRangeMode, ranges, pageCount, selected]);
  const rangeValidationError = useMemo(() => validateRanges(ranges, pageCount), [ranges, pageCount]);
  const choose = useCallback(async (next: File | null) => { if (!next) return; try { const pdf = await PDFDocument.load(await next.arrayBuffer()); setFile(next); setPageCount(pdf.getPageCount()); setSelected([]); setRotations({}); setRanges(""); setPageRangeMode("all"); setResult(null); setError(""); } catch { setError("The PDF is invalid, corrupted, or password protected."); } }, []);
  useEffect(() => {
    if (mode !== "edit" || file) return;
    const params = new URLSearchParams(window.location.search);
    const fileUrl = params.get("fileUrl");
    const filename = params.get("filename") || "received.pdf";
    if (!fileUrl) return;

    let cancelled = false;
    (async () => {
      try {
        const response = await fetch(fileUrl, { credentials: "omit" });
        if (!response.ok) throw new Error(`Unable to fetch the received PDF (${response.status}).`);
        const blob = await response.blob();
        if (!cancelled) await choose(new File([blob], filename, { type: "application/pdf" }));
      } catch (error) {
        if (!cancelled) setError(error instanceof Error ? error.message : "Unable to open the received PDF.");
      }
    })();

    return () => { cancelled = true; };
  }, [choose, file, mode]);
  const toggle = (page: number) => {
    if ((mode === "numbers" || mode === "watermark") && pageRangeMode === "all") return;
    const next = selectedPages.includes(page) ? selectedPages.filter((item) => item !== page) : [...selectedPages, page].sort((a, b) => a - b);
    setSelected(next);
    if ((mode === "numbers" || mode === "watermark") && pageRangeMode === "custom") setRanges(formatRanges(next));
  };
  const processPdf = async () => {
    if (!file) return; setProcessing(true); setError("");
    try {
      if (mode === "edit") { const form = new FormData(); form.append("file", file); const response = await fetch(`${API_URL}/convert/pdf-to-word`, { method: "POST", body: form }); if (!response.ok) throw new Error("PDF to Word conversion failed."); setResult({ blob: await response.blob(), filename: file.name.replace(/\.pdf$/i, ".docx") }); return; }
      const source = await PDFDocument.load(await file.arrayBuffer()); const pages = source.getPages();
      if (ranges.trim() && rangeValidationError) throw new Error(rangeValidationError);
      const chosen = selectedPages.length ? selectedPages : pages.map((_, index) => index);
      if (mode === "delete" && chosen.length === pages.length) throw new Error("Keep at least one page in the output."); if (mode === "extract" && !chosen.length) throw new Error("Select at least one page.");
      if (mode === "rotate") chosen.forEach((index) => { const original = normalizeRotation(pages[index].getRotation().angle); const additional = normalizeRotation(rotations[index] ?? 0); pages[index].setRotation(degrees(normalizeRotation(original + additional))); });
      if (mode === "extract" && separate) { const zip = new JSZip(); for (const index of chosen) { const one = await PDFDocument.create(); const [copied] = await one.copyPages(source, [index]); one.addPage(copied); zip.file(`page-${index + 1}.pdf`, await one.save()); } setResult({ blob: await zip.generateAsync({ type: "blob" }), filename: `${file.name.replace(/\\.pdf$/i, "")}_pages.zip` }); return; } if (mode === "delete" || mode === "extract") { const output = await PDFDocument.create(); const indexes = mode === "delete" ? pages.map((_, index) => index).filter((index) => !chosen.includes(index)) : chosen; const copied = await output.copyPages(source, indexes); copied.forEach((page) => output.addPage(page)); const outputBytes = await output.save(); setResult({ blob: new Blob([outputBytes.buffer as ArrayBuffer], { type: "application/pdf" }), filename: `${file.name.replace(/\.pdf$/i, "")}_${mode}.pdf` }); return; }
      const font = await source.embedFont(StandardFonts.Helvetica); const targetPages = (mode === "numbers" || mode === "watermark") && pageRangeMode === "custom" ? selectedPages : pages.map((_, index) => index);
      if ((mode === "numbers" || mode === "watermark") && pageRangeMode === "custom" && !targetPages.length) throw new Error("Select at least one page for the custom range.");
      if (mode === "numbers") targetPages.forEach((index, offset) => { const page = pages[index]; const { width, height } = page.getSize(); const text = numberFormat.replace("{n}", String(startNumber + offset)).replace("{total}", String(targetPages.length)); const textWidth = font.widthOfTextAtSize(text, fontSize); const x = position.endsWith("left") ? 24 : position.endsWith("right") ? width - textWidth - 24 : (width - textWidth) / 2; const y = position.startsWith("top") ? height - fontSize - 24 : 24; page.drawText(text, { x, y, size: fontSize, font, color: rgb(parseInt(color.slice(1, 3), 16) / 255, parseInt(color.slice(3, 5), 16) / 255, parseInt(color.slice(5, 7), 16) / 255) }); });
      if (mode === "watermark") targetPages.forEach((index) => { const page = pages[index]; const { width, height } = page.getSize(); for (let y = -height; y < height * 2; y += spacing) for (let x = -width; x < width * 2; x += spacing) page.drawText(watermark, { x, y, size: fontSize * 2, font, color: rgb(.55, .55, .55), opacity, rotate: degrees(angle) }); });
      const outputBytes = await source.save(); setResult({ blob: new Blob([outputBytes.buffer as ArrayBuffer], { type: "application/pdf" }), filename: `${file.name.replace(/\.pdf$/i, "")}_${mode}.pdf` });
    } catch (caught) { setError(caught instanceof Error ? caught.message : "PDF processing failed."); } finally { setProcessing(false); }
  };
  const reset = () => { setFile(null); setPageCount(0); setSelected([]); setRanges(""); setPageRangeMode("all"); setResult(null); setError(""); if (inputRef.current) inputRef.current.value = ""; };
  const showRangeField = mode === "delete" || mode === "extract" || ((mode === "numbers" || mode === "watermark") && pageRangeMode === "custom");
  const rangeField = showRangeField && <Field label="Custom page range" hint="Optional"><input value={ranges} onChange={(event) => setRanges(event.target.value)} placeholder="e.g. 1-5, 8, 10-12" aria-invalid={Boolean(rangeValidationError)} /></Field>;
  const hasFullWidthPages = mode === "delete" || mode === "extract" || mode === "rotate";
  const upload = <><input ref={inputRef} hidden type="file" accept="application/pdf" onChange={(event) => void choose(event.target.files?.[0] || null)} /><div className={styles.uploadIntro}><span>{file ? "PDF ready" : "Start with your PDF"}</span><small>PDF files up to 50 MB</small></div><ToolUploadArea label="Drag & drop a PDF here" subLabel="or click anywhere to browse" icon={<FileText size={42} />} accept=".pdf" maxFileSize={50 * 1024 * 1024} formatBytes={bytes} onFileSelect={(files) => void choose(files?.[0] || null)} dragActive={dragActive} setDragActive={setDragActive} />{file && <div className={styles.fileInfo}><div><strong>{file.name}</strong><span>{bytes(file.size)} · {pageCount} pages</span></div><button type="button" onClick={reset} aria-label="Replace PDF"><X size={15} /> Replace</button></div>}{file && !hasFullWidthPages && mode !== "edit" && <div className={styles.selectionSummary}><span>{selectedPages.length || pageCount} selected</span><span>Click pages to select</span></div>}{file && !hasFullWidthPages && mode !== "edit" && <div className={styles.thumbs}>{Array.from({ length: pageCount }, (_, page) => <PdfThumbnail key={page} file={file} page={page} selected={selectedPages.includes(page)} rotation={rotations[page] || 0} onClick={() => toggle(page)} />)}</div>}{error && <p className={styles.error}>{error}</p>}</>;
  const workspaceAfter = hasFullWidthPages && file ? <section className={styles.pagesCard} aria-label="PDF Pages"><div className={styles.pagesHeader}><strong>PDF Pages</strong><div className={styles.pagesCounts}><span>{selectedPages.length} selected</span><span>{Math.max(0, pageCount - selectedPages.length)} remaining</span></div></div><div className={styles.thumbs}>{Array.from({ length: pageCount }, (_, page) => <PdfThumbnail key={page} file={file} page={page} selected={selectedPages.includes(page)} rotation={rotations[page] || 0} onClick={() => toggle(page)} />)}</div></section> : undefined;
  const controls = (
    <div className={styles.settingsStack}>
      {mode === "delete" && <>
        <div className={styles.settingHeader}><strong>Pages to delete</strong><span>{selectedPages.length} selected</span></div>
        {rangeField}
        <div className={styles.quickActions}>
          <button type="button" onClick={() => setSelected(allPages)}>Select all</button>
          <button type="button" onClick={() => { setSelected([]); setRanges(""); }}>Clear selection</button>
        </div>
      </>}
      {mode === "extract" && <>
        <div className={styles.settingHeader}><strong>Pages to extract</strong><span>{selectedPages.length} selected</span></div>
        {rangeField}
        <Field label="Output format"><Segmented value={separate ? "zip" : "pdf"} options={[{ value: "pdf", label: "Single PDF" }, { value: "zip", label: "Separate PDFs (ZIP)" }]} onChange={(value) => setSeparate(value === "zip")} /></Field>
      </>}
      {mode === "rotate" && <>
        <div className={styles.settingHeader}><strong>Rotation</strong><span>{selectedPages.length ? `${selectedPages.length} selected` : "All pages"}</span></div>
        <div className={styles.rotateGrid}>
          <button type="button" onClick={() => setRotations(Object.fromEntries((selectedPages.length ? selectedPages : allPages).map((page) => [page, 90])))}><RotateCcw size={17} /> Clockwise 90°</button>
          <button type="button" onClick={() => setRotations(Object.fromEntries((selectedPages.length ? selectedPages : allPages).map((page) => [page, 270])))}><RotateCcw size={17} /> Anticlockwise</button>
        </div>
        <p className={styles.helper}>Select thumbnails to rotate only those pages, or leave selection empty for all pages.</p>
      </>}
      {mode === "numbers" && <>
        <div className={styles.settingHeader}><strong>Numbering style</strong><span>Live preview</span></div>
        <Field label="Apply to pages"><Segmented value={pageRangeMode} options={[{ value: "all", label: "All pages" }, { value: "custom", label: "Custom range" }]} onChange={(value) => { const next = value as "all" | "custom"; setPageRangeMode(next); if (next === "all") { setRanges(""); setSelected([]); } }} /></Field>
        {rangeField}
        {pageRangeMode === "custom" && rangeValidationError && <p className={styles.error}>{rangeValidationError}</p>}
        <Field label="Position"><div className={styles.positionGrid}>{["top-left", "top-center", "top-right", "bottom-left", "bottom-center", "bottom-right"].map((item) => <button type="button" key={item} className={position === item ? styles.positionActive : ""} onClick={() => setPosition(item)} aria-label={item}><span /></button>)}</div></Field>
        <Field label="Format"><select value={numberFormat} onChange={(event) => setNumberFormat(event.target.value)}><option>Page {"{n}"} of {"{total}"}</option><option>Page {"{n}"}</option><option>{"{n}"}</option></select></Field>
        <div className={styles.twoFields}><Field label="Starting number"><input type="number" min="1" value={startNumber} onChange={(event) => setStartNumber(Number(event.target.value))} /></Field><Field label="Font size"><input type="number" min="6" max="72" value={fontSize} onChange={(event) => setFontSize(Number(event.target.value))} /></Field></div>
        <Field label="Colour"><div className={styles.colorField}><input type="color" value={color} onChange={(event) => setColor(event.target.value)} /><span>{color.toUpperCase()}</span></div></Field>
        <div className={styles.pageNumberPreview}>{numberFormat.replace("{n}", String(startNumber)).replace("{total}", String(pageCount || 1))}</div>
      </>}
      {mode === "watermark" && <>
        <div className={styles.settingHeader}><strong>Watermark settings</strong><span>Text only</span></div>
        <Field label="Watermark text"><input className={styles.textInput} value={watermark} onChange={(event) => setWatermark(event.target.value)} placeholder="Enter watermark text" /></Field>
        <Field label="Apply to pages"><Segmented value={pageRangeMode} options={[{ value: "all", label: "All pages" }, { value: "custom", label: "Custom range" }]} onChange={(value) => { const next = value as "all" | "custom"; setPageRangeMode(next); if (next === "all") { setRanges(""); setSelected([]); } }} /></Field>
        {rangeField}
        {pageRangeMode === "custom" && rangeValidationError && <p className={styles.error}>{rangeValidationError}</p>}
        <Field label="Opacity" hint={`${Math.round(opacity * 100)}%`}><input className={styles.range} type="range" min=".05" max=".5" step=".01" value={opacity} onChange={(event) => setOpacity(Number(event.target.value))} /></Field>
        <div className={styles.twoFields}><Field label="Angle"><input type="number" min="0" max="360" value={angle} onChange={(event) => setAngle(Number(event.target.value))} /></Field><Field label="Spacing"><input type="number" min="60" value={spacing} onChange={(event) => setSpacing(Number(event.target.value))} /></Field></div>
        <Field label="Colour"><div className={styles.colorField}><input type="color" value={color} onChange={(event) => setColor(event.target.value)} /><span>{color.toUpperCase()}</span></div></Field>
        <div className={styles.livePreview}>{Array.from({ length: 8 }, (_, index) => <span key={index} style={{ opacity: opacity * (index % 2 ? .72 : 1), transform: `rotate(-${angle}deg)`, color }}>{watermark || "WATERMARK"}</span>)}</div>
      </>}
      {mode === "edit" && <div className={styles.editIntro}><FileEdit size={24} /><strong>Open this PDF in Word Editor</strong><p>Convert the PDF to DOCX, then review it in the Word Editor. For supported direct PDF editing, use the <Link href="/pdf-editor">native PDF Editor</Link>.</p></div>}
    </div>
  );
  const customSelectionInvalid = (mode === "numbers" || mode === "watermark") && pageRangeMode === "custom" && (!!rangeValidationError || selectedPages.length === 0);
  const action = <ToolActionButton onClick={() => void processPdf()} disabled={!file || processing || customSelectionInvalid} loading={processing} loadingText="Processing PDF…" icon={<Icon size={20} />}>{mode === "edit" ? "Open in Editor" : mode === "delete" ? "Delete Selected Pages" : mode === "extract" ? "Extract Pages" : mode === "rotate" ? "Rotate PDF" : mode === "numbers" ? "Add Page Numbers" : "Add Watermark to PDF"}</ToolActionButton>;
  const resultPanel = result && <div className={styles.result}><strong>Processing complete</strong><span>{result.filename} · {bytes(result.blob.size)}</span><button type="button" onClick={() => { const url = URL.createObjectURL(result.blob); const link = document.createElement("a"); link.href = url; link.download = result.filename; link.click(); URL.revokeObjectURL(url); }}><Download size={17} />Download</button><PostProcessingActions file={result.blob} filename={result.filename} sourceTool={meta.title} onReset={reset} /></div>;
  const recommendationId = ({ delete: "delete-pdf-pages", extract: "extract-pdf-pages", rotate: "rotate-pdf", numbers: "add-page-numbers", watermark: "add-watermark", edit: "edit-pdf" } as const)[mode];
  return <><Navbar /><UnifiedToolPage className={styles.page} toolId={recommendationId} header={<UnifiedToolHeader backHref="/pdf-tools" backLabel="Back to PDF tools" icon={<Icon size={28} />} title={meta.title} description={meta.description} relatedLinks={mode === "edit" ? [{ href: "/pdf-editor", label: "Edit PDFs directly instead" }] : []} />} upload={upload} controls={controls} action={action} workspaceAfter={workspaceAfter} instructions={<ToolInfoBlock title="How it works" items={mode === "edit" ? ["Upload a supported PDF for server-based PDF-to-DOCX conversion", "Use Open in Editor to continue with the generated Word document", "Review formatting and download a copy; conversion can change layout"] : mode === "rotate" ? ["Upload a PDF and select pages, or leave selection empty for all pages", "Review the rotation shown in each page thumbnail", "Download and check the rotated PDF"] : mode === "numbers" || mode === "watermark" ? ["Upload a PDF and choose all pages or a custom range", "Adjust settings and review the preview", "Download and check the added text"] : ["Upload a PDF and select pages from the thumbnails", "Use page ranges such as 1-5, 8, 10-12", "Download and check the resulting PDF or ZIP"]} variant="notes" />} privacy={<ToolInfoBlock title="Privacy & Security" items={mode === "edit" ? ["PDF-to-DOCX conversion uploads the file for server processing", "Word Editor recovery can retain drafts in local browser storage", "For supported native PDF editing, use the direct PDF Editor"] : ["This PDF operation runs in your browser", "Keep the original until you have checked the downloaded output", "Using a separate sharing action can upload the result"]} variant="privacy" />} result={resultPanel} /></>;
}
