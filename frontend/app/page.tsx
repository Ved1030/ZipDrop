"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, Archive, Check, ChevronRight, CloudUpload, Code2, Download, FileImage, FileText, FileType, Gauge, Globe, Laptop, LayoutGrid, Lock, PenLine, RefreshCw, Timer, Upload } from "lucide-react";
import UploadCard from "../components/UploadCard";
import ReceiveCard from "../components/ReceiveCard";
import Navbar from "../components/Navbar";
import ZipDropLogo from "../components/brand/ZipDropLogo";
import PopularTools from "../components/PopularTools";
import WhatCanYouDo from "../components/WhatCanYouDo";
import SupportedFileFormats from "../components/SupportedFileFormats";
import HowToGuides from "../components/HowToGuides";
import FAQ from "../components/FAQ";
import AddToHomeScreenTip from "../components/AddToHomeScreenTip";
import { BRAND_DESCRIPTION, OG_IMAGE, SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, SITE_URL } from "@/lib/site";
import { TOOL_CATEGORIES as SHARED_TOOL_CATEGORIES } from "@/data/toolCategories";

/* ─── Background Waves ───────────────────── */

function ParticleBackground() {
  return (
    <div className="bg-waves" aria-hidden="true">
      <span className="wave wave-top" />
      <span className="wave wave-bottom" />
    </div>
  );
}

/* ─── HERO SECTION ──────────────────────── */

function Hero() {
  return (
    <section
      id="home"
      className="zd-hero"
      style={{
        position: "relative",
        zIndex: 1,
        width: "100%",
        minWidth: 0,
        maxWidth: "720px",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: "clamp(12px, 1.8vh, 16px)",
        textAlign: "center",
        padding: "clamp(24px, 4vh, 48px) var(--zd-page-gutter, 24px)",
        background: "transparent",
        animation: "fadeInDown 0.7s cubic-bezier(0.22, 1, 0.36, 1) forwards",
      }}
    >
      {/* Top badge */}
      <div className="badge hero-badge" style={{ fontSize: "11px", padding: "5px 14px" }}>
        <span className="badge-dot" />
        Free · No sign-up · No watermark
      </div>

      {/* Main brand logo */}
      <ZipDropLogo size="large" className="zd-hero-logo" />

      {/* H1 - Main headline for SEO */}
      <h1
        style={{
          fontSize: "clamp(32px, 4vw, 44px)",
          fontWeight: 700,
          lineHeight: 1.1,
          letterSpacing: "-0.02em",
          color: "var(--text-primary)",
          marginBottom: "16px",
          maxWidth: "640px",
        }}
      >
        Free Online File Sharing, PDF, Image & Document Tools
      </h1>

      {/* Description */}
      <p
        style={{
          fontSize: "clamp(18px, 2.2vw, 24px)",
          color: "var(--text-secondary)",
          lineHeight: 1.4,
          maxWidth: "640px",
          margin: 0,
          fontWeight: 400,
        }}
      >
        Share files with a 4-character code, convert documents, compress PDFs and images, remove image backgrounds, and edit files online with ZipDrop. No sign-up required.
      </p>

      {/* Supporting text */}
      <p
        className="zd-hero-para-2"
        style={{
          fontSize: "clamp(14px, 1.5vw, 16px)",
          color: "var(--text-muted)",
          lineHeight: 1.6,
          maxWidth: "560px",
          margin: 0,
        }}
      >
        Transfer files from phone to computer, or between any supported devices, using just a browser.
      </p>

      {/* Quick internal links to the highest-value tools */}
      <nav
        className="zd-hero-links"
        aria-label="Popular ZipDrop tools"
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "center",
          gap: "8px 18px",
          maxWidth: "560px",
          marginTop: "2px",
        }}
      >
        {[
          { href: "/conversion", label: "File converter" },
          { href: "/conversion/pdf-to-word", label: "PDF to Word" },
          { href: "/compression/pdf", label: "Compress PDF" },
          { href: "/image-tools/background-remover", label: "Background remover" },
        ].map((link) => (
          <Link
            key={link.href}
            href={link.href}
            style={{
              color: "var(--primary-teal)",
              fontSize: "13px",
              fontWeight: 600,
              textDecoration: "underline",
              textUnderlineOffset: "3px",
            }}
          >
            {link.label}
          </Link>
        ))}
      </nav>
    </section>
  );
}

/* ─── SHARE & RECEIVE PANELS ────────────── */

function ShareReceivePanels() {
  return (
    <section
      id="share-receive"
      style={{
        width: "100%",
        maxWidth: "1280px",
        display: "flex",
        gap: "24px",
        flexWrap: "wrap",
        justifyContent: "center",
        padding: "0 24px",
        animation: "fadeInUp 0.6s 0.1s cubic-bezier(0.22, 1, 0.36, 1) both",
      }}
    >
      <UploadCard />
      <ReceiveCard />
    </section>
  );
}

/* ─── HOW IT WORKS ──────────────────────── */

function HowItWorks() {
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

  return (
    <section
      id="how-it-works"
      className="hiw"
      style={{ animation: "fadeInUp 0.8s 0.2s cubic-bezier(0.22, 1, 0.36, 1) both" }}
    >
      <h2
        style={{
          fontSize: "13px",
          fontWeight: 600,
          color: "var(--text-muted)",
          letterSpacing: "0.12em",
          textTransform: "uppercase",
          marginBottom: "8px",
        }}
      >
        How ZipDrop Works
      </h2>

      <div className="hiw-grid">
        <article className="hiw-card hiw-card-upload">
          <div className="hiw-card-header">
            <div className="hiw-card-leading">
              <div className="hiw-card-icon"><Upload size={25} strokeWidth={2.2} aria-hidden="true" /></div>
              <div className="hiw-card-title-wrap"><span className="hiw-step-number">01</span><h3><span className="hiw-heading-line">Upload</span>{" "}<span className="hiw-heading-line">Your Files</span></h3></div>
            </div>
            <span className="hiw-card-badge">Unlimited Files</span>
          </div>
          <p className="hiw-card-description">Add any number of files. For transfers up to 1 GB, you can close the website after uploading. For larger transfers, keep the website open until the receiver gets the files.</p>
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
              <div className="hiw-card-title-wrap"><span className="hiw-step-number">02</span><h3><span className="hiw-heading-line">Get a 4-</span>{" "}<span className="hiw-heading-line">Character Code</span></h3></div>
            </div>
            <span className="hiw-card-badge"><RefreshCw size={14} /> New Code</span>
          </div>
          <p className="hiw-card-description">ZipDrop generates a four-character code that you can share with the receiver.</p>
          <div className="hiw-code-illustration" aria-live="polite">
            <div className="hiw-code-row"><strong>{demoCode}</strong><span className="hiw-code-divider" /><span className="hiw-countdown"><Timer size={25} /> {minutes}:{seconds}</span></div>
            <div className="hiw-secure-note"><Lock size={20} /> <strong>Secure &amp; Encrypted Transfer</strong></div>
          </div>
        </article>

        <article className="hiw-card hiw-card-receive">
          <div className="hiw-card-header">
            <div className="hiw-card-leading">
              <div className="hiw-card-icon"><Download size={25} strokeWidth={2.2} aria-hidden="true" /></div>
              <div className="hiw-card-title-wrap"><span className="hiw-step-number">03</span><h3><span className="hiw-heading-line">Enter</span>{" "}<span className="hiw-heading-line">Code to Receive</span></h3></div>
            </div>
            <span className="hiw-card-badge">Any Browser</span>
          </div>
          <p className="hiw-card-description">Open ZipDrop on another device and enter the four-character code. No login or app installation required.</p>
          <div className="hiw-devices-illustration" aria-hidden="true">
            <div className="hiw-laptop"><div className="hiw-screen"><span>{demoCode}</span></div><div className="hiw-laptop-base" /></div>
            <div className="hiw-phone"><span>{demoCode}</span><Check className="hiw-checkmark" size={17} /></div>
          </div>
        </article>

        <article className="hiw-card hiw-card-tools">
          <div className="hiw-card-header">
            <div className="hiw-card-leading">
              <div className="hiw-card-icon"><LayoutGrid size={25} strokeWidth={2.2} aria-hidden="true" /></div>
              <div className="hiw-card-title-wrap"><span className="hiw-step-number">04</span><h3><span className="hiw-heading-line">Receive</span>{" "}<span className="hiw-heading-line">&amp; Do More</span></h3></div>
            </div>
            <span className="hiw-card-badge">All-in-One Tools</span>
          </div>
          <p className="hiw-card-description">Receive your files, then compress, convert, edit or manage them with ZipDrop’s online tools.</p>
          <div className="hiw-folder-illustration" aria-hidden="true"><div className="hiw-folder-back" /><div className="hiw-folder-tab" /><div className="hiw-folder-front"><Check size={30} /></div></div>
          <div className="hiw-tool-links">
            <Link href="/compression" aria-label="Compress files"><span className="hiw-tool-icon hiw-tool-compress"><Archive size={22} /></span><small>Compress</small></Link>
            <Link href="/conversion" aria-label="Convert files"><span className="hiw-tool-icon hiw-tool-convert"><RefreshCw size={22} /></span><small>Convert</small></Link>
            <Link href="/image-tools/editor" aria-label="Edit files"><span className="hiw-tool-icon hiw-tool-edit"><PenLine size={22} /></span><small>Edit</small></Link>
            <Link href="/utility-tools" aria-label="More tools"><span className="hiw-tool-icon hiw-tool-more"><LayoutGrid size={22} /></span><small>More</small></Link>
          </div>
        </article>

        <span className="hiw-arrow hiw-arrow-1" aria-hidden="true"><ArrowRight size={23} /></span>
        <span className="hiw-arrow hiw-arrow-2" aria-hidden="true"><ArrowRight size={23} /></span>
        <span className="hiw-arrow hiw-arrow-3" aria-hidden="true"><ArrowRight size={23} /></span>
      </div>
    </section>
  );
}

/* ─── BENEFITS STRIP ────────────────────── */

const BENEFITS = [
  { title: "Fast Transfer", desc: "Share files with a 4-character code instead of an account.", icon: Gauge },
  { title: "No Sign-up", desc: "Use available features without creating an account.", icon: Lock },
  { title: "Works Across Networks", desc: "Files are retrieved over the internet, not just the same Wi-Fi.", icon: Globe },
  { title: "Cross-Device", desc: "Works across supported phones, tablets and computers.", icon: Laptop },
];

function BenefitsStrip() {
  return (
    <section
      id="benefits"
      style={{
        width: "100%",
        maxWidth: "1280px",
        padding: "clamp(24px, 3.5vh, 32px) 24px",
        animation: "fadeInUp 0.8s 0.3s cubic-bezier(0.22, 1, 0.36, 1) both",
      }}
    >
      <div className="benefits-strip">
        {BENEFITS.map(({ title, desc, icon: Icon }) => (
          <div key={title} className="benefit-item" style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            <div className="benefit-icon" style={{ color: "var(--primary-teal)" }}>
              <Icon size={24} strokeWidth={2} aria-hidden="true" />
            </div>
            <div className="benefit-content">
              <p className="benefit-title" style={{ fontSize: "16px", fontWeight: 600, color: "var(--text-primary)" }}>{title}</p>
              <p className="benefit-desc" style={{ fontSize: "13px", color: "var(--text-secondary)", lineHeight: 1.6 }}>{desc}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ─── TOOL CATEGORIES ───────────────────── */

// Keep the homepage category cards synchronized with the shared registry.
// This prevents a category from disappearing when its dedicated page is added.
const TOOL_CATEGORIES = SHARED_TOOL_CATEGORIES.map((category) => ({
  id: category.id,
  title: category.name,
  desc: category.id === "utility-tools"
    ? "Generate QR codes, calculate hashes and access useful everyday utilities."
    : category.description,
  icon: category.icon,
  color: category.iconColor,
  bg: category.iconBg,
  href: category.viewAllHref,
}));

function ToolCategories() {
  return (
    <section
      id="tool-categories"
      style={{
        width: "100%",
        maxWidth: "1280px",
        padding: "clamp(32px, 5vh, 48px) var(--zd-page-gutter, 24px) 0",
        animation: "fadeInUp 0.8s 0.4s cubic-bezier(0.22, 1, 0.36, 1) both",
      }}
    >
      {/* Section Header */}
      <div
        style={{
          textAlign: "center",
          maxWidth: "720px",
          margin: "0 auto clamp(32px, 5vh, 48px)",
        }}
      >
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
          Explore ZipDrop Tools
        </h2>
        <p
          style={{
            fontSize: "clamp(15px, 1.6vw, 16px)",
            color: "var(--text-secondary)",
            lineHeight: 1.7,
          }}
        >
          Everything you need to share, convert, compress, edit and manage your files.
        </p>
      </div>

      {/* Category Grid */}
      <div className="tools-grid">
        {TOOL_CATEGORIES.map((cat) => (
          <Link
            key={cat.id}
            href={cat.href}
            style={{
              textDecoration: "none",
              color: "inherit",
              display: "block",
            }}
          >
            <div className="tool-category-card-new">
              <div className="tool-category-card-top">
                <div className="tool-category-icon-new" style={{ color: cat.color, background: cat.bg }}>
                  <cat.icon size={24} strokeWidth={2} aria-hidden="true" />
                </div>
                <h3 className="tool-category-title-new">{cat.title}</h3>
                <div className="tool-category-arrow-new" aria-hidden="true">
                  <ChevronRight size={20} strokeWidth={2.5} />
                </div>
              </div>
              <p className="tool-category-desc-new">{cat.desc}</p>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}

/* ─── PAGE ───────────────────────────────── */

export default function Home() {
  const softwareApplicationData = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    "@id": `${SITE_URL}/#software`,
    name: SITE_NAME,
    url: `${SITE_URL}/`,
    applicationCategory: "UtilitiesApplication",
    operatingSystem: "Web",
    inLanguage: "en",
    isAccessibleForFree: true,
    description: BRAND_DESCRIPTION,
    creator: { "@id": `${SITE_URL}/#organization` },
    publisher: { "@id": `${SITE_URL}/#organization` },
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
      availability: "https://schema.org/InStock",
    },
    screenshot: `${SITE_URL}${OG_IMAGE}`,
    featureList: [
      "File and text sharing with a four-character code; server shares expire after 15 minutes",
      "Text sharing between devices",
      "Phone to computer file transfer",
      "Multiple files in one transfer",
      "PDF to Word conversion",
      "PDF to Excel conversion",
      "PDF to PowerPoint conversion",
      "PDF to JPG conversion",
      "PDF to PNG conversion",
      "PDF to Text conversion",
      "PDF to HTML conversion",
      "Word to PDF conversion",
      "Excel to PDF conversion",
      "PowerPoint to PDF conversion",
      "Image format conversion (JPG, PNG, WEBP, SVG)",
      "PDF compression with target size presets",
      "JPG, PNG, WEBP image compression",
      "AI-powered image background removal",
      "Online PDF editor",
      "Online Word editor",
      "No account required",
    ],
  };

  const webPageData = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": `${SITE_URL}/#webpage`,
    url: `${SITE_URL}/`,
    name: SITE_TITLE,
    description: SITE_DESCRIPTION,
    isPartOf: { "@id": `${SITE_URL}/#website` },
    about: { "@id": `${SITE_URL}/#software` },
    primaryImageOfPage: {
      "@type": "ImageObject",
      url: `${SITE_URL}${OG_IMAGE}`,
      width: 1200,
      height: 630,
    },
    inLanguage: "en",
  };

  return (
    <>
      {/* Background layers */}
      <ParticleBackground />

      <Navbar />

      {/* Structured Data - WebPage, SoftwareApplication */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(webPageData) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareApplicationData) }}
      />

      <main
        style={{
          position: "relative",
          zIndex: 1,
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          paddingTop: "clamp(16px, 2vh, 24px)",
          paddingBottom: "clamp(40px, 6vh, 64px)",
          paddingLeft: "var(--zd-page-gutter, 24px)",
          paddingRight: "var(--zd-page-gutter, 24px)",
          gap: "clamp(24px, 3.5vh, 48px)",
        }}
      >
        {/* ── HERO SECTION ── */}
        <Hero />

        {/* ── SHARE & RECEIVE PANELS ── */}
        <ShareReceivePanels />

        {/* ── HOW IT WORKS ── */}
        <HowItWorks />

        {/* ── BENEFITS STRIP ── */}
        <BenefitsStrip />

        {/* ── TOOL CATEGORIES ── */}
        <ToolCategories />

        {/* ── POPULAR TOOLS ── */}
        <PopularTools />

        {/* ── WHAT YOU CAN DO ── */}
        <WhatCanYouDo />

        {/* ── SUPPORTED FILE FORMATS ── */}
        <SupportedFileFormats />

        {/* ── HOW-TO GUIDES ── */}
        <HowToGuides />

        {/* ── FAQ ── */}
        <FAQ />
      </main>

      <AddToHomeScreenTip />
    </>
  );
}
