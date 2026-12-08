"use client";

import { useState, useRef, useEffect } from "react";
import {
  Image,
  FileText,
  Loader2,
  AlertCircle,
  Settings,
} from "lucide-react";
import Navbar from "@/components/Navbar";
import UnifiedToolPage from "@/components/tool/UnifiedToolPage";
import UnifiedToolHeader from "@/components/tool/UnifiedToolHeader";
import ToolInfoBlock from "@/components/tool/ToolInfoBlock";
import ToolUploadArea from "@/components/tool/ToolUploadArea";
import ToolFilePreview from "@/components/tool/ToolFilePreview";
import ToolActionButton from "@/components/tool/ToolActionButton";
import ToolResultPanel from "@/components/tool/ToolResultPanel";
import {
  trackToolOpen,
  trackFileSelected,
  trackUploadStarted,
  trackUploadCompleted,
  trackConversionCompleted,
  trackProcessingFailed,
  trackFileDownloaded,
  trackRelatedToolClicked,
} from "@/utils/analytics";

const API = process.env.NEXT_PUBLIC_API_URL || "https://api.getzipdrop.com";
const MAX_FILE_SIZE = 50 * 1024 * 1024;

interface ConversionResult {
  blob: Blob;
  filename: string;
  isZip: boolean;
  pageCount: number;
}

const TOOL_NAME = "PDF to JPG";
const TOOL_DESCRIPTION = "Rasterize PDF pages to high-quality JPG images";
const ACCEPT = ".pdf";

const breadcrumbItems = [
  { name: "Conversion Tools", href: "/conversion" },
  { name: "PDF to JPG", href: "/conversion/pdf-to-jpg" },
];

const relatedLinks = [
  { href: "/conversion/pdf-to-png", label: "PDF to PNG" },
  { href: "/compression/pdf", label: "Compress PDF" },
  { href: "/conversion", label: "All conversion tools" },
];

const conversionNotes = [
  "Each PDF page becomes a separate JPG image",
  "Multiple pages are delivered as a ZIP file",
  "Higher DPI = larger files but better quality",
  "Grayscale reduces file size",
];

const privacyNotes = [
  "Files are processed securely and deleted after conversion",
  "No permanent storage of your documents",
  "Files are not shared with third parties",
];

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function PdfToJpgPage() {
  const [file, setFile] = useState<File | null>(null);
  const [dpi, setDpi] = useState(200);
  const [pages, setPages] = useState("all");
  const [quality, setQuality] = useState(90);
  const [grayscale, setGrayscale] = useState(false);
  const [converting, setConverting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [resultState, setResultState] = useState<ConversionResult | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Track tool open on mount
  useEffect(() => {
    trackToolOpen("PDF to JPG", "conversion");
  }, []);

  const validateFile = (f: File) => {
    if (f.type !== "application/pdf" && !f.name.toLowerCase().endsWith(".pdf")) {
      return "Please select a PDF file.";
    }
    if (f.size > MAX_FILE_SIZE) {
      return `File is too large. Maximum size is ${formatBytes(MAX_FILE_SIZE)}.`;
    }
    return null;
  };

  const handleFileSelect = (f: File | null) => {
    if (!f) return;
    const err = validateFile(f);
    if (err) {
      setError(err);
      return;
    }
    setFile(f);
    setError(null);
    setResultState(null);
    trackFileSelected("PDF to JPG", "conversion", "pdf", f.size);
  };

  const convert = async () => {
    if (!file) return;
    setConverting(true);
    setProgress(0);
    setError(null);
    setResultState(null);

    const startTime = Date.now();
    trackUploadStarted("PDF to JPG", "conversion", 1, file.size);

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("dpi", dpi.toString());
      formData.append("pages", pages);
      formData.append("quality", quality.toString());
      formData.append("grayscale", grayscale.toString());

      const progressInterval = setInterval(() => {
        setProgress(p => Math.min(p + 10, 90));
      }, 500);

      const response = await fetch(`${API}/convert/pdf-to-jpg`, {
        method: "POST",
        body: formData,
      });

      clearInterval(progressInterval);
      setProgress(100);

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        const durationMs = Date.now() - startTime;
        trackProcessingFailed("PDF to JPG", "conversion", "server_error", errorData.error);
        trackUploadCompleted("PDF to JPG", "conversion", 1, durationMs);
        throw new Error(errorData.error || `Conversion failed: ${response.status}`);
      }

      const contentType = response.headers.get("content-type") || "";
      const isZip = contentType.includes("application/zip");
      const blob = await response.blob();

      const pageCount = 1;
      const filename = isZip
        ? file.name.replace(/\.pdf$/i, "_jpg.zip")
        : file.name.replace(/\.pdf$/i, ".jpg");

      const durationMs = Date.now() - startTime;
      trackUploadCompleted("PDF to JPG", "conversion", 1, durationMs);
      trackConversionCompleted("PDF to JPG", "conversion", "pdf", isZip ? "zip" : "jpg", blob.size, durationMs);

      setResultState({ blob, filename, isZip, pageCount });
    } catch (err) {
      setError((err instanceof Error && err.message) || "Conversion failed. Please try again.");
    } finally {
      setConverting(false);
    }
  };

  const downloadResult = () => {
    if (!resultState) return;
    const url = URL.createObjectURL(resultState.blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = resultState.filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    trackFileDownloaded("PDF to JPG", "conversion", resultState.isZip ? "zip" : "jpg", resultState.blob.size);
  };

  const reset = () => {
    setFile(null);
    setResultState(null);
    setError(null);
    setProgress(0);
    if (inputRef.current) inputRef.current.value = "";
  };

  const header = (
    <UnifiedToolHeader
      breadcrumbs={breadcrumbItems}
      backHref="/conversion"
      backLabel="Back to conversion tools"
      icon={<Image size={26} strokeWidth={2} />}
      title={TOOL_NAME}
      description={`${TOOL_DESCRIPTION}.`}
      relatedLinks={relatedLinks}
    />
  );

  const upload = (
    <>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        hidden
        onChange={(e) => handleFileSelect(e.target.files?.[0] ?? null)}
      />
      <div className="zd-tool-drop-wrap">
        <ToolUploadArea
          label="Drag & drop a PDF file"
          subLabel="or click to browse (max 50 MB)"
          icon={<FileText size={54} strokeWidth={1.6} style={{ color: "var(--primary-teal)" }} />}
          accept={ACCEPT}
          onFileSelect={(files) => handleFileSelect(files?.[0] ?? null)}
          disabled={converting}
          dragActive={dragActive}
          setDragActive={setDragActive}
        />
      </div>

      {file && (
        <ToolFilePreview
          file={file}
          onRemove={reset}
          onReplace={() => inputRef.current?.click()}
          compressing={converting}
          formatBytes={formatBytes}
        />
      )}

      {error && (
        <div style={{ display: "flex", alignItems: "flex-start", gap: "10px", padding: "12px 16px", background: "var(--danger-light)", border: "1px solid rgba(214,69,69,0.20)", borderRadius: "10px" }}>
          <AlertCircle size={20} style={{ color: "var(--danger)", flexShrink: 0, marginTop: "1px" }} />
          <p style={{ fontSize: "13px", color: "var(--danger)", margin: 0 }}>{error}</p>
        </div>
      )}
    </>
  );

  const controls = (
    <div>
      <div className="zd-tool-options-title">
        <Settings size={17} />
        <h2>Conversion Options</h2>
      </div>
      <div className="zd-tool-options-grid">
        <div>
          <label className="zd-tool-option-label" htmlFor="pdf-to-jpg-dpi">DPI (Quality)</label>
          <select
            id="pdf-to-jpg-dpi"
            value={dpi}
            onChange={(e) => setDpi(parseInt(e.target.value))}
            disabled={converting}
            className="neon-input"
            style={{ padding: "10px 12px", fontSize: "13px" }}
          >
            <option value={72}>72 DPI (Screen)</option>
            <option value={150}>150 DPI (Draft)</option>
            <option value={200}>200 DPI (Standard)</option>
            <option value={300}>300 DPI (Print)</option>
            <option value={600}>600 DPI (High Quality)</option>
          </select>
        </div>
        <div>
          <label className="zd-tool-option-label" htmlFor="pdf-to-jpg-pages">Pages</label>
          <input
            id="pdf-to-jpg-pages"
            type="text"
            value={pages}
            onChange={(e) => setPages(e.target.value)}
            placeholder="all, 1, 1-3, 1,3,5"
            disabled={converting}
            className="neon-input"
            style={{ padding: "10px 12px", fontSize: "13px", fontFamily: "var(--font-mono)" }}
          />
        </div>
        <div className="zd-tool-option-full zd-tool-quality-row">
          <div className="zd-tool-quality-control">
            <label className="zd-tool-option-label" htmlFor="pdf-to-jpg-quality">JPG Quality</label>
            <input
              id="pdf-to-jpg-quality"
              type="range"
              min="10"
              max="100"
              value={quality}
              onChange={(e) => setQuality(parseInt(e.target.value))}
              disabled={converting}
              style={{ accentColor: "var(--primary-teal)" }}
            />
          </div>
          <span className="zd-tool-quality-value">{quality}%</span>
        </div>
        <div className="zd-tool-option-full zd-tool-check-row">
          <label htmlFor="pdf-to-jpg-grayscale">
            <input
              id="pdf-to-jpg-grayscale"
              type="checkbox"
              checked={grayscale}
              onChange={(e) => setGrayscale(e.target.checked)}
              disabled={converting}
            />
            Grayscale
          </label>
        </div>
      </div>
    </div>
  );

  const action = (
    <ToolActionButton
      onClick={convert}
      disabled={converting || !file}
      loading={converting}
      loadingText={`Converting... ${progress}%`}
      icon={<Image size={19} />}
      loadingIcon={<Loader2 size={19} style={{ animation: "spin 1s linear infinite" }} />}
    >
      Convert to JPG
    </ToolActionButton>
  );

  const instructions = (
    <ToolInfoBlock title="Conversion Notes" items={conversionNotes} variant="notes" />
  );

  const privacy = (
    <ToolInfoBlock title="Privacy & Security" items={privacyNotes} variant="privacy" />
  );

  const resultPanel = resultState && (
    <ToolResultPanel
      file={resultState.blob}
      filename={resultState.filename}
      format={resultState.isZip ? "ZIP" : "JPG"}
      onDownload={downloadResult}
      onReset={reset}
      formatBytes={formatBytes}
      extraInfo={
        <p style={{ fontSize: "11px", color: "var(--text-muted)", margin: 0 }}>
          {resultState.isZip ? `${resultState.pageCount} pages` : `${dpi} DPI • Quality: ${quality}%`}
        </p>
      }
    />
  );

  return (
    <>
      <Navbar />
      <UnifiedToolPage
        toolId="pdf-to-jpg"
        header={header}
        upload={upload}
        controls={controls}
        action={action}
        instructions={instructions}
        privacy={privacy}
        result={resultPanel}
      />
    </>
  );
}
