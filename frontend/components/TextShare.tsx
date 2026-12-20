"use client";

import { useEffect, useState } from "react";
import { shareText } from "../utils/api";

function SendIcon() { return (<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" /></svg>); }
function CheckIcon({ size = 18 }: { size?: number }) { return (<svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="20 6 9 17 4 12" /></svg>); }
function TypeIcon() { return (<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><polyline points="4 7 4 4 20 4 20 7" /><line x1="9" y1="20" x2="15" y2="20" /><line x1="12" y1="4" x2="12" y2="20" /></svg>); }
function CopyIcon() { return (<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2" /><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" /></svg>); }
function formatRemaining(ms: number) { const t=Math.max(0,Math.floor(ms/1000)); return `${String(Math.floor(t/60)).padStart(2,"0")}:${String(t%60).padStart(2,"0")}`; }

export default function TextShare() {
  const [text, setText] = useState("");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [remainingMs, setRemainingMs] = useState(15 * 60 * 1000);
  const MAX_CHARS = 50000;

  useEffect(() => {
    if (!expiresAt) return;
    const tick = () => setRemainingMs(Math.max(0, expiresAt - Date.now()));
    tick(); const id = window.setInterval(tick, 1000); return () => window.clearInterval(id);
  }, [expiresAt]);

  const handleShare = async () => {
    if (!text.trim()) { setError("Please enter some text to share."); return; }
    setLoading(true); setError(""); setCode("");
    try {
      const data = await shareText(text);
      setCode(data.code);
      setExpiresAt(Date.now() + 15 * 60 * 1000); setRemainingMs(15 * 60 * 1000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Share failed. Please try again.");
    } finally { setLoading(false); }
  };

  const copyCode = async () => {
    if (!code) return;
    try { await navigator.clipboard.writeText(code); } catch { const el=document.createElement("textarea"); el.value=code; document.body.appendChild(el); el.select(); document.execCommand("copy"); document.body.removeChild(el); }
    setCopied(true); setTimeout(()=>setCopied(false),1500);
  };

  const charPct = (text.length / MAX_CHARS) * 100;
  const expired = Boolean(expiresAt) && remainingMs <= 0;

  return (
    <div className="share-text-share" style={{ display: "flex", flexDirection: "column", gap: "14px", width: "100%", minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", color: "var(--text-muted)" }}><TypeIcon />Type or paste text, notes, or code</div>
      <div style={{ position: "relative" }}>
        <textarea className="neon-textarea" rows={7} placeholder="Paste your text here..." value={text} onChange={(e) => { setText(e.target.value.slice(0, MAX_CHARS)); setError(""); }} style={{ padding: "14px 16px", minHeight: "160px" }} />
        <div style={{ position: "absolute", bottom: "10px", right: "12px", fontSize: "11px", color: charPct > 90 ? "var(--danger)" : "var(--text-muted)", fontFamily: "var(--font-mono)", transition: "color 0.2s" }}>{text.length}/{MAX_CHARS}</div>
      </div>
      {text.length > 0 && <div style={{ height: "2px", background: "var(--border)", borderRadius: "2px", overflow: "hidden" }}><div style={{ height: "100%", width: `${Math.min(charPct, 100)}%`, background: charPct > 90 ? "var(--danger)" : "var(--primary-teal)", borderRadius: "2px", transition: "width 0.3s ease, background 0.3s ease" }} /></div>}
      {error && <p style={{ fontSize: "12px", color: "var(--danger)", padding: "8px 12px", background: "var(--danger-light)", border: "1px solid rgba(214,69,69,0.20)", borderRadius: "8px" }}>{error}</p>}
      <button className="btn-cyan" onClick={handleShare} disabled={loading || !text.trim()} style={{ padding: "13px 24px", width: "100%", opacity: loading || !text.trim() ? 0.5 : 1, cursor: loading || !text.trim() ? "not-allowed" : "pointer" }}>
        <span className="shimmer" />
        {loading ? (<><div className="spinner" />Sharing...</>) : (<><SendIcon />Share Text</>)}
      </button>
      {code && (
        <div className="animate-scaleIn" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <div className="divider" />
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <p className="section-label">Your share code</p>
            <span style={{ display: "flex", alignItems: "center", gap: 4, fontSize: "11px", color: expired ? "var(--danger)" : "var(--primary-teal)" }}>{expired ? "Expired" : <><CheckIcon size={13} /> Active</>}</span>
          </div>
          <div className="code-display">{code.split("").map((digit, i) => (<div key={i} className="code-digit" style={{ animationDelay: `${i * 0.08}s` }}>{digit}</div>))}</div>
          <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap" }}>
            <button className="btn-ghost" onClick={copyCode} style={{ padding: "8px 12px" }}><CopyIcon /> {copied ? "Copied" : "Copy Code"}</button>
            <div style={{ padding: "8px 12px", borderRadius: 8, border: "1px solid var(--border)", fontSize: 12, color: expired ? "var(--danger)" : "var(--text-secondary)" }}>Expires in {formatRemaining(remainingMs)}</div>
          </div>
          <p style={{ fontSize: "12px", color: "var(--text-muted)", textAlign: "center" }}>Share text using a four-character code. Text travels over HTTPS and uses server-managed encryption at rest. Access ends after 15 minutes, and scheduled cleanup removes the share.</p>
        </div>
      )}
    </div>
  );
}
