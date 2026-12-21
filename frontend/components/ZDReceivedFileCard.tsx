"use client";
/* Dynamic user-file previews cannot use Next's static image optimizer. */
/* eslint-disable @next/next/no-img-element */

import React, { useEffect, useState, useRef } from "react";
import { getEditorKind, openFileInEditor } from "../utils/openFileInEditor";

const API = process.env.NEXT_PUBLIC_API_URL || "https://api.getzipdrop.com";

interface ReceivedFile {
  file_name: string;
  file_url: string;
  file_size?: number;
  mime_type?: string;
}

/* ─── Format helpers ─────────────────────────────────── */

function getExt(name: string) {
  return (name.split(".").pop() ?? "").toLowerCase();
}

function splitFileName(name: string) {
  const separator = Math.max(name.lastIndexOf("/"), name.lastIndexOf("\\"));
  const prefix = separator >= 0 ? name.slice(0, separator + 1) : "";
  const baseName = name.slice(separator + 1);
  const dot = baseName.lastIndexOf(".");
  if (dot > 0) return { base: `${prefix}${baseName.slice(0, dot)}`, extension: baseName.slice(dot) };
  return { base: `${prefix}${baseName}`, extension: "" };
}

function getFormatInfo(ext: string): {
  label: string;
  color: string;
  bg: string;
  category: "doc" | "sheet" | "code" | "image" | "pdf" | "other";
} {
  if (["docx", "doc", "txt", "md"].includes(ext))
    return { label: "Document", color: "var(--primary-teal)", bg: "var(--teal-light)", category: "doc" };
  if (["xlsx", "xls", "csv"].includes(ext))
    return { label: "Spreadsheet", color: "var(--secondary-blue)", bg: "var(--blue-light)", category: "sheet" };
  if (["py", "js", "ts", "jsx", "tsx", "json", "html", "css", "xml"].includes(ext))
    return { label: "Code", color: "var(--green-highlight)", bg: "var(--green-light)", category: "code" };
  if (["apng", "avif", "bmp", "gif", "heic", "heif", "ico", "jfif", "jpe", "jpeg", "jpg", "jxl", "png", "svg", "tif", "tiff", "webp"].includes(ext))
    return { label: "Image", color: "var(--purple-highlight)", bg: "var(--purple-light)", category: "image" };
  if (ext === "pdf")
    return { label: "PDF", color: "var(--secondary-blue)", bg: "var(--blue-light)", category: "pdf" };
  if (ext === "zip")
    return { label: "ZIP archive", color: "var(--orange-highlight)", bg: "var(--orange-light)", category: "other" };
  return { label: "File", color: "var(--text-secondary)", bg: "var(--editor-workspace)", category: "other" };
}

function formatSize(bytes?: number) {
  if (!bytes) return "Size unknown";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/* ─── Preview content fetcher ────────────────────────── */

function useFilePreview(file: ReceivedFile, enabled: boolean) {
  const [preview, setPreview] = useState<string | null>(null);
  const ext = getExt(file.file_name);

  useEffect(() => {
    const textable = ["txt", "md", "csv", "js", "ts", "jsx", "tsx", "py", "json", "html", "css"];
    if (!enabled || !textable.includes(ext)) return;
    fetch(file.file_url.startsWith("http") ? file.file_url : `${API}${file.file_url.startsWith("/") ? "" : "/"}${file.file_url}`)
      .then((r) => r.text())
      .then((t) => setPreview(t.split("\n").slice(0, 4).join("\n")))
      .catch(() => setPreview(null));
  }, [enabled, file.file_url, ext]);

  return preview;
}

/* ─── Forward popover ────────────────────────────────── */

function ForwardPopover({ file, onClose }: { file: ReceivedFile; onClose: () => void }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const url = file.file_url.startsWith("http") ? file.file_url : `${API}${file.file_url.startsWith("/") ? "" : "/"}${file.file_url}`;
        const source = await fetch(url);
        if (!source.ok) throw new Error("Could not read the received file");
        const blob = await source.blob();
        const form = new FormData();
        form.append("files", blob, file.file_name);
        const response = await fetch(`${API}/api/upload`, { method: "POST", body: form });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "Could not forward the file");
        if (cancelled) return;
        setCode(String(data.code || ""));
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not forward the file");
      } finally {
        if (!cancelled) setBusy(false);
      }
    })();
    return () => { cancelled = true; };
  }, [file.file_name, file.file_url]);

  const handleCopy = () => {
    navigator.clipboard.writeText(code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      style={{
        position: "absolute",
        bottom: "calc(100% + 8px)",
        left: "50%",
        transform: "translateX(-50%)",
        background: "var(--bg-card)",
        border: "1px solid var(--border)",
        borderRadius: "10px",
        padding: "10px 14px",
        zIndex: 20,
        whiteSpace: "nowrap",
        display: "flex",
        alignItems: "center",
        gap: "8px",
        fontSize: "12px",
        color: "var(--text-secondary)",
        boxShadow: "0 8px 24px rgba(var(--text-primary-rgb),0.12)",
        animation: "fadeInUp 0.18s ease",
      }}
    >
      <span>Forward code:</span>
      {busy ? (
        <span style={{ color: "var(--text-muted)" }}>Creating...</span>
      ) : error ? (
        <span style={{ color: "var(--danger)" }}>{error}</span>
      ) : (
        <>
          <span
            id="forward-code"
            style={{
              fontFamily: "var(--font-mono)",
              fontSize: "16px",
              fontWeight: 700,
              color: "var(--primary-teal)",
              letterSpacing: "0.08em",
            }}
          >
            {code}
          </span>
          <button
            id="btn-copy-forward-code"
            onClick={handleCopy}
            style={{
              fontSize: "11px",
              color: copied ? "var(--primary-teal)" : "var(--secondary-blue)",
              background: "none",
              border: "none",
              cursor: "pointer",
              textDecoration: "underline",
              fontFamily: "var(--font-sans)",
            }}
          >
            {copied ? "Copied!" : "Copy"}
          </button>
        </>
      )}
      <button
        onClick={onClose}
        style={{
          fontSize: "14px",
          color: "var(--text-muted)",
          background: "none",
          border: "none",
          cursor: "pointer",
          lineHeight: 1,
          padding: "0 2px",
        }}
      >
        ×
      </button>
    </div>
  );
}

/* ─── MAIN COMPONENT ─────────────────────────────────── */

export default function ZDReceivedFileCard({ file }: { file: ReceivedFile }) {
  const ext = getExt(file.file_name);
  const fileNameParts = splitFileName(file.file_name);
  const fmt = getFormatInfo(ext);
  const editorKind = getEditorKind(file);
  const [showPreview, setShowPreview] = useState(false);
  const preview = useFilePreview(file, showPreview);
  const [editLoading, setEditLoading] = useState(false);
  const [showForward, setShowForward] = useState(false);
  const forwardRef = useRef<HTMLDivElement>(null);
  const previewable = ["apng", "avif", "bmp", "gif", "heic", "heif", "ico", "jfif", "jpe", "jpeg", "jxl", "png", "svg", "tif", "tiff", "webp", "txt", "md", "csv", "js", "ts", "jsx", "tsx", "py", "json", "html", "css"].includes(ext);

  /* close popover on outside click */
  useEffect(() => {
    if (!showForward) return;
    const handler = (e: MouseEvent) => {
      if (forwardRef.current && !forwardRef.current.contains(e.target as Node)) {
        setShowForward(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [showForward]);

  const handleEdit = async () => {
    setEditLoading(true);
    try {
      await openFileInEditor({
        file_name: file.file_name,
        file_url: file.file_url,
        file_size: file.file_size,
        mime_type: file.mime_type,
      });
    } finally {
      setEditLoading(false);
    }
  };

  /* ── Preview section content ── */
  const renderPreview = () => {
    if (["apng", "avif", "bmp", "gif", "heic", "heif", "ico", "jfif", "jpe", "jpeg", "jpg", "jxl", "png", "svg", "tif", "tiff", "webp"].includes(ext)) {
      return (
        <img
          src={file.file_url.startsWith("http") ? file.file_url : `${API}${file.file_url.startsWith("/") ? "" : "/"}${file.file_url}`}
          alt="preview"
          style={{
            height: "80px",
            width: "100%",
            objectFit: "cover",
            borderRadius: "8px",
            display: "block",
          }}
        />
      );
    }
    if (preview) {
      const isMono = ["json", "js", "ts", "jsx", "tsx", "py", "html", "css"].includes(ext);
      return (
        <div
          style={{
            fontFamily: isMono ? "var(--font-mono)" : "var(--font-sans)",
            fontSize: "11px",
            color: "var(--text-secondary)",
            lineHeight: 1.7,
            WebkitMaskImage: "linear-gradient(to bottom, black 50%, transparent 100%)",
            maskImage: "linear-gradient(to bottom, black 50%, transparent 100%)",
            maxHeight: "60px",
            overflow: "hidden",
            whiteSpace: "pre-wrap",
            wordBreak: "break-all",
          }}
        >
          {preview}
        </div>
      );
    }
    if (["xlsx", "xls"].includes(ext)) {
      return (
        <p style={{ fontSize: "11px", color: "var(--text-secondary)" }}>
          Spreadsheet — Open &amp; Edit to view full contents
        </p>
      );
    }
    if (ext === "pdf") {
      return <p style={{ fontSize: "11px", color: "var(--text-secondary)" }}>PDF document — download to view</p>;
    }
    return null;
  };

  const previewContent = renderPreview();

  return (
    <div
      className="received-file-card"
      style={{
        background: "var(--bg-card)",
        border: "1px solid var(--border)",
        borderRadius: "16px",
        overflow: "visible",
        marginBottom: "16px",
        boxShadow: "0 1px 2px rgba(var(--text-primary-rgb),0.04)",
      }}
    >
      {/* ── HEADER ── */}
      <div
        className="received-file-header"
        style={{
          padding: "14px 18px",
          display: "flex",
          alignItems: "center",
          gap: "12px",
        }}
      >
        {/* Format badge icon */}
        <div
          style={{
            width: "36px",
            height: "36px",
            borderRadius: "9px",
            background: fmt.bg,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <span
            style={{
              fontFamily: "var(--font-mono)",
              fontSize: "9px",
              fontWeight: 700,
              color: fmt.color,
              textTransform: "uppercase",
              letterSpacing: "0.04em",
            }}
          >
            .{ext || "?"}
          </span>
        </div>

        {/* Name + size */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <p
            className="received-file-name"
            style={{
              fontWeight: 500,
              color: "var(--text-primary)",
              fontSize: "13px",
              minWidth: 0,
            }}
            title={file.file_name}
          >
            <span className="received-file-name-base">{fileNameParts.base}</span>
            {fileNameParts.extension && <span className="received-file-name-extension">{fileNameParts.extension}</span>}
          </p>
          <p style={{ fontSize: "11px", color: "var(--text-secondary)", marginTop: "2px" }}>
            {fmt.label} · {formatSize(file.file_size)}
          </p>
        </div>

        {/* Format pill */}
        <span
          style={{
            flexShrink: 0,
            padding: "3px 10px",
            borderRadius: "20px",
            background: fmt.bg,
            color: fmt.color,
            border: "1px solid var(--border)",
            fontSize: "10px",
            fontWeight: 600,
            letterSpacing: "0.05em",
            textTransform: "uppercase",
          }}
        >
          .{ext.toUpperCase()} · {fmt.label}
        </span>
      </div>

      {/* ── PREVIEW ── */}
      {previewable && (
        <div className="received-file-preview-toggle-wrap" style={{ padding: "0 12px 8px" }}>
          <button
            type="button"
            className="btn-ghost received-file-preview-toggle"
            onClick={() => setShowPreview((visible) => !visible)}
            aria-expanded={showPreview}
            style={{ padding: "5px 8px", fontSize: "11px" }}
          >
            {showPreview ? "Hide preview" : "Preview"}
          </button>
        </div>
      )}
      {showPreview && previewContent && (
        <div
          className="received-file-preview"
          style={{
            padding: "10px 18px",
            borderTop: "1px solid var(--border)",
          }}
        >
          {previewContent}
        </div>
      )}

      {/* ── ACTIONS ── */}
      <div
        className="received-file-actions"
        style={{
          padding: "12px 18px",
          borderTop: "1px solid var(--border)",
          display: "flex",
          gap: "8px",
        }}
      >
        {/* Download */}
        <a
          href={file.file_url.startsWith("http") ? file.file_url : `${API}${file.file_url.startsWith("/") ? "" : "/"}${file.file_url}`}
          target="_blank"
          rel="noopener noreferrer"
          download={file.file_name}
          style={{
            flex: 1,
            padding: "9px",
            borderRadius: "9px",
            background: "var(--secondary-blue)",
            color: "#FFFFFF",
            border: "none",
            fontFamily: "var(--font-sans)",
            fontWeight: 700,
            fontSize: "12px",
            cursor: "pointer",
            textDecoration: "none",
            textAlign: "center",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "5px",
          }}
        >
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>
          </svg>
          Download
        </a>

        {editorKind && (
          <button
            onClick={handleEdit}
            disabled={editLoading}
            style={{
              flex: 1,
              padding: "9px",
              borderRadius: "9px",
              background: "var(--bg-card)",
              color: editLoading ? "var(--text-muted)" : "var(--text-secondary)",
              border: "1px solid var(--border)",
              fontFamily: "var(--font-sans)",
              fontWeight: 600,
              fontSize: "12px",
              cursor: editLoading ? "wait" : "pointer",
              transition: "border-color 0.2s, color 0.2s",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "5px",
            }}
            onMouseEnter={(e) => {
              if (!editLoading) {
                (e.currentTarget as HTMLButtonElement).style.borderColor = "var(--primary-teal)";
                (e.currentTarget as HTMLButtonElement).style.color = "var(--primary-teal)";
              }
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLButtonElement).style.borderColor = "var(--border)";
              (e.currentTarget as HTMLButtonElement).style.color = editLoading ? "var(--text-muted)" : "var(--text-secondary)";
            }}
          >
            ✏ {editLoading ? "Opening…" : editorKind === "image" ? "Edit Image" : "Open in Editor"}
          </button>
        )}

        {/* Forward */}
        <div ref={forwardRef} style={{ flex: 1, position: "relative" }}>
          <button
            id="btn-forward"
            onClick={() => setShowForward((v) => !v)}
            style={{
              width: "100%",
              padding: "9px",
              borderRadius: "9px",
              background: "var(--bg-card)",
              color: showForward ? "var(--secondary-blue)" : "var(--text-secondary)",
              border: `1px solid ${showForward ? "var(--secondary-blue)" : "var(--border)"}`,
              fontFamily: "var(--font-sans)",
              fontWeight: 600,
              fontSize: "12px",
              cursor: "pointer",
              transition: "border-color 0.2s, color 0.2s",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "5px",
            }}
            onMouseEnter={(e) => {
              if (!showForward) {
                (e.currentTarget as HTMLButtonElement).style.borderColor = "var(--secondary-blue)";
                (e.currentTarget as HTMLButtonElement).style.color = "var(--secondary-blue)";
              }
            }}
            onMouseLeave={(e) => {
              if (!showForward) {
                (e.currentTarget as HTMLButtonElement).style.borderColor = "var(--border)";
                (e.currentTarget as HTMLButtonElement).style.color = "var(--text-secondary)";
              }
            }}
          >
            ↗ Forward
          </button>

          {showForward && (
            <ForwardPopover file={file} onClose={() => setShowForward(false)} />
          )}
        </div>
      </div>
    </div>
  );
}
