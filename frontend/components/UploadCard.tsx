"use client";

import { useState } from "react";
import E2EEFileShare from "./E2EEFileShare";
import E2EETextShare from "./E2EETextShare";

function UploadTabIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
      <polyline points="17 8 12 3 7 8" />
      <line x1="12" y1="3" x2="12" y2="15" />
    </svg>
  );
}

function TextTabIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <polyline points="4 7 4 4 20 4 20 7" />
      <line x1="9" y1="20" x2="15" y2="20" />
      <line x1="12" y1="4" x2="12" y2="20" />
    </svg>
  );
}

function ShareArrow() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M4 12v8a2 2 0 002 2h12a2 2 0 002-2v-8" />
      <polyline points="16 6 12 2 8 6" />
      <line x1="12" y1="2" x2="12" y2="15" />
    </svg>
  );
}

function LockTabIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0110 0v4" />
    </svg>
  );
}

type Tab = "file" | "text" | "e2ee-file" | "e2ee-text";

export default function UploadCard() {
  const [tab, setTab] = useState<Tab>("e2ee-file");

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
        animation: "fadeInUp 0.6s cubic-bezier(0.22, 1, 0.36, 1) forwards",
      }}
    >
      {/* CARD HEADER */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <div style={{
            width: 36,
            height: 36,
            borderRadius: "10px",
            background: "var(--teal-light)",
            border: "1px solid rgba(7,140,145,0.24)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "var(--primary-teal)",
          }}>
            <ShareArrow />
          </div>
          <div>
            <h2 style={{ fontSize: "18px", fontWeight: 700, color: "var(--text-primary)", lineHeight: 1 }}>
              Share Securely
            </h2>
            <p style={{ fontSize: "12px", color: "var(--text-muted)", marginTop: "2px" }}>
              End-to-end encrypted file & text sharing
            </p>
          </div>
        </div>
        <span className="badge">
          <span className="badge-dot" />
          No Login
        </span>
      </div>

      {/* DIVIDER */}
      <div className="divider" />

      {/* TABS */}
      <div style={{
        display: "flex",
        gap: "4px",
        background: "var(--editor-workspace)",
        padding: "4px",
        borderRadius: "10px",
        border: "1px solid var(--border)",
      }}>
        <button
          className={`tab-btn ${tab === "e2ee-file" ? "active" : ""}`}
          onClick={() => setTab("e2ee-file")}
          style={{ flex: 1 }}
          id="tab-share-files-e2ee"
          title="Share files with end-to-end encryption"
        >
          <UploadTabIcon />
          <span style={{ marginLeft: "4px" }}>Files (E2EE)</span>
        </button>
        <button
          className={`tab-btn ${tab === "e2ee-text" ? "active" : ""}`}
          onClick={() => setTab("e2ee-text")}
          style={{ flex: 1 }}
          id="tab-share-text-e2ee"
          title="Share text with end-to-end encryption"
        >
          <TextTabIcon />
          <span style={{ marginLeft: "4px" }}>Text (E2EE)</span>
        </button>
        <button
          className={`tab-btn ${tab === "file" ? "active" : ""}`}
          onClick={() => setTab("file")}
          style={{ flex: 1 }}
          id="tab-upload-files-tools"
          title="Upload files for tool processing (server-side encrypted)"
        >
          <UploadTabIcon />
          <span style={{ marginLeft: "4px" }}>For Tools</span>
        </button>
      </div>

      {/* TAB CONTENT */}
      <div key={tab} className="animate-fadeIn">
        {tab === "e2ee-file" ? <E2EEFileShare /> : tab === "e2ee-text" ? <E2EETextShare /> : <div style={{ padding: "20px", textAlign: "center", color: "var(--text-muted)" }}>Legacy upload for tool processing - use E2EE tabs for secure sharing</div>}
      </div>
    </div>
  );
}