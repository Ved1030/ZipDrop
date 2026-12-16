"use client";

import UnlockPdfLink from "@/components/tool/UnlockPdfLink";

import { useState, useEffect, useRef } from "react";
import { FileText, Loader2, Settings } from "lucide-react";
import Navbar from "@/components/Navbar";
import UnifiedToolPage from "@/components/tool/UnifiedToolPage";
import UnifiedToolHeader from "@/components/tool/UnifiedToolHeader";
import ToolInfoBlock from "@/components/tool/ToolInfoBlock";
import ToolUploadArea from "@/components/tool/ToolUploadArea";
import ToolActionButton from "@/components/tool/ToolActionButton";
import {
  useCompressionUpload,
  FilePreview,
  ErrorDisplay,
  SuccessDisplay,
} from "@/components/compression/CompressionUpload";
import {
  compressPdf,
  compressPdfToTarget,
  type CompressionResult,
} from "@/utils/api";
import {
  trackToolOpen,
  trackFileSelected,
  trackFileDownloaded,
} from "@/utils/analytics";
import { track as trackGa4 } from "@/lib/analytics";

const MAX_FILE_SIZE = 100 * 1024 * 1024;
const ACCEPT = ".pdf";

const breadcrumbItems = [
  { name: "Compression Tools", href: "/compression" },
  { name: "Compress PDF", href: "/compression/pdf" },
];

const levelOptions = [
  { value: "low", label: "Low", description: "Conservative — preserve visual quality, text, vectors, links" },
  { value: "medium", label: "Recommended", description: "Balanced — downsample images, optimize JPEG encoding" },
  { value: "high", label: "High", description: "Aggressive — stronger downsampling, lower JPEG quality" },
];

const modeOptions: Array<{ value: "target" | "level"; label: string; description: string }> = [
  { value: "target", label: "Target File Size", description: "Compress to 100 KB, 200 KB, 500 KB or a custom KB target" },
  { value: "level", label: "Compression Level", description: "Low, Recommended or High — no mandatory target size" },
];

function formatBytes(bytes: number) {
  if (bytes < 1000) return `${bytes} B`;
  if (bytes < 1000 * 1000) return `${(bytes / 1000).toFixed(1)} KB`;
  return `${(bytes / (1000 * 1000)).toFixed(1)} MB`;
}

export default function CompressPdfTool({
  defaultTargetKb = null,
  toolId = "compress-pdf",
}: {
  defaultTargetKb?: number | null;
  toolId?: string;
}) {
  const [mode, setMode] = useState<"target" | "level">(
    defaultTargetKb ? "target" : "level"
  );
  const [targetKb, setTargetKb] = useState<number | null>(defaultTargetKb);
  const [level, setLevel] = useState<"low" | "medium" | "high">("medium");
  const [allowGrayscale, setAllowGrayscale] = useState(false);
  const [compressing, setCompressing] = useState(false);
  const [stage, setStage] = useState<string | null>(null);
  const [result, setResult] = useState<CompressionResult | null>(null);
  const [offer, setOffer] = useState<{ file: File; kb: number; grayscale: boolean } | null>(null);
  const requestRef = useRef<AbortController | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (offer && dialog && !dialog.open) dialog.showModal();
    if (!offer && dialog?.open) dialog.close();
  }, [offer]);

  const cancelCompression = () => {
    requestRef.current?.abort();
    requestRef.current = null;
    setCompressing(false);
    setStage(null);
  };

  useEffect(() => {
    trackToolOpen("Compress PDF", "compression");
    return () => requestRef.current?.abort();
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

  const {
    files,
    dragActive,
    setDragActive,
    addFiles,
    error,
    setError,
    inputRef,
    dropZoneProps,
    clearFiles,
  } = useCompressionUpload({
    accept: ACCEPT,
    maxSize: MAX_FILE_SIZE,
    multiple: false,
    validateFile,
    onFilesChange: (newFiles) => {
      // A replacement upload must never inherit a previous download/result or
      // notification state, even when there is still exactly one file.
      setResult(null);
      setOffer(null);
      cancelCompression();
      setError(null);
      if (newFiles[0]) {
        trackFileSelected("Compress PDF", "compression", "pdf", newFiles[0].size);
      }
    },
  });

  const file = files[0];

  const compress = async () => {
    if (!file || requestRef.current || (mode === "target" && !targetKb)) return;
    const request = new AbortController();
    requestRef.current = request;
    setCompressing(true);
    setStage(null);
    setError(null);
    setResult(null);
    setOffer(null);

    try {
      trackGa4("compress_pdf_start", { mode, target_kb: targetKb ?? 0 });
      if (mode === "target" && targetKb) {
        trackGa4("target_size_selected", { sizeBucket: targetKb <= 100 ? "up-to-100kb" : targetKb <= 500 ? "101-500kb" : "over-500kb" });
      }
      setStage("Analyzing PDF structure and images…");
      const compressed = mode === "target"
        ? await compressPdfToTarget(file.file, targetKb!, {
            allowGrayscale,
            signal: request.signal,
          })
        : await compressPdf(file.file, { level, signal: request.signal });

      if (request.signal.aborted) return;
      setStage(null);
      setResult(compressed);
      if (mode === "target" && targetKb && compressed.stats.targetAchieved === false
          && compressed.stats.signedPdf === false) {
        setOffer({ file: file.file, kb: targetKb, grayscale: allowGrayscale });
      }
      trackGa4("compress_pdf_success", { target_achieved: compressed.stats.targetAchieved ?? false });
    } catch (err) {
      if (request.signal.aborted) return;
      setStage(null);
      setError(err instanceof Error ? err.message : "Compression failed. Please try again.");
    } finally {
      if (requestRef.current === request) {
        requestRef.current = null;
        setCompressing(false);
      }
    }
  };

  const prioritizeTarget = async () => {
    if (!offer || !result || requestRef.current) return;
    const request = new AbortController();
    requestRef.current = request;
    setOffer(null);
    setCompressing(true);
    setStage("Compressing original PDF for the target size…");
    setError(null);
    try {
      const compressed = await compressPdfToTarget(offer.file, offer.kb, {
        allowGrayscale: offer.grayscale,
        allowExtreme: true,
        targetPriority: true,
        signal: request.signal,
      });
      if (request.signal.aborted) return;
      if (compressed.blob.size < result.blob.size || compressed.stats.targetAchieved) {
        setResult(compressed);
      } else {
        setError("Further compression did not produce a smaller result. Your previous PDF is still ready to download.");
      }
    } catch {
      if (!request.signal.aborted) {
        setError("Target Priority compression failed. Your previous PDF is still ready to download.");
      }
    } finally {
      if (requestRef.current === request) {
        requestRef.current = null;
        setCompressing(false);
        setStage(null);
      }
    }
  };

  const downloadResult = () => {
    if (!result) return;
    const url = URL.createObjectURL(result.blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = result.filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    trackFileDownloaded("Compress PDF", "compression", "pdf", result.blob.size);
    trackGa4("download_click", { tool: "compress_pdf" });
  };

  const reset = () => {
    cancelCompression();
    setOffer(null);
    clearFiles();
    setResult(null);
    setError(null);
    setStage(null);
    setCompressing(false);
    if (inputRef.current) inputRef.current.value = "";
  };

  const isTargetMode = mode === "target";
  const hasTarget = isTargetMode && targetKb != null && targetKb > 0;
  const requiredReduction = file && hasTarget
    ? Math.max(0, 1 - ((targetKb! * 1000) / file.file.size))
    : 0;
  const feasibilityWarning = requiredReduction > 0.9
    ? "Substantial quality loss may be required for this target."
    : requiredReduction >= 0.7
      ? "Significant compression may be required for this target."
      : null;

  const header = (
    <UnifiedToolHeader
      breadcrumbs={breadcrumbItems}
      backHref="/compression"
      icon={<FileText size={28} strokeWidth={2} />}
      title={defaultTargetKb === 100 ? "Compress PDF to 100KB" : "Compress PDF"}
      description="Compress PDF to 100 KB, 200 KB or 500 KB for exam and college uploads, or choose Low, Recommended and High compression. No login and no watermark."
    />
  );

  const upload = (
    <>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        hidden
        onChange={dropZoneProps.onChange}
        disabled={compressing}
      />
      <div className="zd-tool-drop-wrap">
        <ToolUploadArea
          label="Drag & drop a PDF file"
          subLabel="or click to browse (max 100 MB)"
          icon={<FileText size={48} style={{ color: "var(--primary-teal)" }} />}
          accept={ACCEPT}
          onFileSelect={(files) => addFiles(files ?? [])}
          disabled={compressing}
          dragActive={dragActive}
          setDragActive={setDragActive}
        />
      </div>
      {file && <FilePreview file={file} index={0} onRemove={reset} compressing={compressing} />}
      <ErrorDisplay error={error} />
      {error && <UnlockPdfLink message={error} />}
    </>
  );

  const modeToggle = (
    <div style={{ marginBottom: "16px" }}>
      <span
        style={{
          display: "block",
          fontSize: "11px",
          fontWeight: 600,
          color: "var(--text-secondary)",
          textTransform: "uppercase",
          letterSpacing: "0.05em",
          marginBottom: "10px",
        }}
      >
        Compression mode
      </span>
      <div style={{ display: "flex", gap: "8px" }} role="tablist" aria-label="PDF compression mode">
        {modeOptions.map((opt) => {
          const selected = mode === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => {
                setMode(opt.value);
                // The two modes deliberately do not share request options.
                if (opt.value === "level") {
                  setAllowGrayscale(false);
                }
              }}
              disabled={compressing}
              style={{
                flex: 1,
                padding: "10px 14px",
                borderRadius: "10px",
                border: selected
                  ? "1px solid rgba(7,140,145,0.4)"
                  : "1px solid var(--border)",
                background: selected ? "var(--teal-light)" : "var(--bg-card)",
                color: selected ? "var(--primary-teal)" : "var(--text-secondary)",
                fontSize: "12px",
                fontWeight: 700,
                cursor: compressing ? "not-allowed" : "pointer",
                opacity: compressing ? 0.5 : 1,
                textAlign: "left",
              }}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );

  const targetSettings = (
    <div style={{ marginBottom: "20px" }}>
      <span
        style={{
          display: "block",
          fontSize: "11px",
          fontWeight: 600,
          color: "var(--text-secondary)",
          textTransform: "uppercase",
          letterSpacing: "0.05em",
          marginBottom: "10px",
        }}
      >
        Target file size
      </span>
      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "12px" }}>
        {[100, 200, 500].map((preset) => {
          const selected = targetKb === preset;
          return (
            <button
              key={preset}
              type="button"
              onClick={() => setTargetKb(selected ? null : preset)}
              disabled={compressing}
              aria-pressed={selected}
              style={{
                padding: "10px 16px",
                borderRadius: "10px",
                border: `2px solid ${selected ? "var(--primary-teal)" : "var(--border)"}`,
                background: selected ? "var(--teal-light)" : "var(--bg-card)",
                color: selected ? "var(--primary-teal)" : "var(--text-secondary)",
                fontSize: "13px",
                fontWeight: 700,
                cursor: compressing ? "not-allowed" : "pointer",
                opacity: compressing ? 0.5 : 1,
              }}
            >
              {preset} KB
            </button>
          );
        })}
        <label
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            padding: "6px 10px",
            borderRadius: "10px",
            border: "1px solid var(--border)",
            fontSize: "13px",
            color: "var(--text-secondary)",
          }}
        >
          Custom
          <input
            type="number"
            min={1}
            max={10240}
            placeholder="KB"
            value={targetKb && ![100, 200, 500].includes(targetKb) ? targetKb : ""}
            onChange={(event) => {
              const parsed = Number(event.target.value);
              setTargetKb(Number.isFinite(parsed) && parsed > 0 ? parsed : null);
            }}
            disabled={compressing}
            style={{
              width: "72px",
              padding: "6px 8px",
              borderRadius: "6px",
              border: "1px solid var(--border)",
              background: "var(--editor-workspace)",
              color: "var(--text-primary)",
              fontSize: "13px",
            }}
          />
        </label>
      </div>
      {hasTarget && (
        <>
          <p style={{ fontSize: "11px", color: "var(--text-muted)", marginBottom: feasibilityWarning ? "5px" : "12px" }}>
            ZipDrop will automatically search resolution and quality settings to reach {targetKb} KB
            (1 KB = 1,000 bytes). Output is verified byte-for-byte against the target.
          </p>
          {feasibilityWarning && (
            <p style={{ fontSize: "11px", color: "var(--warning)", margin: "0 0 12px" }}>
              {feasibilityWarning}
            </p>
          )}
        </>
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
        <label
          style={{
            display: "flex",
            alignItems: "flex-start",
            gap: "10px",
            cursor: compressing ? "not-allowed" : "pointer",
            opacity: compressing ? 0.5 : 1,
          }}
        >
          <input
            type="checkbox"
            checked={allowGrayscale}
            onChange={(e) => setAllowGrayscale(e.target.checked)}
            disabled={compressing}
            style={{ width: "18px", height: "18px", accentColor: "var(--primary-teal)", marginTop: "2px", flexShrink: 0 }}
          />
          <div>
            <span style={{ fontSize: "13px", fontWeight: 500, color: "var(--text-primary)" }}>
              Allow grayscale conversion
            </span>
            <p style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "2px", margin: 0 }}>
              Converts color images to grayscale. Helps reach strict targets; changes appearance.
            </p>
          </div>
        </label>
      </div>
    </div>
  );

  const levelSettings = (
    <div style={{ marginBottom: "20px" }}>
      <span
        style={{
          display: "block",
          fontSize: "11px",
          fontWeight: 600,
          color: "var(--text-secondary)",
          textTransform: "uppercase",
          letterSpacing: "0.05em",
          marginBottom: "10px",
        }}
      >
        Compression level
      </span>
      <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
        {levelOptions.map((opt) => (
          <label
            key={opt.value}
            style={{
              display: "flex",
              alignItems: "flex-start",
              gap: "12px",
              padding: "12px 16px",
              background: level === opt.value ? "var(--teal-light)" : "var(--bg-card)",
              border: level === opt.value ? "1px solid rgba(7,140,145,0.24)" : "1px solid var(--border)",
              borderRadius: "10px",
              cursor: compressing ? "not-allowed" : "pointer",
              opacity: compressing ? 0.5 : 1,
            }}
          >
            <input
              type="radio"
              name="compression-pdf-level"
              value={opt.value}
              checked={level === opt.value}
              onChange={() => setLevel(opt.value as "low" | "medium" | "high")}
              disabled={compressing}
              style={{ width: "18px", height: "18px", accentColor: "var(--primary-teal)", marginTop: "2px", flexShrink: 0 }}
            />
            <span style={{ flex: 1 }}>
              <span style={{ display: "block", fontSize: "13px", fontWeight: 500, color: "var(--text-primary)" }}>{opt.label}</span>
              <span style={{ display: "block", fontSize: "11px", color: "var(--text-muted)", marginTop: "2px" }}>{opt.description}</span>
            </span>
          </label>
        ))}
      </div>
      <p style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "8px" }}>
        Higher compression may reduce quality of embedded images. Already-optimized PDFs may see little reduction.
      </p>
    </div>
  );

  const controls = (
    <div>
      <div className="zd-tool-options-title">
        <Settings size={17} />
        <h2>Compression Settings</h2>
      </div>
      <div className="zd-tool-options-grid">
        <div className="zd-tool-option-full">{modeToggle}</div>
        <div className="zd-tool-option-full" role="tabpanel">{isTargetMode ? targetSettings : levelSettings}</div>
      </div>
    </div>
  );

  const action = (
    <>
      <ToolActionButton
        onClick={compress}
        disabled={compressing || !file || (isTargetMode && !hasTarget)}
        loading={compressing}
        loadingText={stage || `Compressing${compressing ? "…" : ""}`}
        icon={<FileText size={20} />}
        loadingIcon={<Loader2 size={20} style={{ animation: "spin 1s linear infinite" }} />}
      >
        {isTargetMode ? "Compress to Target" : "Compress PDF"}
      </ToolActionButton>
      {stage && (
        <p style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "8px", textAlign: "center" }}>{stage}</p>
      )}
      {compressing && (
        <button type="button" className="btn-ghost" onClick={cancelCompression}>Cancel</button>
      )}
    </>
  );

  const instructions = (
    <ToolInfoBlock
      title="How it works"
      items={[
        "Target mode: ZipDrop automatically searches resolution, JPEG quality and resource settings to reach the requested KB size.",
        "1 KB = 1,000 bytes (decimal). The downloaded file is verified against the target before it is reported as achieved.",
        "If the target cannot be reached, the smallest valid result is returned and the result screen shows the actual size.",
        "Already-optimized PDFs and password-protected PDFs may not compress further.",
        "Target Priority can rasterize pages with your consent. Fine text may become unreadable, and selectable text may be lost. Signed PDFs are returned unchanged.",
      ]}
      variant="notes"
    />
  );

  const privacy = (
    <ToolInfoBlock
      title="Privacy & Security"
      items={[
        "Files are processed securely and deleted after compression",
        "No permanent storage of your documents",
        "Files are not shared with third parties",
      ]}
      variant="privacy"
    />
  );

  const stats = result?.stats;
  const targetAchieved = stats?.targetAchieved;
  const targetWindowMiss = stats?.targetStatus === "reached_below_window";
  const resultIsTarget = stats?.mode === "target";

  const resultPanel = result && stats && (
    <>
      <SuccessDisplay
        originalSize={stats.originalSize}
        compressedSize={stats.compressedSize}
        bytesSaved={stats.bytesSaved}
        reductionPercent={stats.reductionPercent}
        format="PDF"
        fileName={result.filename}
        resultFile={result.blob}
        onDownload={downloadResult}
        onReset={reset}
        downloadLabel="Download PDF"
        formatBytes={formatBytes}
        warning={stats.warning || stats.qualityWarning}
        targetAchieved={targetAchieved}
        mode={stats.mode}
        level={level}
        extraStats={
          <>
            {stats.pageCount && (
              <p style={{ fontSize: "11px", color: "var(--text-muted)", margin: 0 }}>
                {stats.pageCount} page{stats.pageCount !== 1 ? "s" : ""}
              </p>
            )}
            {resultIsTarget && (
              <>
                <p style={{ fontSize: "11px", color: "var(--text-muted)", margin: 0 }}>
                  Target: {stats.targetSizeBytes?.toLocaleString()} B
                </p>
                <p style={{ fontSize: "11px", color: "var(--text-muted)", margin: 0 }}>
                  Output: {stats.compressedSize.toLocaleString()} B
                </p>
                <p style={{ fontSize: "11px", color: "var(--text-muted)", margin: 0 }}>
                  {targetAchieved
                    ? (targetWindowMiss
                      ? "Target ceiling met — preferred 20 KB window not reached"
                      : "Target achieved")
                    : "Target not achieved"}
                </p>
              </>
            )}
            {!resultIsTarget && (
              <p style={{ fontSize: "11px", color: "var(--text-muted)", margin: 0 }}>
                Level: {levelOptions.find((option) => option.value === stats.level)?.label ?? "Recommended"}
              </p>
            )}
            {stats.attempts != null && (
              <p style={{ fontSize: "11px", color: "var(--text-muted)", margin: 0 }}>
                Compression attempts: {stats.attempts}
              </p>
            )}
          </>
        }
      />
    </>
  );

  const footer = (
    <p style={{ textAlign: "center", fontSize: "12px", color: "var(--text-muted)" }}>
      Files are processed securely and deleted after compression. No permanent storage.
    </p>
  );

  return (
    <>
      <Navbar />
      <dialog
        ref={dialogRef}
        aria-labelledby="pdf-preference-title"
        aria-describedby="pdf-preference-warning"
        onCancel={() => setOffer(null)}
        className="backdrop:bg-black/60"
        style={{
          margin: "auto", width: "min(460px, calc(100% - 32px))",
          border: "1px solid var(--border)", borderRadius: 16, padding: 24,
          background: "var(--bg-card)", color: "var(--text-primary)",
        }}
      >
        {offer && stats && (
          <>
            <h2 id="pdf-preference-title" style={{ fontSize: 20, fontWeight: 700 }}>
              Choose your compression preference
            </h2>
            <p style={{ marginTop: 8 }}>
              Reaching your requested file size requires reducing document quality. How would you like to continue?
            </p>
            <dl style={{ margin: "16px 0", display: "grid", gridTemplateColumns: "1fr auto", gap: 6 }}>
              <dt>Original size</dt><dd>{formatBytes(offer.file.size)}</dd>
              <dt>Requested target</dt><dd>{formatBytes(Math.round(offer.kb * 1000))}</dd>
              <dt>Current compressed size</dt><dd>{formatBytes(stats.compressedSize)}</dd>
            </dl>
            <p id="pdf-preference-warning" style={{ color: "var(--text-secondary)", marginBottom: 16 }}>
              Prioritizing size allows rasterization. This may cause severe blur, make fine text unreadable,
              and remove selectable text.
            </p>
            <div className="zd-pdf-preference-footer">
              <button type="button" className="zd-pdf-preference-button zd-pdf-preference-button--secondary" onClick={() => {
                setOffer(null);
                downloadResult();
              }}>Keep Better Quality</button>
              <button type="button" className="zd-pdf-preference-button zd-pdf-preference-button--primary" onClick={prioritizeTarget}>
                Prioritize Target Size
              </button>
            </div>
          </>
        )}
      </dialog>
      <UnifiedToolPage
        toolId={toolId}
        header={header}
        upload={upload}
        controls={controls}
        action={action}
        instructions={instructions}
        privacy={privacy}
        result={resultPanel}
        footer={footer}
        showFooterMessage={false}
      />
    </>
  );
}
