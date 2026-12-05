"use client";

import { useState, useEffect } from "react";
import { FileText, Loader2, Settings, AlertTriangle, Info } from "lucide-react";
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
  const [allowExtreme, setAllowExtreme] = useState(false);
  const [compressing, setCompressing] = useState(false);
  const [stage, setStage] = useState<string | null>(null);
  const [result, setResult] = useState<CompressionResult | null>(null);

  useEffect(() => {
    trackToolOpen("Compress PDF", "compression");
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
      setStage(null);
      setError(null);
      if (newFiles[0]) {
        trackFileSelected("Compress PDF", "compression", "pdf", newFiles[0].size);
      }
    },
  });

  const file = files[0];

  const compress = async () => {
    if (!file) return;
    setCompressing(true);
    setStage(null);
    setError(null);
    setResult(null);

    try {
      trackGa4("compress_pdf_start", { mode, target_kb: targetKb ?? 0 });
      if (mode === "target" && targetKb) {
        trackGa4("target_size_selected", { sizeBucket: targetKb <= 100 ? "up-to-100kb" : targetKb <= 500 ? "101-500kb" : "over-500kb" });
      }
      setStage("Analyzing PDF structure and images…");
      const compressed = mode === "target"
        ? await compressPdfToTarget(file.file, targetKb!, {
            allowGrayscale,
            allowExtreme,
          })
        : await compressPdf(file.file, { level });

      setStage(null);
      setResult(compressed);
      trackGa4("compress_pdf_success", { target_achieved: compressed.stats.targetAchieved ?? false });
    } catch (err) {
      setStage(null);
      setError(err instanceof Error ? err.message : "Compression failed. Please try again.");
    } finally {
      setCompressing(false);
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
      <div style={{ display: "flex", gap: "8px" }}>
        {modeOptions.map((opt) => {
          const selected = mode === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => setMode(opt.value)}
              disabled={compressing}
              aria-pressed={selected}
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
            checked={allowExtreme}
            onChange={(e) => setAllowExtreme(e.target.checked)}
            disabled={compressing}
            style={{ width: "18px", height: "18px", accentColor: "var(--danger)", marginTop: "2px", flexShrink: 0 }}
          />
          <div>
            <span style={{ fontSize: "13px", fontWeight: 500, color: "var(--text-primary)" }}>
              Allow extreme compression
            </span>
            <p style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "2px", margin: 0 }}>
              Rasterizes pages to reach very small targets. Removes searchable text, links, forms and signatures.
            </p>
          </div>
        </label>
      </div>
      {allowExtreme && (
        <div style={{
          display: "flex",
          alignItems: "flex-start",
          gap: "10px",
          padding: "12px 16px",
          background: "var(--danger-light)",
          border: "1px solid rgba(214,69,69,0.20)",
          borderRadius: "10px",
          marginTop: "12px",
        }}>
          <AlertTriangle size={20} style={{ color: "var(--danger)", flexShrink: 0, marginTop: "1px" }} />
          <div style={{ flex: 1 }}>
            <p style={{ fontSize: "12.5px", fontWeight: 600, color: "var(--danger)", margin: "0 0 4px" }}>
              Extreme compression warning
            </p>
            <p style={{ fontSize: "12px", color: "var(--danger)", margin: 0, lineHeight: 1.5 }}>
              Rasterization may remove searchable text, accessibility information, hyperlinks, forms,
              annotations and digital signatures. Only use when a strict file-size limit leaves no alternative.
            </p>
          </div>
        </div>
      )}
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
        <div className="zd-tool-option-full">{isTargetMode ? targetSettings : levelSettings}</div>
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
    </>
  );

  const instructions = (
    <ToolInfoBlock
      title="Compression Notes"
      items={[
        "Target mode: ZipDrop automatically searches resolution, JPEG quality and resource settings to reach the requested KB size.",
        "1 KB = 1,000 bytes (decimal). The downloaded file is verified against the target before it is reported as achieved.",
        "If the target cannot be reached, the smallest valid result is returned and the result screen shows the actual size.",
        "Already-optimized PDFs and password-protected PDFs may not compress further.",
        "Extreme compression rasterizes pages and can remove searchable text, links, forms, annotations and signatures.",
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
  const targetNotAchieved = isTargetMode && targetAchieved === false;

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
            {isTargetMode && (
              <>
                <p style={{ fontSize: "11px", color: "var(--text-muted)", margin: 0 }}>
                  Target: {targetKb} KB ({stats.targetSizeBytes != null ? Math.round(stats.targetSizeBytes / 1000) : targetKb} KB)
                </p>
                <p style={{ fontSize: "11px", color: "var(--text-muted)", margin: 0 }}>
                  {targetAchieved ? "Target achieved" : "Target not achieved — smallest valid result returned"}
                </p>
              </>
            )}
            {!isTargetMode && (
              <p style={{ fontSize: "11px", color: "var(--text-muted)", margin: 0 }}>
                Level: {level.charAt(0).toUpperCase() + level.slice(1)}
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
      {targetNotAchieved && !allowExtreme && (
        <div style={{
          display: "flex",
          alignItems: "flex-start",
          gap: "10px",
          padding: "12px 16px",
          background: "var(--warning-light)",
          border: "1px solid rgba(214,158,46,0.20)",
          borderRadius: "10px",
          marginTop: "12px",
          animation: "slideUp 0.3s ease forwards",
        }}>
          <Info size={20} style={{ color: "var(--warning)", flexShrink: 0, marginTop: "1px" }} />
          <div style={{ flex: 1 }}>
            <p style={{ fontSize: "12.5px", fontWeight: 600, color: "var(--warning)", margin: "0 0 4px" }}>
              Target size not achieved
            </p>
            <p style={{ fontSize: "12px", color: "var(--warning)", margin: "0 0 8px", lineHeight: 1.5 }}>
              The requested {targetKb} KB limit could not be reached without harming readability. The smallest valid
              result ({formatBytes(stats.compressedSize)}) is ready to download.
            </p>
            <button
              onClick={() => setAllowExtreme(true)}
              className="btn-ghost"
              style={{
                fontSize: "12px",
                color: "var(--primary-teal)",
                border: "1px solid var(--border)",
                background: "transparent",
                borderRadius: "6px",
                padding: "6px 12px",
                cursor: "pointer",
              }}
            >
              Try extreme compression
            </button>
          </div>
        </div>
      )}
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
