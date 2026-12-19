"use client";

import { useEffect, useRef, useState } from "react";
import ZDReceivedFileCard from "./ZDReceivedFileCard";
import { isExistingShareCode, SHARE_CODE_MESSAGE, sharingErrorMessage } from "@/lib/sharePolicy";
import { receiveP2P, type P2PProgress, type P2PState } from "@/utils/p2p";

interface ReceivedFile { file_name: string; file_url: string; file_size?: number; mime_type?: string; }
const configuredApi = process.env.NEXT_PUBLIC_API_URL || "https://api.getzipdrop.com";
const API = typeof window !== "undefined" && !/^(localhost|127\.0\.0\.1|\[::1\])$/i.test(window.location.hostname) && /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(configuredApi)
  ? "https://api.getzipdrop.com"
  : configuredApi;

function SearchIcon() { return (<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>); }
function ZipIcon() { return (<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="21 8 21 21 3 21 3 8" /><rect x="1" y="3" width="22" height="5" /><line x1="10" y1="12" x2="14" y2="12" /></svg>); }
function ReceiveHeaderIcon() { return (<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="22 12 16 12 14 15 10 15 8 12 2 12" /><path d="M5.45 5.11L2 12v6a2 2 0 002 2h16a2 2 0 002-2v-6l-3.45-6.89A2 2 0 0016.76 4H7.24a2 2 0 00-1.79 1.11z" /></svg>); }
function CopyIcon() { return (<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2" /><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" /></svg>); }
function CheckIcon() { return (<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="20 6 9 17 4 12" /></svg>); }

export default function ReceiveCard() {
  const [digits, setDigits] = useState<string[]>(["", "", "", ""]);
  const [focusedIndex, setFocusedIndex] = useState<number | null>(null);
  const [files, setFiles] = useState<ReceivedFile[]>([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [fetched, setFetched] = useState(false);
  const [receivedCode, setReceivedCode] = useState("");
  const [copied, setCopied] = useState(false);
  const [p2pState, setP2pState] = useState<P2PState | null>(null);
  const [p2pProgress, setP2pProgress] = useState<P2PProgress | null>(null);
  const [zipDownloading, setZipDownloading] = useState(false);
  const [zipRetrySeconds, setZipRetrySeconds] = useState(0);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const code = digits.join("");

  useEffect(() => {
    if (zipRetrySeconds <= 0) return;
    const timer = window.setInterval(() => setZipRetrySeconds((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [zipRetrySeconds]);

  const resolveUrl = (u: string) => !u ? u : u.startsWith("http") ? u : `${API}${u.startsWith("/") ? "" : "/"}${u}`;

  const handleDigitChange = (index: number, value: string) => {
    const digit = value.toUpperCase();
    if (digit && !/^[A-Z0-9]$/.test(digit)) { setError(SHARE_CODE_MESSAGE); return; }
    const next = [...digits]; next[index] = digit; setDigits(next); setError("");
    if (digit && index < 3) inputRefs.current[index + 1]?.focus();
  };
  const handleDigitKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[index] && index > 0) inputRefs.current[index - 1]?.focus();
    if (e.key === "Enter" && code.length === 4) receiveFiles();
  };
  const handleDigitPaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text").toUpperCase();
    if (!isExistingShareCode(pasted)) { setError(SHARE_CODE_MESSAGE); return; }
    setDigits(pasted.split(""));
    setError("");
    inputRefs.current[3]?.focus();
  };

  const receiveFiles = async () => {
    if (!isExistingShareCode(code)) { setError(SHARE_CODE_MESSAGE); return; }
    setLoading(true); setError(""); setFetched(false); setCopied(false); setFiles([]); setText(""); setP2pState(null); setP2pProgress(null);
    try {
      const res = await fetch(`${API}/api/receive/${code}`);
      const data = await res.json().catch(() => ({}));
      if ((res.ok && (data.type === "p2p" || data.mode === "p2p")) || (res.status === 404 && data.code === "P2P_SESSION")) {
        try {
          const directFiles = await receiveP2P(code.toUpperCase(), setP2pState, setP2pProgress);
          setFiles(directFiles.map(file => ({ ...file, file_url: file.file_url })));
          setReceivedCode(code); setFetched(true); return;
        } catch (directError) {
          setP2pState("disconnected"); setP2pProgress(null);
          setError(directError instanceof Error ? directError.message : sharingErrorMessage(res.status, data, "receive"));
          return;
        }
      }
      if (!res.ok) {
        setError(sharingErrorMessage(res.status, data, "receive")); return;
      }
      if (data.type === "files") {
        if (data.e2ee) { setError("This legacy encrypted share requires its original share code and cannot be opened in code-only mode."); return; }
        setFiles((data.files || []).map((f: ReceivedFile) => ({ ...f, file_url: resolveUrl(f.file_url) })));
      } else if (data.type === "text") {
        setText(data.text || "");
      } else if (data.type === "encrypted-text" || data.e2ee) {
        setError("This legacy encrypted share requires its original share code and cannot be opened in code-only mode.");
        return;
      } else {
        setError(sharingErrorMessage(500, null, "receive")); return;
      }
      setReceivedCode(code);
      setFetched(true);
    } catch {
      setP2pState("disconnected"); setP2pProgress(null);
      setError(sharingErrorMessage(0, null, "receive"));
    } finally { setLoading(false); }
  };

  const handleCopy = async () => {
    try { await navigator.clipboard.writeText(text); } catch { const el=document.createElement("textarea"); el.value=text; document.body.appendChild(el); el.select(); document.execCommand("copy"); document.body.removeChild(el); }
    setCopied(true); setTimeout(() => setCopied(false), 2000);
  };

  const saveBlob = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const downloadServerZip = async (url: string, filename: string) => {
    if (zipDownloading || zipRetrySeconds > 0) return;
    setZipDownloading(true);
    setError("");
    try {
      const response = await fetch(url, { cache: "no-store" });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({} as { error?: string; retryAfter?: number }));
        const retryAfter = Number(payload.retryAfter || response.headers.get("Retry-After") || 0);
        if (response.status === 429 && retryAfter > 0) setZipRetrySeconds(retryAfter);
        throw new Error(payload.error || (response.status === 410 ? "This share has expired." : "The ZIP download could not be prepared."));
      }
      const blob = await response.blob();
      saveBlob(blob, filename);
    } catch (downloadError) {
      setError(downloadError instanceof Error ? downloadError.message : "The ZIP download could not be prepared.");
    } finally {
      setZipDownloading(false);
    }
  };

  const downloadZip = async () => {
    if (zipDownloading || zipRetrySeconds > 0) return;
    if (p2pState === "completed") {
      setZipDownloading(true);
      setError("");
      try {
        const { default: JSZip } = await import("jszip");
        const zip = new JSZip();
        for (const file of files) zip.file(file.file_name, await (await fetch(file.file_url)).blob());
        saveBlob(await zip.generateAsync({ type: "blob", compression: "STORE", streamFiles: true }), `zipdrop-${receivedCode}.zip`);
      } catch {
        setError("The direct-transfer ZIP could not be created.");
      } finally {
        setZipDownloading(false);
      }
      return;
    }
    await downloadServerZip(`${API}/api/download-zip/${receivedCode}`, `zipdrop-${receivedCode}.zip`);
  };

  const downloadFolder = (folder: string) => {
    if (p2pState === "completed") {
      if (zipDownloading) return;
      setZipDownloading(true);
      setError("");
      import("jszip").then(({ default: JSZip }) => {
        const zip = new JSZip();
        const prefix = `${folder}/`;
        return Promise.all(files.filter((file) => file.file_name.replace(/\\/g, "/").startsWith(prefix)).map(async (file) => zip.file(file.file_name, await (await fetch(file.file_url)).blob())))
          .then(() => zip.generateAsync({ type: "blob", compression: "STORE", streamFiles: true }))
          .then((blob) => saveBlob(blob, `${folder}.zip`));
      }).catch(() => setError("The folder ZIP could not be created.")).finally(() => setZipDownloading(false));
      return;
    }
    void downloadServerZip(`${API}/api/download-zip/${receivedCode}?folder=${encodeURIComponent(folder)}`, `${folder}.zip`);
  };

  const zipBlocked = zipDownloading || zipRetrySeconds > 0;

  return (
    <div className="glass-card share-panel-card" style={{ width: "100%", padding: "clamp(20px, 2.6vh, 28px)", display: "flex", flexDirection: "column", gap: "clamp(16px, 2.2vh, 20px)", animation: "fadeInUp 0.6s 0.15s cubic-bezier(0.22, 1, 0.36, 1) both" }}>
      <div className="share-card-header" style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <div style={{ width: "40px", height: "40px", borderRadius: "10px", background: "var(--blue-light)", border: "1px solid rgba(22, 141, 187, 0.22)", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--secondary-blue)", flexShrink: 0 }}><ReceiveHeaderIcon /></div>
          <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
            <span style={{ fontSize: "16px", fontWeight: 700, color: "var(--text-primary)", letterSpacing: "-0.01em", lineHeight: 1 }}>Receive</span>
            <span style={{ fontSize: "12px", color: "var(--text-secondary)", lineHeight: 1 }}>Enter a code to retrieve</span>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "5px", padding: "5px 10px", borderRadius: "20px", background: "var(--blue-light)", border: "1px solid rgba(22, 141, 187, 0.20)", color: "var(--secondary-blue)", fontSize: "11px", fontWeight: 600, letterSpacing: "0.05em", textTransform: "uppercase" as const, whiteSpace: "nowrap" }}>No Login</div>
      </div>
      <div className="divider" />
      <p style={{ fontSize: "13px", color: "var(--text-secondary)", textAlign: "center", lineHeight: 1.6, margin: 0 }}>Enter the <strong style={{ color: "var(--text-primary)", fontWeight: 700 }}>4-character code</strong> from the sender</p>
      <div className="receive-code-grid" style={{ display: "flex", gap: "10px", justifyContent: "center", minWidth: 0 }}>
        {digits.map((digit, i) => {
          const isFocused = focusedIndex === i; const isFilled = digit !== "";
          return (
            <div className="receive-code-digit" key={i} onClick={() => inputRefs.current[i]?.focus()} style={{ position: "relative", width: "clamp(44px, calc((100% - 30px) / 4), 68px)", height: "76px", borderRadius: "14px", background: isFilled ? "var(--blue-light)" : "var(--bg-card)", border: isFocused ? "1.5px solid var(--secondary-blue)" : isFilled ? "1.5px solid rgba(22, 141, 187, 0.42)" : "1.5px solid var(--border)", boxShadow: isFocused ? "0 0 0 3px rgba(22, 141, 187, 0.10)" : "none", cursor: "text", transition: "all 0.2s ease", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden", flex: "0 1 68px", minWidth: 0 }}>
              <input ref={(el) => { inputRefs.current[i] = el; }} id={`receive-digit-${i}`} aria-label={`Share code character ${i + 1} of 4`} type="text" inputMode="text" autoCapitalize="characters" autoCorrect="off" spellCheck={false} maxLength={1} value={digit} onChange={(e) => handleDigitChange(i, e.target.value)} onKeyDown={(e) => handleDigitKeyDown(i, e)} onPaste={handleDigitPaste} onFocus={() => setFocusedIndex(i)} onBlur={() => setFocusedIndex(null)} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity: 0, cursor: "text", zIndex: 2, border: "none", outline: "none", background: "transparent" }} />
              <span style={{ fontFamily: "var(--font-mono)", fontSize: "34px", fontWeight: 700, color: isFilled ? "var(--secondary-blue)" : "#B9C7D0", userSelect: "none", pointerEvents: "none", position: "relative", zIndex: 1 }}>{isFilled ? digit : (isFocused ? "|" : "-")}</span>
            </div>
          );
        })}
      </div>
      {error && <p style={{ fontSize: "12px", color: "var(--danger)", textAlign: "center", padding: "8px 12px", background: "var(--danger-light)", border: "1px solid rgba(214,69,69,0.20)", borderRadius: "8px", margin: 0 }}>{error}</p>}
      <button id="btn-receive" className="btn-blue" onClick={receiveFiles} disabled={loading || code.length !== 4} style={{ width: "100%", padding: "14px", fontSize: "15px", fontWeight: 700, letterSpacing: "0.04em", opacity: loading || code.length !== 4 ? 0.45 : 1, cursor: loading || code.length !== 4 ? "not-allowed" : "pointer" }}>
        <span className="shimmer" />
        {loading ? (<><span className="spinner" />Retrieving...</>) : (<><SearchIcon />Receive</>)}
      </button>
      {p2pState && <p style={{ margin: 0, fontSize: 12, textAlign: "center", color: p2pState === "disconnected" ? "var(--danger)" : "var(--text-secondary)" }}>Direct transfer: {p2pState === "transferring" && p2pProgress ? `${p2pProgress.fileName} · ${Math.round((p2pProgress.transferredBytes / Math.max(1, p2pProgress.totalBytes)) * 100)}% · ${(p2pProgress.speedBytesPerSecond / 1_000_000).toFixed(1)} MB/s · ${Math.ceil(p2pProgress.etaSeconds)}s remaining${p2pProgress.rttMs ? ` · ${Math.round(p2pProgress.rttMs)} ms RTT` : ""}${p2pProgress.candidateType ? ` · ${p2pProgress.candidateType}` : ""}` : p2pState}</p>}
      {fetched && text && (
        <div className="animate-fadeIn" style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          <div className="divider" />
          <span className="section-label">RECEIVED TEXT</span>
          <div className="code-block" style={{ position: "relative" }}>
            <button id="btn-copy-text" className="btn-ghost" onClick={handleCopy} style={{ position: "absolute", top: "12px", right: "12px", padding: "4px 10px", display: "flex", alignItems: "center", gap: "5px", fontSize: "12px", fontWeight: 600, zIndex: 10 }}>{copied ? <CheckIcon /> : <CopyIcon />}{copied ? "Copied!" : "Copy"}</button>
            <pre style={{ margin: 0, whiteSpace: "pre-wrap", wordBreak: "break-word", paddingRight: "80px" }}>{text}</pre>
          </div>
        </div>
      )}
      {fetched && files.length > 0 && (
        <div className="animate-fadeIn" style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          <div className="divider" />
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span className="section-label">{files.length} file{files.length !== 1 ? "s" : ""} received</span>
            {files.length > 1 && <button id="btn-download-zip-top" className="btn-ghost" onClick={downloadZip} disabled={zipBlocked} style={{ padding: "4px 10px", opacity: zipBlocked ? 0.55 : 1 }}>{zipDownloading ? "Preparing ZIP…" : <><ZipIcon />Download All (ZIP)</>}</button>}
          </div>
          {zipRetrySeconds > 0 && <p style={{ margin: 0, fontSize: 12, color: "var(--danger)", textAlign: "center" }}>ZIP downloads are temporarily paused. Try again in {zipRetrySeconds} seconds.</p>}
          {Array.from(new Set(files.map((file) => file.file_name.replace(/\\/g, "/").split("/")[0]).filter((name, index, names) => names.indexOf(name) === index && files.some((file) => file.file_name.replace(/\\/g, "/").startsWith(`${name}/`))))).map((folder) => <button key={folder} className="btn-ghost" onClick={() => downloadFolder(folder)} style={{ width: "100%", padding: "9px 12px", justifyContent: "center" }}><ZipIcon />Download {folder} (ZIP)</button>)}
          <div className="share-received-list">{files.map((file, index) => <ZDReceivedFileCard key={index} file={file} />)}</div>
          {files.length > 1 && <button id="btn-download-zip-bottom" className="btn-blue" onClick={downloadZip} disabled={zipBlocked} style={{ width: "100%", padding: "13px", fontSize: "14px", fontWeight: 600, opacity: zipBlocked ? 0.55 : 1 }}><span className="shimmer" />{zipDownloading ? "Preparing ZIP…" : <><ZipIcon />Download All (ZIP)</>}</button>}
        </div>
      )}
    </div>
  );
}
