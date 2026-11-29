"use client";

import { useState, useEffect, useRef } from "react";
import { 
  downloadFileE2EE, 
  receiveTextE2EE, 
  E2EEDownloadResult,
} from "../utils/api";
import { 
  decryptFile, 
  decryptText,
  parseE2EEReceiveUrl,
  extractE2EESecretFromHash,
  clearE2EESecretFromUrl,
  isE2EEAvailable,
  E2EEError
} from "../utils/e2ee";
import { trackEvent } from "../utils/api";
import ZDReceivedFileCard from "./ZDReceivedFileCard";

function SearchIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
      <circle cx="11" cy="11" r="8" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  );
}

function DownloadIcon({ size = 13 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}

function FileIcon({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
      <polyline points="14 2 14 8 20 8" />
    </svg>
  );
}

function LockIcon({ size = 14, color }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color || "currentColor"} strokeWidth="1.5" style={{ color: color || "inherit" }}>
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0110 0v4" />
    </svg>
  );
}

function CheckIcon({ size = 13, color }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color || "currentColor"} strokeWidth="2.5" style={{ color: color || "inherit" }}>
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function CopyIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
      <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
    </svg>
  );
}

function ZipIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <polyline points="21 8 21 21 3 21 3 8" />
      <rect x="1" y="3" width="22" height="5" />
      <line x1="10" y1="12" x2="14" y2="12" />
    </svg>
  );
}

function AlertIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="8" x2="12" y2="12" />
      <line x1="12" y1="16" x2="12.01" y2="16" />
    </svg>
  );
}

interface ReceivedFile {
  file_name: string;
  file_url: string;
  file_size?: number;
  mime_type?: string;
}

export default function E2EEReceiveCard({
  onFileReceived,
  set_zd_editorOpen,
  set_zd_currentFile
}: {
  onFileReceived?: (file: any) => void;
  set_zd_editorOpen: (open: boolean) => void;
  set_zd_currentFile: (file: any) => void;
}) {
  const [digits, setDigits] = useState<string[]>(["", "", "", ""]);
  const [focusedIndex, setFocusedIndex] = useState<number | null>(null);
  const [files, setFiles] = useState<ReceivedFile[]>([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [decrypting, setDecrypting] = useState(false);
  const [error, setError] = useState("");
  const [fetched, setFetched] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isE2EE, setIsE2EE] = useState(false);
  const [secret, setSecret] = useState("");
  const [decryptProgress, setDecryptProgress] = useState<{ file: string; value: number } | null>(null);

  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  const code = digits.join("");

  // Check for E2EE secret in URL fragment on mount
  useEffect(() => {
    const urlSecret = extractE2EESecretFromHash();
    if (urlSecret) {
      setSecret(urlSecret);
      setIsE2EE(true);
      // Clear the secret from URL for security
      clearE2EESecretFromUrl();
    }
  }, []);

  /* ── DIGIT INPUT HANDLERS ── */

  const handleDigitChange = (index: number, value: string) => {
    const char = value.replace(/[^A-Za-z0-9]/g, "").slice(-1);
    const newDigits = [...digits];
    newDigits[index] = char.toUpperCase();
    setDigits(newDigits);
    setError("");
    if (char && index < 3) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleDigitKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
    if (e.key === "Enter" && code.length === 4) receiveData();
  };

  const handleDigitPaste = (e: React.ClipboardEvent) => {
    const pasted = e.clipboardData.getData("text").replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 4);
    if (pasted.length > 0) {
      const newDigits = ["", "", "", ""];
      for (let i = 0; i < pasted.length && i < 4; i++) {
        newDigits[i] = pasted[i];
      }
      setDigits(newDigits);
      const nextFocus = Math.min(pasted.length, 3);
      inputRefs.current[nextFocus]?.focus();
    }
    e.preventDefault();
  };

  /* ── RECEIVE DATA ── */

  const receiveData = async () => {
    if (code.length !== 4) {
      setError("Please fill in all 4 characters.");
      return;
    }
    setLoading(true);
    setError("");
    setFetched(false);
    setCopied(false);
    setIsE2EE(false);
    setSecret("");
    setDecryptProgress(null);
    
    try {
      // First, check if it's an E2EE share by calling receive endpoint
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || "https://api.getzipdrop.com"}/receive/${code}`);
      
      if (!res.ok) throw new Error("Invalid code");
      
      const data = await res.json();
      
      // Check if the response indicates E2EE
      // For E2EE, we need the secret to decrypt
      if (data.type === "files") {
        setFiles(data.files);
        setText("");
        setIsE2EE(data.isE2EE || false);
      } else if (data.type === "text") {
        setText(data.text);
        setFiles([]);
        setIsE2EE(data.isE2EE || false);
      }
      
      setFetched(true);
      
      // If E2EE but no secret in URL, prompt user
      if ((data.isE2EE || data.e2ee) && !secret) {
        setError("This share is end-to-end encrypted. Please use the secure share link (with #secret) to access it.");
      }
    } catch (err) {
      console.error(err);
      setError("No data found for this code. Double-check and retry.");
    } finally {
      setLoading(false);
    }
  };

  const handleE2EEDecrypt = async () => {
    if (!secret) {
      setError("Please provide the decryption secret from the share link.");
      return;
    }
    
    setDecrypting(true);
    setError("");
    
    try {
      if (files.length > 0) {
        // Decrypt files
        const decryptedFiles: ReceivedFile[] = [];
        
        for (let i = 0; i < files.length; i++) {
          const file = files[i];
          setDecryptProgress({ file: file.file_name, value: 0 });
          
          try {
            const result = await downloadFileE2EE(code, i);
            
            // Parse the encrypted blob to extract header and chunks
            const arrayBuffer = await result.blob.arrayBuffer();
            const uint8Array = new Uint8Array(arrayBuffer);
            
            // Parse header to get chunk count and chunk sizes
            const headerView = new DataView(arrayBuffer.slice(0, 19));
            const version = headerView.getUint8(0);
            const nonceLength = headerView.getUint32(1, false);
            const chunkCount = headerView.getUint32(5, false);
            const fileSize = Number(headerView.getBigUint64(9, false));
            const fileNameLength = headerView.getUint16(17, false);
            
            const headerStart = 19;
            const fileNameEnd = headerStart + fileNameLength;
            const nonceStart = fileNameEnd;
            const nonceEnd = nonceStart + nonceLength;
            const chunkSizesOffset = nonceEnd;
            
            // Parse chunk sizes
            let chunkSizes: number[] = [];
            let headerSize = chunkSizesOffset + 4; // +4 for chunkSizesCount
            
            if (arrayBuffer.byteLength >= chunkSizesOffset + 4) {
              const chunkSizesCountView = new DataView(arrayBuffer, chunkSizesOffset);
              const chunkSizesCount = chunkSizesCountView.getUint32(0, false);
              
              if (arrayBuffer.byteLength >= chunkSizesOffset + 4 + chunkSizesCount * 8) {
                const sizesView = new DataView(arrayBuffer, chunkSizesOffset + 4);
                for (let c = 0; c < chunkSizesCount; c++) {
                  chunkSizes.push(Number(sizesView.getBigUint64(c * 8, false)));
                }
                headerSize = chunkSizesOffset + 4 + chunkSizesCount * 8;
              }
            }
            
            const headerB64 = btoa(String.fromCharCode(...uint8Array.slice(0, headerSize)));
            
            // Extract chunks using chunk sizes
            const chunks: string[] = [];
            let offset = headerSize;
            
            for (let c = 0; c < chunkCount; c++) {
              const chunkSize = chunkSizes.length > c ? chunkSizes[c] : 0;
              // Each chunk is encrypted with AES-GCM (ciphertext + 16 byte auth tag)
              const encryptedChunkSize = chunkSize > 0 ? chunkSize + 16 : (arrayBuffer.byteLength - offset);
              
              if (offset + encryptedChunkSize > arrayBuffer.byteLength) {
                throw new Error(`Chunk ${c} extends beyond file boundary`);
              }
              
              const chunkData = uint8Array.slice(offset, offset + encryptedChunkSize);
              chunks.push(btoa(String.fromCharCode(...chunkData)));
              offset += encryptedChunkSize;
            }
            
            // Verify we consumed the entire file (minus wrapped key at the end)
            // The wrapped key is at the end of the file
            if (offset !== arrayBuffer.byteLength) {
              // There's a wrapped key at the end - that's expected for server-side encrypted files
              // But for E2EE files, the wrapped key should not be there
              // Just warn and continue
              console.warn(`E2EE file has ${arrayBuffer.byteLength - offset} bytes remaining after chunks (likely wrapped key)`);
            }
            
            const encryptedData = {
              key: secret,
              header: headerB64,
              chunks,
              fileName: result.filename,
              fileSize,
              mimeType: result.mimeType,
              chunkCount,
            };
            
            const decrypted = await decryptFile(
              encryptedData,
              secret,
              (p) => setDecryptProgress({ file: file.file_name, value: p })
            );
            
            decryptedFiles.push({
              file_name: decrypted.fileName,
              file_url: URL.createObjectURL(decrypted.blob),
              file_size: decrypted.fileSize,
              mime_type: decrypted.mimeType,
            });
          } catch (err) {
            console.error(`Failed to decrypt file ${i}:`, err);
            throw new Error(`Failed to decrypt ${file.file_name}`);
          }
        }
        
        setFiles(decryptedFiles);
        setDecryptProgress(null);
      } else if (text) {
        // Decrypt text
        setDecryptProgress({ file: "Decrypting text...", value: 0.5 });
        
        try {
          const encryptedBlob = await receiveTextE2EE(code);
          const arrayBuffer = await encryptedBlob.arrayBuffer();
          
          // Parse the encrypted text format
          const decoder = new TextDecoder();
          const encryptedData = JSON.parse(decoder.decode(arrayBuffer));
          
          const decryptedText = await decryptText(encryptedData, secret);
          
          setText(decryptedText);
          setDecryptProgress(null);
        } catch (err) {
          console.error("Failed to decrypt text:", err);
          throw new Error("Failed to decrypt text");
        }
      }
      
      setIsE2EE(true);
      trackEvent("e2ee_decrypt_success");
    } catch (err) {
      const errorMessage = err instanceof E2EEError ? err.message : "Decryption failed. Please check the secret and try again.";
      setError(errorMessage);
      setDecryptProgress(null);
    } finally {
      setDecrypting(false);
    }
  };

  /* ── COPY TEXT ── */

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const el = document.createElement("textarea");
      el.value = text;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  /* ── ZIP DOWNLOAD ── */

  const downloadZip = () => {
    const link = document.createElement("a");
    link.href = `${process.env.NEXT_PUBLIC_API_URL || "https://api.getzipdrop.com"}/download-zip/${code}`;
    link.download = `zipdrop-${code}.zip`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div
      className="glass-card"
      style={{
        width: "100%",
        maxWidth: "420px",
        padding: "clamp(20px, 2.6vh, 28px)",
        display: "flex",
        flexDirection: "column",
        gap: "clamp(16px, 2.2vh, 20px)",
        animation: "fadeInUp 0.6s 0.15s cubic-bezier(0.22, 1, 0.36, 1) both",
      }}
    >
      {/* ── HEADER ── */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <div style={{
            width: "40px",
            height: "40px",
            borderRadius: "10px",
            background: isE2EE ? "var(--green-light)" : "var(--blue-light)",
            border: isE2EE 
              ? "1px solid rgba(34,197,94,0.22)" 
              : "1px solid rgba(22, 141, 187, 0.22)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: isE2EE ? "var(--green-highlight)" : "var(--secondary-blue)",
            flexShrink: 0,
          }}>
            {isE2EE ? <LockIcon size={18} /> : <SearchIcon />}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
            <span style={{
              fontSize: "16px",
              fontWeight: 700,
              color: "var(--text-primary)",
              letterSpacing: "-0.01em",
              lineHeight: 1,
            }}>
              Receive
            </span>
            <span style={{
              fontSize: "12px",
              color: "var(--text-secondary)",
              lineHeight: 1,
            }}>
              {isE2EE ? "End-to-end encrypted" : "Enter a code to retrieve"}
            </span>
          </div>
        </div>

        <div style={{
          display: "flex",
          alignItems: "center",
          gap: "5px",
          padding: "5px 10px",
          borderRadius: "20px",
          background: isE2EE ? "var(--green-light)" : "var(--blue-light)",
          border: isE2EE 
            ? "1px solid rgba(34,197,94,0.20)" 
            : "1px solid rgba(22, 141, 187, 0.20)",
          color: isE2EE ? "var(--green-highlight)" : "var(--secondary-blue)",
          fontSize: "11px",
          fontWeight: 600,
          letterSpacing: "0.05em",
          textTransform: "uppercase" as const,
        }}>
          {isE2EE ? "E2EE Secured" : "Code Access"}
        </div>
      </div>

      {/* ── DIVIDER ── */}
      <div className="divider" />

      {/* ── INSTRUCTION TEXT ── */}
      <p style={{
        fontSize: "13px",
        color: "var(--text-secondary)",
        textAlign: "center",
        lineHeight: 1.6,
        margin: 0,
      }}>
        Enter the{" "}
        <strong style={{ color: "var(--text-primary)", fontWeight: 700 }}>
          4-character code
        </strong>{" "}
        from the sender
        {isE2EE && <span style={{ color: "var(--green-highlight)", marginLeft: "6px" }}><LockIcon size={12} /> E2EE</span>}
      </p>

      {/* ── DIGIT BOXES ── */}
      <div style={{ display: "flex", gap: "10px", justifyContent: "center" }}>
        {digits.map((char, i) => {
          const isFocused = focusedIndex === i;
          const isFilled = char !== "";
          return (
            <div
              key={i}
              onClick={() => inputRefs.current[i]?.focus()}
              style={{
                position: "relative",
                width: "68px",
                height: "76px",
                borderRadius: "14px",
                background: isFilled
                  ? (isE2EE ? "var(--green-light)" : "var(--blue-light)")
                  : "var(--bg-card)",
                border: isFocused
                  ? (isE2EE ? "1.5px solid var(--green-highlight)" : "1.5px solid var(--secondary-blue)")
                  : isFilled
                    ? (isE2EE ? "1.5px solid rgba(34,197,94,0.42)" : "1.5px solid rgba(22, 141, 187, 0.42)")
                    : "1.5px solid var(--border)",
                boxShadow: isFocused
                  ? (isE2EE ? "0 0 0 3px rgba(34,197,94,0.10)" : "0 0 0 3px rgba(22, 141, 187, 0.10)")
                  : "none",
                cursor: "text",
                transition: "all 0.2s ease",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                overflow: "hidden",
              }}
            >
              <input
                ref={(el) => { inputRefs.current[i] = el; }}
                id={`receive-digit-${i}`}
                type="text"
                inputMode="text"
                maxLength={1}
                value={char}
                onChange={(e) => handleDigitChange(i, e.target.value)}
                onKeyDown={(e) => handleDigitKeyDown(i, e)}
                onPaste={handleDigitPaste}
                onFocus={() => setFocusedIndex(i)}
                onBlur={() => setFocusedIndex(null)}
                style={{
                  position: "absolute",
                  inset: 0,
                  width: "100%",
                  height: "100%",
                  opacity: 0,
                  cursor: "text",
                  zIndex: 2,
                  border: "none",
                  outline: "none",
                  background: "transparent",
                  textTransform: "uppercase",
                }}
              />

              <span style={{
                fontFamily: "var(--font-mono)",
                fontSize: "34px",
                fontWeight: 700,
                color: isFilled ? (isE2EE ? "var(--green-highlight)" : "var(--secondary-blue)") : "#B9C7D0",
                letterSpacing: 0,
                userSelect: "none",
                pointerEvents: "none",
                position: "relative",
                zIndex: 1,
                transition: "all 0.15s ease",
                animation: isFilled ? "codeReveal 0.25s ease forwards" : "none",
              }}>
                {isFilled ? char : (isFocused ? "┃" : "—")}
              </span>
            </div>
          );
        })}
      </div>

      {/* ── SECRET INPUT (for E2EE) ── */}
      {fetched && isE2EE && !secret && (
        <div style={{ 
          padding: "12px", 
          background: "var(--yellow-light)", 
          border: "1px solid rgba(234,179,8,0.30)", 
          borderRadius: "8px",
          color: "var(--yellow-dark)"
        }}>
          <p style={{ fontSize: "13px", margin: 0, display: "flex", alignItems: "center", gap: "8px" }}>
            <LockIcon size={16} />
            <strong>This share is end-to-end encrypted.</strong> Please use the complete secure share link 
            (format: <code>https://getzipdrop.com/receive/{code}#secret</code>) or enter the decryption secret below.
          </p>
          <div style={{ marginTop: "10px", display: "flex", gap: "8px" }}>
            <input
              type="text"
              placeholder="Paste decryption secret here"
              value={secret}
              onChange={(e) => setSecret(e.target.value)}
              style={{
                flex: 1,
                padding: "10px 12px",
                borderRadius: "8px",
                border: "1px solid var(--border)",
                background: "var(--bg-card)",
                color: "var(--text-primary)",
                fontFamily: "var(--font-mono)",
                fontSize: "12px",
              }}
            />
            <button
              className="btn-cyan"
              onClick={handleE2EEDecrypt}
              disabled={decrypting || !secret}
              style={{ padding: "10px 16px", whiteSpace: "nowrap" }}
            >
              <LockIcon size={14} /> Decrypt
            </button>
          </div>
        </div>
      )}

      {/* ── ERROR ── */}
      {error && (
        <p style={{
          fontSize: "12px",
          color: "var(--danger)",
          textAlign: "center",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: "5px",
          padding: "8px 12px",
          background: "var(--danger-light)",
          border: "1px solid rgba(214,69,69,0.20)",
          borderRadius: "8px",
          margin: 0,
        }}>
          <AlertIcon />
          {error}
        </p>
      )}

      {/* ── DECRYPT PROGRESS ── */}
      {decrypting && decryptProgress && (
        <div style={{ 
          padding: "12px", 
          background: "var(--blue-light)", 
          border: "1px solid rgba(22,141,187,0.20)", 
          borderRadius: "8px",
          color: "var(--secondary-blue)"
        }}>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "6px" }}>
            <span style={{ fontSize: "12px", fontWeight: 500 }}>Decrypting: {decryptProgress.file}</span>
            <span style={{ fontSize: "12px", fontFamily: "var(--font-mono)" }}>{Math.round(decryptProgress.value * 100)}%</span>
          </div>
          <div style={{ height: "4px", background: "var(--border)", borderRadius: "2px", overflow: "hidden" }}>
            <div style={{
              height: "100%",
              width: `${Math.min(decryptProgress.value, 1) * 100}%`,
              background: isE2EE ? "var(--green-highlight)" : "var(--secondary-blue)",
              borderRadius: "2px",
              transition: "width 0.3s ease",
            }} />
          </div>
        </div>
      )}

      {/* ── RECEIVE / DECRYPT BUTTON ── */}
      {!fetched ? (
        <button
          id="btn-receive"
          className="btn-blue"
          onClick={receiveData}
          disabled={loading || code.length !== 4}
          style={{
            width: "100%",
            padding: "14px",
            fontSize: "15px",
            fontWeight: 700,
            letterSpacing: "0.04em",
            opacity: loading || code.length !== 4 ? 0.45 : 1,
            cursor: loading || code.length !== 4 ? "not-allowed" : "pointer",
          }}
        >
          <span className="shimmer" />
          {loading ? (
            <>
              <span className="spinner" />
              Retrieving…
            </>
          ) : (
            <>
              <SearchIcon />
              Receive
            </>
          )}
        </button>
      ) : isE2EE && !secret ? (
        <button
          className="btn-cyan"
          onClick={handleE2EEDecrypt}
          disabled={decrypting || !secret}
          style={{
            width: "100%",
            padding: "14px",
            fontSize: "15px",
            fontWeight: 700,
            letterSpacing: "0.04em",
            opacity: decrypting || !secret ? 0.45 : 1,
            cursor: decrypting || !secret ? "not-allowed" : "pointer",
          }}
        >
          <span className="shimmer" />
          {decrypting ? (
            <>
              <span className="spinner" />
              Decrypting…
            </>
          ) : (
            <>
              <LockIcon />
              Decrypt Files
            </>
          )}
        </button>
      ) : null}

      {/* ── TEXT RESULT ── */}
      {fetched && text && (
        <div className="animate-fadeIn" style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          <div className="divider" />

          <span className="section-label">RECEIVED TEXT {isE2EE && <LockIcon size={12} color="var(--green-highlight)" />}</span>

          {/* Text block */}
          <div className="code-block" style={{ position: "relative" }}>
            <button
              id="btn-copy-text"
              className="btn-ghost"
              onClick={handleCopy}
              style={{
                position: "absolute",
                top: "12px",
                right: "12px",
                padding: "4px 10px",
                display: "flex",
                alignItems: "center",
                gap: "5px",
                fontSize: "12px",
                fontWeight: 600,
                color: copied ? "var(--secondary-blue)" : undefined,
                border: copied ? "1px solid rgba(22,141,187,0.30)" : undefined,
                background: copied ? "var(--blue-light)" : undefined,
                transition: "all 0.2s ease",
                zIndex: 10,
              }}
            >
              {copied ? <CheckIcon /> : <CopyIcon />}
              {copied ? "Copied!" : "Copy"}
            </button>
            <pre style={{ margin: 0, whiteSpace: "pre-wrap", wordBreak: "break-word", paddingRight: "80px" }}>{text}</pre>
          </div>
        </div>
      )}

      {/* ── FILE RESULTS ── */}
      {fetched && files.length > 0 && (
        <div className="animate-fadeIn" style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          <div className="divider" />

          {/* Header row */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <span className="section-label">
              {files.length} file{files.length !== 1 ? "s" : ""} received
              {isE2EE && <LockIcon size={12} color="var(--green-highlight)" />}
            </span>
            {files.length > 1 && (
              <button
                id="btn-download-zip-top"
                className="btn-ghost"
                onClick={downloadZip}
                style={{ padding: "4px 10px" }}
              >
                <ZipIcon />
                Download All (ZIP)
              </button>
            )}
          </div>

          {/* File list */}
          <div>
            {files.map((file, index) => (
              <ZDReceivedFileCard key={index} file={file} />
            ))}
          </div>

          {/* Full-width Download All ZIP */}
          {files.length > 1 && (
            <button
              id="btn-download-zip-bottom"
              className="btn-blue"
              onClick={downloadZip}
              style={{
                width: "100%",
                padding: "13px",
                fontSize: "14px",
                fontWeight: 600,
              }}
            >
              <span className="shimmer" />
              <ZipIcon />
              Download All (ZIP)
            </button>
          )}
        </div>
      )}
    </div>
  );
}