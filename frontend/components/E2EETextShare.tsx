"use client";

import { useState } from "react";
import { shareTextE2EE } from "../utils/api";
import { 
  encryptText,
  buildE2EEReceiveUrl,
  isE2EEAvailable,
  E2EEError
} from "../utils/e2ee";
import { trackEvent } from "../utils/api";

function LockIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0110 0v4" />
    </svg>
  );
}

function ShareIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
      <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
    </svg>
  );
}

function CopyIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
      <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
    </svg>
  );
}

function CheckIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function QRCodeIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
      <rect x="3" y="3" width="7" height="7" />
      <rect x="14" y="3" width="7" height="7" />
      <rect x="3" y="14" width="7" height="7" />
      <rect x="7" y="7" width="1" height="1" />
      <rect x="9" y="7" width="1" height="1" />
      <rect x="11" y="7" width="1" height="1" />
      <rect x="14" y="7" width="1" height="1" />
      <rect x="16" y="7" width="1" height="1" />
      <rect x="7" y="9" width="1" height="1" />
      <rect x="16" y="9" width="1" height="1" />
      <rect x="7" y="11" width="1" height="1" />
      <rect x="16" y="11" width="1" height="1" />
      <rect x="9" y="11" width="1" height="1" />
      <rect x="11" y="11" width="1" height="1" />
      <rect x="16" y="14" width="1" height="1" />
      <rect x="18" y="14" width="1" height="1" />
    </svg>
  );
}

const MAX_CHARS = 50000;

export default function E2EETextShare() {
  const [text, setText] = useState("");
  const [code, setCode] = useState("");
  const [secret, setSecret] = useState("");
  const [shareUrl, setShareUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [encrypting, setEncrypting] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState<"code" | "secret" | "url" | null>(null);

  const e2eeAvailable = isE2EEAvailable();

  const copyToClipboard = async (value: string, label: "code" | "secret" | "url") => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
      setTimeout(() => setCopied(null), 2000);
      trackEvent(`e2ee_text_${label}_copied`);
    } catch {
      const el = document.createElement("textarea");
      el.value = value;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
      setCopied(label);
      setTimeout(() => setCopied(null), 2000);
      trackEvent(`e2ee_text_${label}_copied`);
    }
  };

  const handleShare = async () => {
    if (!text.trim()) {
      setError("Please enter some text to share.");
      return;
    }
    if (!e2eeAvailable) {
      setError("End-to-end encryption is not supported in this browser. Please use a modern browser.");
      return;
    }
    
    setLoading(true);
    setEncrypting(true);
    setError("");
    
    try {
      const encryptedData = await encryptText(text);
      const secret = encryptedData.key;
      setEncrypting(false);

      const data = await shareTextE2EE({
        version: encryptedData.version,
        nonce: encryptedData.nonce,
        ciphertext: encryptedData.ciphertext,
        authTag: encryptedData.authTag,
        originalLength: encryptedData.originalLength,
      });

      const shareUrl = buildE2EEReceiveUrl(data.code, secret);
      
      setCode(data.code);
      setSecret(secret);
      setShareUrl(shareUrl);
      
      trackEvent("e2ee_text_shared");
    } catch (err) {
      const errorMessage = err instanceof E2EEError ? err.message : "Share failed. Make sure the server is running.";
      setError(errorMessage);
    } finally {
      setLoading(false);
      setEncrypting(false);
    }
  };

  const charPct = (text.length / MAX_CHARS) * 100;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>

      {!e2eeAvailable && (
        <div style={{ 
          padding: "12px 16px", 
          background: "var(--danger-light)", 
          border: "1px solid rgba(214,69,69,0.30)", 
          borderRadius: "8px",
          color: "var(--danger)",
          fontSize: "13px",
          display: "flex",
          alignItems: "center",
          gap: "8px"
        }}>
          <LockIcon size={18} />
          <span>End-to-end encryption requires a modern browser with Web Crypto API support.</span>
        </div>
      )}

      {/* HEADER HINT */}
      <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", color: "var(--text-muted)" }}>
        <LockIcon size={14} />
        <span>Type or paste any text, code, or notes — encrypted end-to-end</span>
      </div>

      {/* TEXTAREA */}
      <div style={{ position: "relative" }}>
        <textarea
          className="neon-textarea"
          rows={7}
          placeholder="Paste your text, code snippet, or any content here..."
          value={text}
          onChange={(e) => { setText(e.target.value.slice(0, MAX_CHARS)); setError(""); }}
          style={{ padding: "14px 16px", minHeight: "160px" }}
          disabled={loading || encrypting}
        />
        {/* Character count */}
        <div style={{
          position: "absolute",
          bottom: "10px",
          right: "12px",
          fontSize: "11px",
          color: charPct > 90 ? "var(--danger)" : "var(--text-muted)",
          fontFamily: "var(--font-mono)",
          transition: "color 0.2s",
        }}>
          {text.length}/{MAX_CHARS}
        </div>
      </div>

      {/* CHAR PROGRESS BAR */}
      {text.length > 0 && (
        <div style={{ height: "2px", background: "var(--border)", borderRadius: "2px", overflow: "hidden" }}>
          <div style={{
            height: "100%",
            width: `${Math.min(charPct, 100)}%`,
            background: charPct > 90 ? "var(--danger)" : "var(--primary-teal)",
            borderRadius: "2px",
            transition: "width 0.3s ease, background 0.3s ease",
          }} />
        </div>
      )}

      {/* ERROR */}
      {error && (
        <p style={{ fontSize: "12px", color: "var(--danger)", padding: "8px 12px", background: "var(--danger-light)", border: "1px solid rgba(214,69,69,0.20)", borderRadius: "8px" }}>
          {error}
        </p>
      )}

      {/* SHARE BUTTON */}
      <button
        className="btn-cyan"
        onClick={handleShare}
        disabled={loading || encrypting || !text.trim() || !e2eeAvailable}
        style={{
          padding: "13px 24px",
          width: "100%",
          opacity: loading || encrypting || !text.trim() || !e2eeAvailable ? 0.5 : 1,
          cursor: loading || encrypting || !text.trim() || !e2eeAvailable ? "not-allowed" : "pointer",
        }}
      >
        <span className="shimmer" />
        {loading ? (
          encrypting ? (
            <>
              <div className="spinner" />
              Encrypting...
            </>
          ) : (
            <>
              <div className="spinner" />
              Sharing...
            </>
          )
        ) : (
          <>
            <LockIcon />
            <span style={{ marginLeft: "6px" }}>Share Securely (E2EE)</span>
          </>
        )}
      </button>

      {/* GENERATED CODE & SECRET */}
      {code && secret && shareUrl && (
        <div className="animate-scaleIn" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div className="divider" />
          
          {/* Security Badge */}
          <div style={{ 
            display: "flex", 
            alignItems: "center", 
            gap: "8px", 
            padding: "10px 12px", 
            background: "var(--green-light)", 
            border: "1px solid rgba(34,197,94,0.20)", 
            borderRadius: "8px",
            color: "var(--green-highlight)",
            fontSize: "12px",
            fontWeight: 500
          }}>
            <LockIcon size={14} />
            <span>End-to-end encrypted — Decryption requires the complete link and its secret</span>
          </div>

          {/* Share Code */}
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <p className="section-label">Share code</p>
              <button
                onClick={() => copyToClipboard(code, "code")}
                className="btn-ghost"
                style={{ padding: "4px 10px", fontSize: "11px", gap: "4px" }}
              >
                <CopyIcon size={12} /> {copied === "code" ? <CheckIcon size={12} /> : "Copy"}
              </button>
            </div>
            <div className="code-display">
              {code.split("").map((char, i) => (
                <div key={i} className="code-digit" style={{ animationDelay: `${i * 0.08}s` }}>
                  {char}
                </div>
              ))}
            </div>
            <p style={{ fontSize: "11px", color: "var(--text-muted)", textAlign: "center" }}>
              Share text using a four-character code
            </p>
          </div>

          {/* Secret Key */}
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <p className="section-label">Decryption secret</p>
              <button
                onClick={() => copyToClipboard(secret, "secret")}
                className="btn-ghost"
                style={{ padding: "4px 10px", fontSize: "11px", gap: "4px" }}
              >
                <CopyIcon size={12} /> {copied === "secret" ? <CheckIcon size={12} /> : "Copy"}
              </button>
            </div>
            <div style={{ 
              fontFamily: "var(--font-mono)", 
              fontSize: "12px", 
              color: "var(--text-primary)",
              background: "var(--editor-workspace)",
              border: "1px solid var(--border)",
              borderRadius: "8px",
              padding: "10px 12px",
              wordBreak: "break-all",
              userSelect: "all"
            }}>
              {secret}
            </div>
            <p style={{ fontSize: "11px", color: "var(--danger)", textAlign: "center" }}>
              ⚠ This secret is never sent to our servers. Save it now — it cannot be recovered.
            </p>
          </div>

          {/* Share URL */}
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <p className="section-label">Secure share link</p>
              <button
                onClick={() => copyToClipboard(shareUrl, "url")}
                className="btn-ghost"
                style={{ padding: "4px 10px", fontSize: "11px", gap: "4px" }}
              >
                <ShareIcon size={12} /> {copied === "url" ? <CheckIcon size={12} /> : "Copy Link"}
              </button>
            </div>
            <div style={{ 
              fontFamily: "var(--font-mono)", 
              fontSize: "12px", 
              color: "var(--text-primary)",
              background: "var(--editor-workspace)",
              border: "1px solid var(--border)",
              borderRadius: "8px",
              padding: "10px 12px",
              wordBreak: "break-all",
              userSelect: "all"
            }}>
              {shareUrl}
            </div>
            <p style={{ fontSize: "11px", color: "var(--text-muted)", textAlign: "center" }}>
              Share this link via any channel. The secret in the URL fragment (#...) never reaches our servers.
            </p>
          </div>

          {/* QR Code Placeholder */}
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "8px", padding: "12px" }}>
            <button
              className="btn-ghost"
              style={{ display: "flex", alignItems: "center", gap: "8px", padding: "8px 16px" }}
              onClick={() => {
                trackEvent("qr_code_requested_text");
              }}
            >
              <QRCodeIcon size={16} />
              <span>Generate QR Code</span>
            </button>
            <p style={{ fontSize: "11px", color: "var(--text-muted)", textAlign: "center" }}>
              Scan with the recipient&apos;s phone for easy sharing
            </p>
          </div>

          <p style={{ fontSize: "12px", color: "var(--text-muted)", textAlign: "center", marginTop: "8px" }}>
            You can now close this page. The recipient can access the text using the share link before expiry.
          </p>
        </div>
      )}
    </div>
  );
}
