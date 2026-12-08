"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { uploadFile } from "../utils/api";
import { MAX_SHARE_BYTES } from "@/lib/sharePolicy";

interface UploadedFile {
  file_name: string;
  file_url?: string;
}

function UploadIcon({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
      <polyline points="17 8 12 3 7 8" />
      <line x1="12" y1="3" x2="12" y2="15" />
    </svg>
  );
}
function FileIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
      <polyline points="14 2 14 8 20 8" />
    </svg>
  );
}
function XIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}
function CheckIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}
function CopyIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
      <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
    </svg>
  );
}

function formatBytes(bytes: number): string {
  if (bytes < 1000) return `${bytes} B`;
  if (bytes < 1_000_000) return `${(bytes / 1000).toFixed(1)} KB`;
  if (bytes < MAX_SHARE_BYTES) return `${(bytes / 1_000_000).toFixed(1)} MB`;
  return `${(bytes / MAX_SHARE_BYTES).toFixed(2)} GB`;
}
function formatRemaining(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60).toString().padStart(2, "0");
  const s = (total % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

export default function FileUpload() {
  const [files, setFiles] = useState<File[]>([]);
  const [code, setCode] = useState("");
  const [links, setLinks] = useState<UploadedFile[]>([]);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [remainingMs, setRemainingMs] = useState<number>(15 * 60 * 1000);
  const inputRef = useRef<HTMLInputElement>(null);
  const uploadController = useRef<AbortController | null>(null);
  const totalSize = files.reduce((sum, file) => sum + file.size, 0);
  const overLimit = totalSize > MAX_SHARE_BYTES;
  useEffect(() => () => uploadController.current?.abort(), []);

  useEffect(() => {
    if (!expiresAt) return;
    const tick = () => setRemainingMs(Math.max(0, expiresAt - Date.now()));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [expiresAt]);

  const addFiles = useCallback((incoming: File[]) => {
    setFiles((prev) => {
      const existing = new Set(prev.map((f) => f.name + f.size + f.lastModified));
      const fresh = incoming.filter((f) => !existing.has(f.name + f.size + f.lastModified));
      return [...prev, ...fresh];
    });
    setError("");
  }, []);

  const removeFile = (index: number) => setFiles((prev) => prev.filter((_, i) => i !== index));

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    addFiles(Array.from(e.dataTransfer.files));
  }, [addFiles]);

  const copyCode = async () => {
    if (!code) return;
    try { await navigator.clipboard.writeText(code); }
    catch {
      const el = document.createElement("textarea"); el.value = code; document.body.appendChild(el); el.select(); document.execCommand("copy"); document.body.removeChild(el);
    }
    setCopied(true); setTimeout(() => setCopied(false), 1500);
  };

  const handleUpload = async () => {
    if (files.length === 0) { setError("Please select at least one file."); return; }
    if (overLimit || uploadController.current) return;
    const controller = new AbortController();
    uploadController.current = controller;
    setLoading(true); setError(""); setProgress(0); setCode(""); setLinks([]); setExpiresAt(null);
    try {
      const formData = new FormData();
      files.forEach((file) => formData.append("files", file));
      const data = await uploadFile(formData, setProgress, controller.signal);
      setCode(data.code);
      setLinks(data.files || []);
      setExpiresAt(Date.now() + 15 * 60 * 1000);
      setRemainingMs(15 * 60 * 1000);
      setProgress(100);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed. Please try again.");
    } finally {
      uploadController.current = null;
      setLoading(false);
    }
  };

  const expired = Boolean(expiresAt) && remainingMs <= 0;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      <div className={`drag-zone ${dragging ? "dragging" : ""}`} onDragOver={(e) => { e.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={handleDrop} onClick={() => inputRef.current?.click()} style={{ cursor: "pointer" }}>
        <input ref={inputRef} type="file" multiple style={{ display: "none" }} onChange={(e) => addFiles(Array.from(e.target.files || []))} />
        <div style={{ color: dragging ? "var(--primary-teal)" : "var(--text-muted)", transition: "color 0.2s ease" }}><UploadIcon /></div>
        <p style={{ fontSize: "14px", fontWeight: 500, color: dragging ? "var(--primary-teal)" : "var(--text-secondary)", transition: "color 0.2s ease", textAlign: "center" }}>{dragging ? "Release to drop files" : "Drag & drop files here"}</p>
        <p style={{ fontSize: "12px", color: "var(--text-muted)" }}>or click to browse · up to 1 GB total per share</p>
      </div>

      {files.length > 0 && (
        <div className="animate-slideUp">
          <p className="section-label" style={{ marginBottom: "8px" }}>{files.length} file{files.length !== 1 ? "s" : ""} selected · {formatBytes(totalSize)} total</p>
          <div className="file-list">
            {files.map((file, index) => (
              <div key={`${file.name}-${file.size}-${index}`} className="file-item">
                <span style={{ color: "var(--primary-teal)", flexShrink: 0 }}><FileIcon /></span>
                <span style={{ flex: 1, fontSize: "13px", color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{file.name}</span>
                <span style={{ fontSize: "11px", color: "var(--text-muted)", flexShrink: 0 }}>{formatBytes(file.size)}</span>
                <button onClick={(e) => { e.stopPropagation(); removeFile(index); }} className="btn-ghost" style={{ padding: "4px", borderRadius: "6px", flexShrink: 0 }} aria-label={`Remove ${file.name}`}><XIcon /></button>
              </div>
            ))}
          </div>
        </div>
      )}

      {loading && (
        <div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", color: "var(--text-secondary)", marginBottom: 6 }}>
            <span>Uploading securely...</span><span>{progress}%</span>
          </div>
          <div style={{ height: 8, background: "var(--border)", borderRadius: 999, overflow: "hidden" }}>
            <div style={{ width: `${progress}%`, height: "100%", background: "var(--primary-teal)", transition: "width 0.2s ease" }} />
          </div>
        </div>
      )}

      {error && <p style={{ fontSize: "12px", color: "var(--danger)", padding: "8px 12px", background: "var(--danger-light)", border: "1px solid rgba(214,69,69,0.20)", borderRadius: "8px" }}>{error}</p>}

      {loading && <button type="button" className="btn-ghost" onClick={() => uploadController.current?.abort()}>Cancel upload</button>}
      {overLimit && <p role="alert">Combined file size exceeds the 1 GB limit per share.</p>}
      <button className="btn-cyan" onClick={handleUpload} disabled={loading || overLimit || files.length === 0} style={{ padding: "13px 24px", width: "100%", opacity: loading || overLimit || files.length === 0 ? 0.5 : 1, cursor: loading || overLimit || files.length === 0 ? "not-allowed" : "pointer" }}>
        <span className="shimmer" />
        {loading ? (<><div className="spinner" />Uploading {progress}%</>) : (<><UploadIcon />Upload &amp; Share</>)}
      </button>

      {code && (
        <div className="animate-scaleIn" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <div className="divider" />
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <p className="section-label">Your share code</p>
            <span style={{ display: "flex", alignItems: "center", gap: 4, fontSize: "11px", color: expired ? "var(--danger)" : "var(--primary-teal)" }}>{expired ? "Expired" : <><CheckIcon size={13} /> Active</>}</span>
          </div>
          <div className="code-display" aria-label="Share code">
            {code.split("").map((digit, i) => (<div key={i} className="code-digit" style={{ animationDelay: `${i * 0.08}s` }}>{digit}</div>))}
          </div>
          <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap" }}>
            <button className="btn-ghost" onClick={copyCode} style={{ padding: "8px 12px" }}><CopyIcon /> {copied ? "Copied" : "Copy Code"}</button>
            <div style={{ padding: "8px 12px", borderRadius: 8, border: "1px solid var(--border)", fontSize: 12, color: expired ? "var(--danger)" : "var(--text-secondary)" }}>Expires in {formatRemaining(remainingMs)}</div>
          </div>
          <p style={{ fontSize: "12px", color: "var(--text-muted)", textAlign: "center" }}>Share this four-character code (A–Z, 0–9). Files travel over HTTPS and use server-managed encryption at rest. Access ends after 15 minutes, and scheduled cleanup deletes the stored files.</p>
          {links.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <p className="section-label">Uploaded files</p>
              {links.map((file, index) => (
                <div key={index} className="file-item">
                  <span style={{ color: "var(--primary-teal)" }}><FileIcon /></span>
                  <span style={{ flex: 1, fontSize: "13px", color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{file.file_name}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
