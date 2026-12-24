"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { UploadSources, UploadDropContent } from "./UploadSources";
import { uploadFile } from "../utils/api";
import { MAX_SHARE_BYTES } from "@/lib/sharePolicy";
import { startP2PSender, type P2PProgress, type P2PReceiverSummary, type P2PState } from "@/utils/p2p";
import { cleanupImportedFile, cleanupImportedFiles, refreshImportedFile, refreshImportedFileForStreaming } from "@/utils/importedFileLifecycle";
import { droppedShareSources, folderPickerSources, importedShareSources, validateFolder, FolderSizeError, type ShareSources } from "../../shared/folderShare";
import { prepareFolderZip } from "@/lib/folderZip";

interface UploadedFile {
  file_name: string;
  file_url?: string;
}

type ShareFile = File & { relativePath: string };
const folderInputAttributes = { webkitdirectory: "", directory: "" } as Record<string, string>;

function normaliseRelativePath(value: string): string | null {
  const raw = value.replace(/\\/g, "/").trim();
  if (!raw || raw.startsWith("/") || /^[A-Za-z]:\//.test(raw)) return null;
  const parts = raw.split("/").filter(Boolean);
  if (parts.some((part) => part === "." || part === ".." || part.includes("\0"))) return null;
  return parts.join("/").slice(0, 1024) || null;
}

function withRelativePath(file: File, relativePath?: string): ShareFile | null {
  const safePath = normaliseRelativePath(relativePath || (file as ShareFile).relativePath || (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name);
  if (!safePath) return null;
  Object.defineProperty(file, "relativePath", { configurable: true, value: safePath });
  return file as ShareFile;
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
function FolderIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M3 7.5a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <path d="M3 10h18" />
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
function ArchiveIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <path d="M4 4h16v16H4z" /><path d="M8 4v3h2V4m2 0v3h2V4m2 0v3h2V4M10 12h4m-3 3h2" />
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
  const [files, setFiles] = useState<ShareFile[]>([]);
  const filesRef = useRef<ShareFile[]>([]);
  const [code, setCode] = useState("");
  const [links, setLinks] = useState<UploadedFile[]>([]);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [remainingMs, setRemainingMs] = useState<number>(15 * 60 * 1000);
  const [directDialog, setDirectDialog] = useState(false);
  const [portalReady, setPortalReady] = useState(false);
  const [directState, setDirectState] = useState<P2PState | null>(null);
  const [directProgress, setDirectProgress] = useState<P2PProgress | null>(null);
  const [directReceivers, setDirectReceivers] = useState<P2PReceiverSummary[]>([]);
  const directCancel = useRef<(() => void) | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const uploadController = useRef<AbortController | null>(null);
  const folderController = useRef<AbortController | null>(null);
  const preparedArchives = useRef(new WeakSet<File>());
  const [folderStatus, setFolderStatus] = useState<{ phase: string; progress?: number } | null>(null);
  const [folderLimitError, setFolderLimitError] = useState(false);
  const totalSize = files.reduce((sum, file) => sum + file.size, 0);
  filesRef.current = files;
  const overLimit = totalSize > MAX_SHARE_BYTES;
  const setFolderInputRef = useCallback((node: HTMLInputElement | null) => {
    folderInputRef.current = node;
    const input = node as (HTMLInputElement & { webkitdirectory?: boolean }) | null;
    if (!input) return;
    input.setAttribute("webkitdirectory", "");
    input.setAttribute("directory", "");
    input.webkitdirectory = true;
  }, []);
  useEffect(() => () => {
    uploadController.current?.abort();
    folderController.current?.abort();
    directCancel.current?.();
    void cleanupImportedFiles(filesRef.current);
  }, []);
  useEffect(() => { setPortalReady(true); }, []);
  useEffect(() => {
    if (!directDialog) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previousOverflow; };
  }, [directDialog]);
  useEffect(() => {
    const input = folderInputRef.current as (HTMLInputElement & { webkitdirectory?: boolean }) | null;
    if (!input) return;
    input.setAttribute("webkitdirectory", "");
    input.setAttribute("directory", "");
    input.webkitdirectory = true;
  }, []);

  useEffect(() => {
    if (!expiresAt) return;
    const tick = () => setRemainingMs(Math.max(0, expiresAt - Date.now()));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [expiresAt]);

  const addFiles = useCallback((incoming: File[]) => {
    setFiles((prev) => {
      const existing = new Set(prev.map((f) => `${f.relativePath}:${f.size}:${f.lastModified}`));
      const paths = new Set(prev.map((f) => f.relativePath));
      const fresh: ShareFile[] = [];
      for (const source of incoming) {
        const file = withRelativePath(source);
        if (!file) continue;
        let relativePath = file.relativePath;
        const key = () => `${relativePath}:${file.size}:${file.lastModified}`;
        if (existing.has(key())) continue;
        if (paths.has(relativePath)) {
          const dot = relativePath.lastIndexOf(".");
          const stem = dot > relativePath.lastIndexOf("/") ? relativePath.slice(0, dot) : relativePath;
          const extension = dot > relativePath.lastIndexOf("/") ? relativePath.slice(dot) : "";
          let suffix = 2;
          while (paths.has(`${stem} (${suffix})${extension}`)) suffix++;
          relativePath = `${stem} (${suffix})${extension}`;
          Object.defineProperty(file, "relativePath", { configurable: true, value: relativePath });
        }
        paths.add(relativePath); existing.add(key()); fresh.push(file);
      }
      return [...prev, ...fresh];
    });
    setError("");
    setFolderLimitError(false);
  }, []);

  const prepareSources = useCallback(async (getSources: (signal: AbortSignal) => Promise<ShareSources> | ShareSources) => {
    if (folderController.current || uploadController.current || directCancel.current) return;
    const controller = new AbortController();
    folderController.current = controller;
    setFolderStatus({ phase: "Preparing folder..." }); setError(""); setFolderLimitError(false);
    let sources: ShareSources | undefined;
    try {
      sources = await getSources(controller.signal);
      controller.signal.throwIfAborted();
      for (const folder of sources.folders) validateFolder(folder);
      const archives: File[] = [];
      for (const folder of sources.folders) {
        const entries = [];
        for (const entry of folder.entries) {
          controller.signal.throwIfAborted();
          entries.push(entry.file ? { ...entry, file: await refreshImportedFileForStreaming(entry.file) } : entry);
        }
        setFolderStatus({ phase: "Compressing folder..." });
        const archive = await prepareFolderZip({ ...folder, entries }, controller.signal,
          progress => setFolderStatus({ phase: "Compressing folder...", progress }));
        preparedArchives.current.add(archive); archives.push(archive);
      }
      controller.signal.throwIfAborted();
      addFiles([...sources.files, ...archives]);
    } catch (error) {
      if (!controller.signal.aborted) {
        if (error instanceof FolderSizeError) setFolderLimitError(true);
        else setError(error instanceof Error ? error.message : "Could not prepare the folder.");
      }
    } finally {
      if (sources) await cleanupImportedFiles(sources.folders.flatMap(folder => folder.entries.flatMap(entry => entry.file ? [entry.file] : [])));
      if (folderController.current === controller) { folderController.current = null; setFolderStatus(null); }
    }
  }, [addFiles]);

  const removeFile = (index: number) => {
    const removed = files[index];
    if (!loading) void cleanupImportedFile(removed);
    setFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleDrop = useCallback(async (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const transfer = e.dataTransfer;
    await prepareSources(signal => droppedShareSources(transfer, signal));
  }, [prepareSources]);

  const handleChooseFolder = useCallback(() => {
    const input = folderInputRef.current as (HTMLInputElement & { webkitdirectory?: boolean }) | null;
    if (!input) { setError("Folder selection is not supported in this browser. Drag the folder here instead."); return; }
    input.setAttribute("webkitdirectory", "");
    input.setAttribute("directory", "");
    input.webkitdirectory = true;
    if (!input.hasAttribute("webkitdirectory") || input.webkitdirectory !== true) {
      setError("Folder selection is not supported in this browser. Drag the folder here instead.");
      return;
    }
    input.click();
  }, []);

  const handleFileInputChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    addFiles(Array.from(event.currentTarget.files || []));
    event.currentTarget.value = "";
  }, [addFiles]);

  const handleFolderInputChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.currentTarget.files || []);
    event.currentTarget.value = "";
    if (selected.length) void prepareSources(() => ({ files: [], folders: folderPickerSources(selected) }));
  }, [prepareSources]);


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
    if (overLimit) { setDirectDialog(true); return; }
    if (uploadController.current) return;
    const controller = new AbortController();
    uploadController.current = controller;
    setLoading(true); setError(""); setProgress(0); setCode(""); setLinks([]); setExpiresAt(null);
    try {
      const formData = new FormData();
      for (const file of files) {
        controller.signal.throwIfAborted();
        formData.append("files", await refreshImportedFile(file), file.relativePath);
      }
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

  const startDirectTransfer = async () => {
    setDirectDialog(false); setLoading(true); setError(""); setCode(""); setLinks([]); setExpiresAt(null); setDirectState("connecting"); setDirectProgress(null); setDirectReceivers([]);
    try {
      // startP2PSender resolves only after the signalling server acknowledges
      // registration. Do not display a code before that acknowledgement.
      const session = await startP2PSender(
        files,
        setDirectState,
        setDirectProgress,
        (error) => { setError(error.message); setDirectProgress(null); },
        undefined,
        (cancel) => { directCancel.current = cancel; },
        (receivers) => {
          setDirectReceivers(receivers);
          if (receivers.some((receiver) => receiver.state === "connecting" || receiver.state === "transferring")) setError("");
          if (receivers.length > 0 && receivers.every((receiver) => receiver.state === "completed" || receiver.state === "disconnected")) setDirectProgress(null);
        },
      );
      setCode(session.code);
      directCancel.current = session.cancel;
      try {
        await session.completion;
      } catch (error) {
        setError(error instanceof Error ? error.message : "Direct transfer could not be completed.");
        setDirectState("disconnected");
      }
    } catch (err) { setError(err instanceof Error ? err.message : "Direct transfer could not be started."); setDirectState("disconnected"); }
    finally { setLoading(false); }
  };

  const cancelDirectTransfer = () => { directCancel.current?.(); directCancel.current = null; setCode(""); setDirectState(null); setDirectProgress(null); setDirectReceivers([]); setDirectDialog(false); setLoading(false); };

  const expired = Boolean(expiresAt) && remainingMs <= 0;
  const folderNames = Array.from(new Set(files.map((file) => file.relativePath.split("/")[0]).filter((name, index, names) => names.indexOf(name) === index && files.some((file) => file.relativePath.includes("/")))));
  const activeDirectReceivers = directReceivers.filter((receiver) => receiver.state === "connecting" || receiver.state === "transferring").length;
  const queuedDirectReceivers = directReceivers.filter((receiver) => receiver.state === "queued").length;
  const directTransferCompleted = directReceivers.length > 0 && directReceivers.every((receiver) => receiver.state === "completed");
  const directReceiverStateLabel = (state: P2PReceiverSummary["state"]) => ({ queued: "Waiting for capacity", connecting: "Connecting", transferring: "Transferring", completed: "Completed", disconnected: "Disconnected" }[state]);

  return (
    <div className="share-file-upload" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      <input ref={inputRef} type="file" multiple tabIndex={-1} aria-hidden="true" style={{ position: "fixed", width: 1, height: 1, opacity: 0, pointerEvents: "none" }} onChange={handleFileInputChange} />
      <input {...folderInputAttributes} ref={setFolderInputRef} type="file" multiple tabIndex={-1} aria-hidden="true" style={{ position: "fixed", width: 1, height: 1, opacity: 0, pointerEvents: "none" }} onChange={handleFolderInputChange} />
      <UploadSources onFiles={() => inputRef.current?.click()} onFolder={handleChooseFolder} onImport={incoming => {
        const sources = importedShareSources(incoming);
        if (sources.folders.length) void prepareSources(() => sources); else addFiles(incoming);
      }} onFolderImport={(incoming, directories) => {
        void prepareSources(() => importedShareSources(incoming, directories));
      }} disabled={loading || !!folderStatus} multiple folders/>
      <button type="button" className={`drag-zone universal-drop ${dragging ? "dragging" : ""}`} onDragOver={(e) => { e.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={handleDrop} onClick={() => inputRef.current?.click()}>
        <UploadDropContent />
      </button>
      {folderStatus && <div role="status" style={{ fontSize: 13, color: "var(--text-secondary)", display: "grid", gap: 8 }}>
        <span>{folderStatus.phase} {folderStatus.progress !== undefined && `${folderStatus.progress}%`}</span>
        {folderStatus.progress !== undefined && <progress max={100} value={folderStatus.progress} />}
        <button type="button" className="btn-ghost" onClick={() => folderController.current?.abort()}>Cancel preparation</button>
      </div>}
      {folderLimitError && <div role="alert" style={{ color: "var(--danger)", background: "var(--danger-light)", padding: 12, borderRadius: 8 }}>
        <strong>File size limit exceeded</strong><p>The selected folder or total upload size exceeds the maximum supported limit. Please select a smaller folder or remove some files.</p>
      </div>}
      {files.length > 0 && (
        <div className="animate-slideUp share-uploaded-files">
          <p className="section-label" style={{ marginBottom: "8px" }}>{folderNames.length > 0 && <>{folderNames.join(", ")} · </>}{files.length} file{files.length !== 1 ? "s" : ""} selected · {formatBytes(totalSize)} total</p>
          <div className={`file-list share-uploaded-list${files.length >= 3 ? " share-uploaded-list--three-rows" : ""}`} aria-label="Selected files">
            {files.map((file, index) => (
              <div key={`${file.relativePath}-${file.size}-${index}`} className="file-item">
                <span style={{ color: /\.zip$/i.test(file.name) ? "var(--orange-highlight)" : "var(--primary-teal)", flexShrink: 0 }}>{/\.zip$/i.test(file.name) ? <ArchiveIcon /> : <FileIcon />}</span>
                <span title={file.relativePath} style={{ flex: 1, fontSize: "13px", color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{file.relativePath}</span>
                <span style={{ fontSize: "11px", color: "var(--text-muted)", flexShrink: 0 }}>{preparedArchives.current.has(file) ? "ZIP · " : ""}{formatBytes(file.size)}</span>
                <button onClick={(e) => { e.stopPropagation(); removeFile(index); }} className="btn-ghost" style={{ padding: "4px", borderRadius: "6px", flexShrink: 0 }} aria-label={`Remove ${file.name}`}><XIcon /></button>
              </div>
            ))}
          </div>
        </div>
      )}

      {loading && !directState && (
        <div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", color: "var(--text-secondary)", marginBottom: 6 }}><span>{files.some(file => preparedArchives.current.has(file)) ? "Uploading ZIP..." : "Uploading securely..."}</span><span>{progress}%</span></div>
          <div style={{ height: 8, background: "var(--border)", borderRadius: 999, overflow: "hidden" }}><div style={{ width: `${progress}%`, height: "100%", background: "var(--primary-teal)", transition: "width 0.2s ease" }} /></div>
        </div>
      )}

      {error && <p style={{ fontSize: "12px", color: "var(--danger)", padding: "8px 12px", background: "var(--danger-light)", border: "1px solid rgba(214,69,69,0.20)", borderRadius: "8px" }}>{error}</p>}

      {loading && (directState ? <button type="button" className="btn-ghost" onClick={cancelDirectTransfer} style={{ width: "100%", minHeight: 46, padding: "12px 18px", border: "1px solid var(--danger)", color: "var(--danger)", background: "transparent", fontWeight: 600 }}>Cancel direct transfer</button> : <button type="button" className="btn-ghost" onClick={() => uploadController.current?.abort()} style={{ width: "100%", minHeight: 46, padding: "12px 18px" }}>Cancel upload</button>)}
      {directReceivers.length > 0 && <div style={{ display: "flex", flexDirection: "column", gap: 12, padding: "16px", borderRadius: 12, border: "1px solid var(--border)", background: "var(--bg-card)", color: "var(--text-secondary)", fontSize: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}><strong style={{ color: "var(--text-primary)", fontSize: 14 }}>{activeDirectReceivers} active receiver{activeDirectReceivers === 1 ? "" : "s"}{queuedDirectReceivers > 0 ? ` · ${queuedDirectReceivers} waiting` : ""}</strong><span style={{ color: directTransferCompleted ? "var(--primary-teal)" : "var(--text-muted)" }}>{directTransferCompleted ? "Transfer complete" : directState === "waiting" ? "Ready for another receiver" : "Direct transfer"}</span></div>
        {directProgress && <div style={{ display: "flex", flexDirection: "column", gap: 8, padding: "12px", borderRadius: 10, background: "var(--editor-workspace)", border: "1px solid var(--border)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8, color: "var(--text-primary)", fontWeight: 600 }}><span>{directProgress.fileName}</span><span>{Math.round((directProgress.transferredBytes / Math.max(1, directProgress.totalBytes)) * 100)}%</span></div>
          <div style={{ height: 8, background: "var(--border)", borderRadius: 999, overflow: "hidden" }}><div style={{ width: `${Math.min(100, (directProgress.transferredBytes / Math.max(1, directProgress.totalBytes)) * 100)}%`, height: "100%", background: "var(--primary-teal)", transition: "width 0.2s ease" }} /></div>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", color: "var(--text-muted)" }}><span>{formatBytes(directProgress.transferredBytes)} of {formatBytes(directProgress.totalBytes)}</span><span>{formatBytes(directProgress.speedBytesPerSecond)}/s</span><span>{formatRemaining(directProgress.etaSeconds * 1000)} remaining</span></div>
        </div>}
        {directReceivers.map((receiver, index) => {
          const receiverProgress = receiver.progress;
          const percent = receiverProgress ? Math.round((receiverProgress.transferredBytes / Math.max(1, receiverProgress.totalBytes)) * 100) : 0;
          return <div key={receiver.receiverId} style={{ display: "flex", flexDirection: "column", gap: 6, padding: "10px 12px", borderRadius: 10, background: "var(--editor-workspace)", border: "1px solid var(--border)" }}><div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><span style={{ color: "var(--text-primary)", fontWeight: 600 }}>Receiver {index + 1}</span><span style={{ color: receiver.state === "disconnected" ? "var(--danger)" : receiver.state === "completed" ? "var(--primary-teal)" : "var(--text-secondary)" }}>{directReceiverStateLabel(receiver.state)}</span></div>{receiverProgress && receiver.state === "transferring" && <span style={{ color: "var(--text-muted)" }}>{percent}% complete</span>}</div>;
        })}
      </div>}
      <button className="btn-cyan" onClick={handleUpload} disabled={loading || !!folderStatus || files.length === 0} style={{ marginTop: "4px", padding: "13px 24px", width: "100%", opacity: loading || folderStatus || files.length === 0 ? 0.5 : 1, cursor: loading || folderStatus || files.length === 0 ? "not-allowed" : "pointer" }}>
        <span className="shimmer" />
        {loading ? (<>{!directTransferCompleted && <div className="spinner" />}{directState ? (directTransferCompleted ? "Transfer complete — ready for another receiver" : directState === "waiting" ? "Waiting for receiver…" : directState === "connecting" ? "Connecting directly…" : "Transferring…") : `Uploading ${progress}%`}</>) : (<><UploadIcon />Upload &amp; Share</>)}
      </button>

      {code && (
        <div className="animate-scaleIn" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          {files.some(file => preparedArchives.current.has(file)) && <p role="status">Folder shared successfully.</p>}
          <div className="divider" />
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <p className="section-label">Your share code</p>
            <span style={{ display: "flex", alignItems: "center", gap: 4, fontSize: "11px", color: expired || directState === "disconnected" ? "var(--danger)" : "var(--primary-teal)" }}>{expired ? "Expired" : directState === "completed" ? "Completed" : directState === "disconnected" ? "Disconnected" : <><CheckIcon size={13} /> Active</>}</span>
          </div>
          <div className="code-display" aria-label="Share code">
            {code.split("").map((digit, i) => (<div key={i} className="code-digit" style={{ animationDelay: `${i * 0.08}s` }}>{digit}</div>))}
          </div>
          <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap" }}>
            <button className="btn-ghost" onClick={copyCode} style={{ padding: "8px 12px" }}><CopyIcon /> {copied ? "Copied" : "Copy Code"}</button>
            {!directState && <div style={{ padding: "8px 12px", borderRadius: 8, border: "1px solid var(--border)", fontSize: 12, color: expired ? "var(--danger)" : "var(--text-secondary)" }}>Expires in {formatRemaining(remainingMs)}</div>}
          </div>
          <p style={{ fontSize: "12px", color: "var(--text-muted)", textAlign: "center" }}>{directState ? (directTransferCompleted ? "Transfer complete. This code remains active while this tab stays open, so another receiver can join." : "Direct transfer stays active while this tab remains open. Keep both devices connected until the transfer completes.") : "Share files using a four-character code. Files travel over HTTPS and use server-managed encryption at rest. Access ends after 15 minutes. Scheduled cleanup attempts file removal and retries failures."}</p>
          {links.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <p className="section-label">Uploaded files</p>
              {links.map((file, index) => (
                <div key={index} className="file-item">
                  <span style={{ color: "var(--primary-teal)" }}><FileIcon /></span>
                  <span title={file.file_name} style={{ flex: 1, minWidth: 0, fontSize: "13px", color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{file.file_name}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {directDialog && portalReady && createPortal(<div role="dialog" aria-modal="true" aria-labelledby="direct-transfer-title" style={{ position: "fixed", inset: 0, zIndex: 10000, background: "rgba(15,31,45,.52)", display: "grid", placeItems: "center", padding: 16, overflowY: "auto" }}>
        <div className="glass-card" style={{ maxWidth: 680, width: "100%", padding: "24px 30px", display: "flex", flexDirection: "column", gap: 14, border: "1px solid rgba(var(--brand-rgb),.2)", boxShadow: "0 24px 70px rgba(15,58,74,.22)" }}>
          <div style={{ display: "flex", alignItems: "flex-start", gap: 14 }}><div style={{ width: 46, height: 46, flexShrink: 0, display: "grid", placeItems: "center", borderRadius: 14, background: "var(--teal-light)", color: "var(--primary-teal)" }}><UploadIcon size={24} /></div><div><h2 id="direct-transfer-title" style={{ margin: 0, fontSize: 22, lineHeight: 1.2, color: "var(--text-primary)" }}>Direct transfer required</h2><p style={{ margin: "6px 0 0", color: "var(--text-muted)", fontSize: 13 }}>Your files will move directly between the two browsers.</p></div></div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}><div style={{ padding: "12px 14px", borderRadius: 10, background: "var(--editor-workspace)", border: "1px solid var(--border)" }}><span style={{ display: "block", color: "var(--text-muted)", fontSize: 11, marginBottom: 4 }}>Files</span><strong style={{ color: "var(--text-primary)", fontSize: 16 }}>{files.length} {files.length === 1 ? "file" : "files"}</strong></div><div style={{ padding: "12px 14px", borderRadius: 10, background: "var(--editor-workspace)", border: "1px solid var(--border)" }}><span style={{ display: "block", color: "var(--text-muted)", fontSize: 11, marginBottom: 4 }}>Total size</span><strong style={{ color: "var(--text-primary)", fontSize: 16 }}>{formatBytes(totalSize)}</strong></div></div>
          <p style={{ margin: 0, color: "var(--text-secondary)", lineHeight: 1.5, fontSize: 14 }}>This batch is too large for temporary server storage. ZipDrop will not upload the file contents to its servers.</p>
          <div style={{ padding: "11px 14px", borderRadius: 10, background: "var(--teal-light)", color: "var(--text-secondary)", fontSize: 13, lineHeight: 1.5 }}><strong style={{ display: "block", color: "var(--text-primary)", marginBottom: 4 }}>Before you continue</strong><ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 2 }}><li>Keep this tab open until the receiver finishes.</li><li>Stay connected to the internet.</li><li>Share the generated four-character code with the receiver.</li></ul></div>
          <div style={{ display: "flex", gap: 10, marginTop: 2 }}><button type="button" className="btn-ghost" onClick={() => setDirectDialog(false)} style={{ flex: 1, minHeight: 48, padding: "12px 18px", border: "1px solid var(--border)", color: "var(--text-secondary)", fontWeight: 600 }}>Cancel</button><button type="button" className="btn-cyan" onClick={startDirectTransfer} style={{ flex: 1, minHeight: 48, padding: "12px 18px", fontWeight: 600 }}>Continue with Direct Transfer</button></div>
        </div>
      </div>, document.body)}
    </div>
  );
}
