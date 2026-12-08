"use client";

import { useEffect, useRef, useState } from "react";
import ZDReceivedFileCard from "./ZDReceivedFileCard";
import { isExistingShareCode, SHARE_CODE_MESSAGE, sharingErrorMessage } from "@/lib/sharePolicy";

interface ReceivedFile { file_name: string; file_url: string; file_size?: number; mime_type?: string; }
const API = process.env.NEXT_PUBLIC_API_URL || "https://api.getzipdrop.com";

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
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const code = digits.join("");

  const resolveUrl = (u: string) => !u ? u : u.startsWith("http") ? u : `${API}${u.startsWith("/") ? "" : "/"}${u}`;

  const handleDigitChange = (index: number, value: string) => {
    if (value && !/^[A-Za-z0-9]$/.test(value)) { setError(SHARE_CODE_MESSAGE); return; }
    const digit = value;
    const next = [...digits]; next[index] = digit; setDigits(next); setError("");
    if (digit && index < 3) inputRefs.current[index + 1]?.focus();
  };
  const handleDigitKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[index] && index > 0) inputRefs.current[index - 1]?.focus();
    if (e.key === "Enter" && code.length === 4) receiveFiles();
  };
  const handleDigitPaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text");
    if (!isExistingShareCode(pasted)) { setError(SHARE_CODE_MESSAGE); return; }
    setDigits(pasted.split(""));
    setError("");
    inputRefs.current[3]?.focus();
  };

  const receiveFiles = async () => {
    if (!isExistingShareCode(code)) { setError(SHARE_CODE_MESSAGE); return; }
    setLoading(true); setError(""); setFetched(false); setCopied(false); setFiles([]); setText("");
    try {
      const res = await fetch(`${API}/api/receive/${code}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(sharingErrorMessage(res.status, data, "receive")); return; }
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
      setError(sharingErrorMessage(0, null, "receive"));
    } finally { setLoading(false); }
  };

  const handleCopy = async () => {
    try { await navigator.clipboard.writeText(text); } catch { const el=document.createElement("textarea"); el.value=text; document.body.appendChild(el); el.select(); document.execCommand("copy"); document.body.removeChild(el); }
    setCopied(true); setTimeout(() => setCopied(false), 2000);
  };

  const downloadZip = () => {
    const link = document.createElement("a"); link.href = `${API}/api/download-zip/${receivedCode}`; link.download = `zipdrop-${receivedCode}.zip`; document.body.appendChild(link); link.click(); document.body.removeChild(link);
  };

  return (
    <div className="glass-card" style={{ width: "100%", maxWidth: "420px", padding: "clamp(20px, 2.6vh, 28px)", display: "flex", flexDirection: "column", gap: "clamp(16px, 2.2vh, 20px)", animation: "fadeInUp 0.6s 0.15s cubic-bezier(0.22, 1, 0.36, 1) both" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <div style={{ width: "40px", height: "40px", borderRadius: "10px", background: "var(--blue-light)", border: "1px solid rgba(22, 141, 187, 0.22)", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--secondary-blue)", flexShrink: 0 }}><ReceiveHeaderIcon /></div>
          <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
            <span style={{ fontSize: "16px", fontWeight: 700, color: "var(--text-primary)", letterSpacing: "-0.01em", lineHeight: 1 }}>Receive</span>
            <span style={{ fontSize: "12px", color: "var(--text-secondary)", lineHeight: 1 }}>Enter a code to retrieve</span>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "5px", padding: "5px 10px", borderRadius: "20px", background: "var(--blue-light)", border: "1px solid rgba(22, 141, 187, 0.20)", color: "var(--secondary-blue)", fontSize: "11px", fontWeight: 600, letterSpacing: "0.05em", textTransform: "uppercase" as const }}>Code Access</div>
      </div>
      <div className="divider" />
      <p style={{ fontSize: "13px", color: "var(--text-secondary)", textAlign: "center", lineHeight: 1.6, margin: 0 }}>Enter the <strong style={{ color: "var(--text-primary)", fontWeight: 700 }}>4-character code</strong> from the sender</p>
      <div style={{ display: "flex", gap: "10px", justifyContent: "center" }}>
        {digits.map((digit, i) => {
          const isFocused = focusedIndex === i; const isFilled = digit !== "";
          return (
            <div key={i} onClick={() => inputRefs.current[i]?.focus()} style={{ position: "relative", width: "68px", height: "76px", borderRadius: "14px", background: isFilled ? "var(--blue-light)" : "var(--bg-card)", border: isFocused ? "1.5px solid var(--secondary-blue)" : isFilled ? "1.5px solid rgba(22, 141, 187, 0.42)" : "1.5px solid var(--border)", boxShadow: isFocused ? "0 0 0 3px rgba(22, 141, 187, 0.10)" : "none", cursor: "text", transition: "all 0.2s ease", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
              <input ref={(el) => { inputRefs.current[i] = el; }} id={`receive-digit-${i}`} type="text" inputMode="text" autoCapitalize="off" autoCorrect="off" spellCheck={false} maxLength={1} value={digit} onChange={(e) => handleDigitChange(i, e.target.value)} onKeyDown={(e) => handleDigitKeyDown(i, e)} onPaste={handleDigitPaste} onFocus={() => setFocusedIndex(i)} onBlur={() => setFocusedIndex(null)} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity: 0, cursor: "text", zIndex: 2, border: "none", outline: "none", background: "transparent" }} />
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
            {files.length > 1 && <button id="btn-download-zip-top" className="btn-ghost" onClick={downloadZip} style={{ padding: "4px 10px" }}><ZipIcon />Download All (ZIP)</button>}
          </div>
          <div>{files.map((file, index) => <ZDReceivedFileCard key={index} file={file} />)}</div>
          {files.length > 1 && <button id="btn-download-zip-bottom" className="btn-blue" onClick={downloadZip} style={{ width: "100%", padding: "13px", fontSize: "14px", fontWeight: 600 }}><span className="shimmer" /><ZipIcon />Download All (ZIP)</button>}
        </div>
      )}
    </div>
  );
}
