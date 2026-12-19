"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, Archive, Check, CloudUpload, Code2, Download, FileImage, FileText, FileType, LayoutGrid, Lock, PenLine, RefreshCw, Timer, Upload } from "lucide-react";

export default function HowItWorks() {
  const [demoCode, setDemoCode] = useState("6XJA");
  const [secondsLeft, setSecondsLeft] = useState(15 * 60);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setSecondsLeft((seconds) => {
        if (seconds <= 1) {
          const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
          const nextCode = Array.from({ length: 4 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join("");
          setDemoCode(nextCode);
          return 15 * 60;
        }
        return seconds - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const minutes = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const seconds = String(secondsLeft % 60).padStart(2, "0");
  const demoCharacters = Array.from(demoCode);

  return (
    <section
      id="how-it-works"
      className="hiw"
      style={{ animation: "fadeInUp 0.8s 0.2s cubic-bezier(0.22, 1, 0.36, 1) both" }}
    >
      <div style={{ textAlign: "center", maxWidth: "720px", width: "100%" }}>
        <h2
          style={{
            fontSize: "clamp(30px, 3.5vw, 34px)",
            fontWeight: 650,
            lineHeight: 1.2,
            letterSpacing: "-0.02em",
            color: "var(--text-primary)",
            marginBottom: "12px",
          }}
        >
          How to Share Files with ZipDrop
        </h2>
        <p
          style={{
            fontSize: "clamp(15px, 1.6vw, 16px)",
            color: "var(--text-secondary)",
            lineHeight: 1.7,
            margin: 0,
          }}
        >
          Share files across devices in four simple steps, then convert, compress, edit or manage them with ZipDrop’s online tools.
        </p>
      </div>

      <div className="hiw-grid">
        <article className="hiw-card hiw-card-upload">
          <div className="hiw-card-header">
            <div className="hiw-card-leading">
              <div className="hiw-card-icon"><Upload size={25} strokeWidth={2.2} aria-hidden="true" /></div>
              <div className="hiw-card-title-wrap"><span className="hiw-step-number">01</span><h3><span className="hiw-heading-line">Select</span>{" "}<span className="hiw-heading-line">Your Files</span></h3></div>
            </div>
          </div>
          <p className="hiw-card-description">Add files or folders on the sending device. For a message or link, choose Share Text. Selections up to 1 GB combined use temporary server storage; larger selections use direct transfer.</p>
          <div className="hiw-upload-illustration" aria-hidden="true">
            <CloudUpload className="hiw-cloud" size={42} strokeWidth={1.8} />
            <strong>Drag &amp; drop files here</strong>
            <div className="hiw-file-icons"><span className="hiw-file-image"><FileImage size={24} /></span><span className="hiw-file-pdf"><FileText size={24} /></span><span className="hiw-file-word"><FileType size={24} /></span><span className="hiw-file-image hiw-file-image-alt"><FileImage size={24} /></span></div>
          </div>
        </article>

        <article className="hiw-card hiw-card-code">
          <div className="hiw-card-header">
            <div className="hiw-card-leading">
              <div className="hiw-card-icon"><Code2 size={25} strokeWidth={2.2} aria-hidden="true" /></div>
              <div className="hiw-card-title-wrap"><span className="hiw-step-number">02</span><h3><span className="hiw-heading-line">Get Your</span>{" "}<span className="hiw-heading-line">Code</span></h3></div>
            </div>
          </div>
          <p className="hiw-card-description">Start sharing and send the 4-character code to your recipient.</p>
          <div className="hiw-code-illustration" aria-live="polite">
            <div className="hiw-code-row"><strong>{demoCode}</strong><span className="hiw-code-divider" /><span className="hiw-countdown"><Timer size={25} /> {minutes}:{seconds}</span></div>
            <div className="hiw-secure-note"><Lock size={20} /> <strong>Stored shares expire after 15 minutes</strong></div>
          </div>
        </article>

        <article className="hiw-card hiw-card-receive">
          <div className="hiw-card-header">
            <div className="hiw-card-leading">
              <div className="hiw-card-icon"><Download size={25} strokeWidth={2.2} aria-hidden="true" /></div>
              <div className="hiw-card-title-wrap"><span className="hiw-step-number">03</span><h3><span className="hiw-heading-line">Enter the</span>{" "}<span className="hiw-heading-line">Code</span></h3></div>
            </div>
          </div>
          <p className="hiw-card-description">Open ZipDrop on the receiving device, enter the code and select Receive.</p>
          <div className="hiw-devices-illustration" aria-hidden="true">
            <div className="hiw-device-backdrop" />
            <div className="hiw-laptop">
              <div className="hiw-browser-bar"><span className="hiw-browser-dot hiw-browser-dot-red" /><span className="hiw-browser-dot hiw-browser-dot-yellow" /><span className="hiw-browser-dot hiw-browser-dot-green" /></div>
              <div className="hiw-screen"><strong>Enter Code</strong><span className="hiw-code-boxes">{demoCharacters.map((character, index) => <span key={`laptop-${character}-${index}`}>{character}</span>)}</span></div>
              <div className="hiw-laptop-base"><span /><span /><span /></div>
            </div>
            <div className="hiw-phone">
              <div className="hiw-phone-speaker" />
              <div className="hiw-phone-screen"><strong>Enter Code</strong><span className="hiw-code-boxes">{demoCharacters.map((character, index) => <span key={`phone-${character}-${index}`}>{character}</span>)}</span></div>
              <span className="hiw-device-check"><Check size={18} /></span>
            </div>
          </div>
        </article>

        <article className="hiw-card hiw-card-tools">
          <div className="hiw-card-header">
            <div className="hiw-card-leading">
              <div className="hiw-card-icon"><LayoutGrid size={25} strokeWidth={2.2} aria-hidden="true" /></div>
              <div className="hiw-card-title-wrap"><span className="hiw-step-number">04</span><h3><span className="hiw-heading-line">Save Your</span>{" "}<span className="hiw-heading-line">Files</span></h3></div>
            </div>
          </div>
          <p className="hiw-card-description">Download the files or copy the shared text. For direct transfers, keep both devices connected until completion.</p>
          <div className="hiw-folder-illustration" aria-hidden="true"><div className="hiw-folder-back" /><div className="hiw-folder-tab" /><div className="hiw-folder-front"><Check size={30} /></div></div>
          <div className="hiw-tool-links">
            <Link href="/compression" aria-label="Compress files"><span className="hiw-tool-icon hiw-tool-compress"><Archive size={22} /></span><small>Compress</small></Link>
            <Link href="/conversion" aria-label="Convert files"><span className="hiw-tool-icon hiw-tool-convert"><RefreshCw size={22} /></span><small>Convert</small></Link>
            <Link href="/image-tools/editor" aria-label="Edit files"><span className="hiw-tool-icon hiw-tool-edit"><PenLine size={22} /></span><small>Edit</small></Link>
            <Link href="/utility-tools" aria-label="More Utility Tools"><span className="hiw-tool-icon hiw-tool-more"><LayoutGrid size={22} /></span><small>More Utility Tools</small></Link>
          </div>
        </article>

        <span className="hiw-arrow hiw-arrow-1" aria-hidden="true"><ArrowRight size={23} /></span>
        <span className="hiw-arrow hiw-arrow-2" aria-hidden="true"><ArrowRight size={23} /></span>
        <span className="hiw-arrow hiw-arrow-3" aria-hidden="true"><ArrowRight size={23} /></span>
      </div>
    </section>
  );
}
