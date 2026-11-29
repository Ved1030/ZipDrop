"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowDownToLine, BookOpen, Code2, Gauge, Globe, Laptop, Lock, Upload, FileText, Image, Settings, ChevronRight, Archive, Type, PenTool } from "lucide-react";
import UploadCard from "../components/UploadCard";
import E2EEReceiveCard from "../components/E2EEReceiveCard";
import Navbar from "../components/Navbar";
import ZipDropLogo from "../components/brand/ZipDropLogo";
import PopularTools from "../components/PopularTools";
import WhatCanYouDo from "../components/WhatCanYouDo";
import SupportedFileFormats from "../components/SupportedFileFormats";
import HowToGuides from "../components/HowToGuides";
import FAQ from "../components/FAQ";
import AddToHomeScreenTip from "../components/AddToHomeScreenTip";
import { BRAND_DESCRIPTION, OG_IMAGE, SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, SITE_URL } from "@/lib/site";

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
        Share files with a 4-digit code, convert documents, compress PDFs and images, remove image backgrounds, and edit files online with ZipDrop. No sign-up required.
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
  const [zd_editorOpen, set_zd_editorOpen] = useState(false);
  const [zd_currentFile, set_zd_currentFile] = useState<any>(null);
  const [zd_resendCode, set_zd_resendCode] = useState<string | null>(null);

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
      <E2EEReceiveCard
        onFileReceived={(file: any) => set_zd_currentFile(file)}
        set_zd_editorOpen={set_zd_editorOpen}
        set_zd_currentFile={set_zd_currentFile}
      />
    </section>
  );
}

/* ─── HOW IT WORKS ──────────────────────── */

const HOW_STEPS = [
  {
    step: "01",
    title: "Upload or Select",
    desc: "Drop files, paste text, or choose a conversion tool.",
    icon: Upload,
    bg: "var(--green-light)",
    color: "var(--green-highlight)",
  },
  {
    step: "02",
    title: "Get Code or Convert",
    desc: "Receive a 4-digit share code or start the conversion.",
    icon: Code2,
    bg: "var(--blue-light)",
    color: "var(--secondary-blue)",
  },
  {
    step: "03",
    title: "Receive, Edit, Download",
    desc: "Enter the code on any device to get files, edit documents, or download converted results.",
    icon: ArrowDownToLine,
    bg: "var(--purple-light)",
    color: "var(--purple-highlight)",
  },
];

function HowItWorks() {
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

      <div className="hiw-steps">
        {HOW_STEPS.map(({ step, title, desc, icon: Icon, bg, color }) => (
          <div key={step} className="glass-card hiw-step" style={{ animationDelay: `${parseInt(step) * 80}ms` }}>
            <div className="hiw-icon" style={{ background: bg, color }}>
              <Icon size={24} strokeWidth={2} aria-hidden="true" />
            </div>
            <div className="hiw-body">
              <span className="hiw-badge" style={{ background: bg, color }}>
                {step}
              </span>
              <h3 style={{ fontSize: "17px", fontWeight: 600, color: "var(--text-primary)", margin: 0 }}>
                {title}
              </h3>
              <p style={{ fontSize: "14px", color: "var(--text-secondary)", lineHeight: 1.6, margin: 0 }}>
                {desc}
              </p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ─── BENEFITS STRIP ────────────────────── */

const BENEFITS = [
  { title: "Fast Transfer", desc: "Share files with a 4-digit code instead of an account.", icon: Gauge },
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

const TOOL_CATEGORIES = [
  {
    id: "pdf-tools",
    title: "PDF Tools",
    desc: "Merge, split, organize and compress PDF pages.",
    icon: FileText,
    color: "#168DBB",
    href: "/conversion#pdf-conversions",
  },
  {
    id: "document-tools",
    title: "Document Tools",
    desc: "Convert and edit supported Word, Excel and PowerPoint documents.",
    icon: Type,
    color: "#25A653",
    href: "/conversion#office-to-pdf",
  },
  {
    id: "image-tools",
    title: "Image Tools",
    desc: "Remove image backgrounds and convert between supported image formats.",
    icon: Image,
    color: "#873BC5",
    href: "/conversion#image-conversions",
  },
  {
    id: "compression-tools",
    title: "Compression Tools",
    desc: "Compress PDFs and JPG, PNG and WEBP images.",
    icon: Archive,
    color: "#647180",
    href: "/compression",
  },
  {
    id: "conversion-tools",
    title: "Conversion Tools",
    desc: "Convert PDFs, Office documents, images and other supported formats.",
    icon: Settings,
    color: "#078C91",
    href: "/conversion",
  },
  {
    id: "text-tools",
    title: "Text Sharing",
    desc: "Share text between devices with the same 4-digit code.",
    icon: Type,
    color: "#368BD2",
    href: "/#share-receive",
  },
  {
    id: "guides",
    title: "Blog & Guides",
    desc: "Read practical guides for sharing, converting and compressing files.",
    icon: BookOpen,
    color: "#8054C8",
    href: "/blog",
  },
  {
    id: "online-editor",
    title: "Online Editor",
    desc: "Edit supported Word documents in the browser.",
    icon: PenTool,
    color: "#22A765",
    href: "/editor",
  },
];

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
              {/* Icon */}
              <div className="tool-category-icon-new" style={{ color: cat.color }}>
                <cat.icon size={26} strokeWidth={2} aria-hidden="true" />
              </div>

              {/* Title */}
              <h3 className="tool-category-title-new">{cat.title}</h3>

              {/* Description */}
              <p className="tool-category-desc-new">{cat.desc}</p>

              {/* Arrow at bottom-right */}
              <div className="tool-category-arrow-new">
                <ChevronRight size={20} strokeWidth={2.5} />
              </div>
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
      "File sharing with a 4-digit code",
      "Text sharing between devices",
      "Phone to computer file transfer",
      "Up to 10 files per transfer",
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