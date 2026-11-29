"use client";

import { useState, useCallback, useRef } from "react";
import { 
  uploadFileE2EE,
  E2EEFileData,
  E2EEUploadResult,
} from "../utils/api";
import { 
  encryptFile,
  generateSharingSecret,
  buildE2EEReceiveUrl,
  isE2EEAvailable,
  E2EEError
} from "../utils/e2ee";
import { trackEvent } from "../utils/api";

function UploadIcon() {
  return (
    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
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

function CopyIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
      <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
    </svg>
  );
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

interface E2EEUploadedFile {
  file_name: string;
  file_url: string;
  file_size: number;
}

export default function E2EEFileShare() {
  const [files, setFiles] = useState<File[]>([]);
  const [code, setCode] = useState("");
  const [secret, setSecret] = useState("");
  const [shareUrl, setShareUrl] = useState("");
  const [links, setLinks] = useState<E2EEUploadedFile[]>([]);
  const [loading, setLoading] = useState(false);
  const [encrypting, setEncrypting] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState<{ file: string; value: number } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const e2eeAvailable = isE2EEAvailable();

  const addFiles = useCallback((incoming: File[]) => {
    setFiles((prev) => {
      const existing = new Set(prev.map((f) => f.name + f.size));
      const fresh = incoming.filter((f) => !existing.has(f.name + f.size));
      return [...prev, ...fresh];
    });
    setError("");
  }, []);

  const removeFile = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(false);
      addFiles(Array.from(e.dataTransfer.files));
    },
    [addFiles]
  );

  const copyToClipboard = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      trackEvent(`${label}_copied`);
    } catch {
      // Fallback
      const el = document.createElement("textarea");
      el.value = text;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
      trackEvent(`${label}_copied`);
    }
  };

  const handleUpload = async () => {
    if (files.length === 0) {
      setError("Please select at least one file.");
      return;
    }
    if (!e2eeAvailable) {
      setError("End-to-end encryption is not supported in this browser. Please use a modern browser.");
      return;
    }
    
    setLoading(true);
    setEncrypting(true);
    setError("");
    setProgress(null);
    
    try {
      const e2eeFiles: E2EEFileData[] = [];
      
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setProgress({ file: file.name, value: 0 });
        
        const encryptedData = await encryptFile(file, (p) => {
          setProgress({ file: file.name, value: p });
        });
        
        e2eeFiles.push(encryptedData);
      }
      
      setProgress(null);
      setEncrypting(false);
      setProgress({ file: "Uploading...", value: 0.5 });
      
      const data = await uploadFileE2EE(e2eeFiles);
      
      setCode(data.code);
      setSecret(data.secret);
      setShareUrl(data.shareUrl);
      setLinks(data.files || []);
      setProgress(null);
      
      trackEvent("e2ee_share_created");
    } catch (err) {
      const errorMessage = err instanceof E2EEError ? err.message : "Upload failed. Make sure the server is running.";
      setError(errorMessage);
      setProgress(null);
      setEncrypting(false);
    } finally {
      setLoading(false);
    }
  };

  const handleShareUrlCopy = () => copyToClipboard(shareUrl, "share_url");
  const handleCodeCopy = () => copyToClipboard(code, "share_code");
  const handleSecretCopy = () => copyToClipboard(secret, "share_secret");

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      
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

      {/* DRAG & DROP ZONE */}
      <div
        className={`drag-zone ${dragging ? "dragging" : ""}`}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        style={{ cursor: "pointer", position: "relative" }}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          style={{ display: "none" }}
          onChange={(e) => addFiles(Array.from(e.target.files || []))}
          disabled={loading || encrypting}
        />
        <div style={{ 
          color: dragging ? "var(--primary-teal)" : "var(--text-muted)", 
          transition: "color 0.2s ease",
          opacity: loading || encrypting ? 0.5 : 1
        }}>
          <UploadIcon />
        </div>
        <p style={{ 
          fontSize: "14px", 
          fontWeight: 500, 
          color: dragging ? "var(--primary-teal)" : "var(--text-secondary)", 
          transition: "color 0.2s ease", 
          textAlign: "center" 
        }}>
          {dragging ? "Release to drop files" : "Drag & drop files here"}
        </p>
        <p style={{ fontSize: "12px", color: "var(--text-muted)" }}>or click to browse</p>
        
        {encrypting && progress && (
          <div style={{ 
            marginTop: "12px", 
            padding: "8px 12px", 
            background: "var(--blue-light)", 
            border: "1px solid rgba(22,141,187,0.20)", 
            borderRadius: "8px",
            fontSize: "12px",
            color: "var(--secondary-blue)"
          }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "4px" }}>
              <span>Encrypting: {progress.file}</span>
              <span>{Math.round(progress.value * 100)}%</span>
            </div>
            <div style={{ height: "4px", background: "var(--border)", borderRadius: "2px", overflow: "hidden" }}>
              <div style={{
                height: "100%",
                width: `${Math.min(progress.value, 1) * 100}%`,
                background: "var(--secondary-blue)",
                borderRadius: "2px",
                transition: "width 0.3s ease",
              }} />
            </div>
          </div>
        )}
      </div>

      {/* FILE LIST */}
      {files.length > 0 && (
        <div className="animate-slideUp">
          <p className="section-label" style={{ marginBottom: "8px" }}>
            {files.length} file{files.length !== 1 ? "s" : ""} selected
          </p>
          <div className="file-list">
            {files.map((file, index) => (
              <div key={index} className="file-item">
                <span style={{ color: "var(--primary-teal)", flexShrink: 0 }}>
                  <FileIcon />
                </span>
                <span style={{ flex: 1, fontSize: "13px", color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {file.name}
                </span>
                <span style={{ fontSize: "11px", color: "var(--text-muted)", flexShrink: 0 }}>
                  {formatBytes(file.size)}
                </span>
                <button
                  onClick={(e) => { e.stopPropagation(); removeFile(index); }}
                  className="btn-ghost"
                  style={{ padding: "4px", borderRadius: "6px", flexShrink: 0 }}
                  disabled={loading || encrypting}
                >
                  <XIcon />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ERROR */}
      {error && (
        <p style={{ fontSize: "12px", color: "var(--danger)", padding: "8px 12px", background: "var(--danger-light)", border: "1px solid rgba(214,69,69,0.20)", borderRadius: "8px" }}>
          {error}
        </p>
      )}

      {/* UPLOAD BUTTON */}
      <button
        className="btn-cyan"
        onClick={handleUpload}
        disabled={loading || encrypting || files.length === 0 || !e2eeAvailable}
        style={{
          padding: "13px 24px",
          width: "100%",
          opacity: loading || encrypting || files.length === 0 || !e2eeAvailable ? 0.5 : 1,
          cursor: loading || encrypting || files.length === 0 || !e2eeAvailable ? "not-allowed" : "pointer",
        }}
      >
        <span className="shimmer" />
        {loading ? (
          <>
            <div className="spinner" />
            {encrypting ? "Encrypting..." : "Uploading..."}
          </>
        ) : (
          <>
            <LockIcon />
            <span style={{ marginLeft: "4px" }}>Share Securely (E2EE)</span>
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
            <span>End-to-end encrypted — Only you and the recipient can access these files</span>
          </div>

          {/* Share Code */}
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <p className="section-label">Share code</p>
              <button
                onClick={handleCodeCopy}
                className="btn-ghost"
                style={{ padding: "4px 10px", fontSize: "11px", gap: "4px" }}
              >
                <CopyIcon size={12} /> Copy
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
              4-character case-sensitive code
            </p>
          </div>

          {/* Secret Key */}
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <p className="section-label">Decryption secret</p>
              <button
                onClick={handleSecretCopy}
                className="btn-ghost"
                style={{ padding: "4px 10px", fontSize: "11px", gap: "4px" }}
              >
                <CopyIcon size={12} /> Copy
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
                onClick={handleShareUrlCopy}
                className="btn-ghost"
                style={{ padding: "4px 10px", fontSize: "11px", gap: "4px" }}
              >
                <ShareIcon size={12} /> Copy Link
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
                // TODO: Generate QR code for shareUrl
                trackEvent("qr_code_requested");
              }}
            >
              <QRCodeIcon size={16} />
              <span>Generate QR Code</span>
            </button>
            <p style={{ fontSize: "11px", color: "var(--text-muted)", textAlign: "center" }}>
              Scan with recipient's phone for easy sharing
            </p>
          </div>

          {/* Uploaded file list */}
          {links.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <p className="section-label">Encrypted files uploaded</p>
              {links.map((file, index) => (
                <div key={index} className="file-item">
                  <span style={{ color: "var(--primary-teal)" }}><FileIcon /></span>
                  <span style={{ flex: 1, fontSize: "13px", color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {file.file_name}
                  </span>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)", flexShrink: 0 }}>
                    {formatBytes(file.file_size)}
                  </span>
                  <span style={{ 
                    fontSize: "9px", 
                    color: "var(--green-highlight)", 
                    background: "var(--green-light)", 
                    padding: "2px 6px", 
                    borderRadius: "4px",
                    fontWeight: 600,
                    flexShrink: 0
                  }}>
                    E2EE
                  </span>
                </div>
              ))}
            </div>
          )}

          <p style={{ fontSize: "12px", color: "var(--text-muted)", textAlign: "center", marginTop: "8px" }}>
            You can now close this page. The recipient can access the files using the share link before expiry.
          </p>
        </div>
      )}
    </div>
  );
}