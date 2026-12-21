import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import HowItWorks from "@/components/home/HowItWorks";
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
import HeroToolOrbit from "../components/HeroToolOrbit";
import { OG_IMAGE, SITE_NAME, SITE_URL } from "@/lib/site";
import { TOOL_CATEGORIES as SHARED_TOOL_CATEGORIES } from "@/data/toolCategories";

const HOMEPAGE_TITLE = "Free File Sharing, PDF & Word Editors, Image Tools | ZipDrop";
const HOMEPAGE_DESCRIPTION = "Share files with a 4-character code. Edit PDFs and Word documents, compress files, crop images, convert formats and use free text tools without signing up.";

export const metadata: Metadata = {
  title: { absolute: HOMEPAGE_TITLE },
  description: HOMEPAGE_DESCRIPTION,
  alternates: { canonical: `${SITE_URL}/` },
  openGraph: {
    title: HOMEPAGE_TITLE, description: HOMEPAGE_DESCRIPTION,
    url: `${SITE_URL}/`, siteName: SITE_NAME, type: "website",
    images: [{ url: OG_IMAGE, width: 1200, height: 630, alt: SITE_NAME }],
  },
  twitter: {
    card: "summary_large_image", title: HOMEPAGE_TITLE,
    description: HOMEPAGE_DESCRIPTION, images: [OG_IMAGE],
  },
};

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
      <HeroToolOrbit />

      {/* Top badge */}
      <div className="badge hero-badge" style={{ fontSize: "11px", padding: "5px 14px" }}>
        <span className="badge-dot" />
        Free · No Sign-Up · No Installation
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
        Free File Sharing and Online Tools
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
        Send files between devices with a 4-character code. You can also edit PDFs and Word documents, compress files, crop photos or convert formats right here.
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
        Sending a file from your phone to your laptop? Open ZipDrop on both devices.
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
      className="share-receive-layout"
      style={{
        width: "100%",
        maxWidth: "960px",
        display: "grid",
        gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
        gap: "16px",
        alignItems: "stretch",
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


/* ─── TOOL CATEGORIES ───────────────────── */

// Keep the homepage category cards synchronized with the shared registry.
// This prevents a category from disappearing when its dedicated page is added.
const HOMEPAGE_CATEGORY_DESCRIPTIONS: Record<string, string> = {
  "conversion-tools": "Convert PDFs, Word documents, spreadsheets, presentations and images into the format you need.",
  "pdf-tools": "Edit, merge, split, rotate and compress PDFs. Add page numbers, watermarks or password protection.",
  "document-tools": "Edit Word files, convert spreadsheets to CSV and turn Office documents into PDFs.",
  "image-tools": "Crop, resize, edit, convert and compress photos, or remove a background.",
  "compression-tools": "Reduce PDF and image sizes, create ZIP archives or extract their contents.",
  "text-tools": "Count words and characters, change case, clean up lists and compare drafts.",
  "utility-tools": "Generate QR codes and passwords, inspect file details, calculate checksums or encode text.",
  "online-editor": "Edit a PDF directly or create and format a Word document."
};

const TOOL_CATEGORIES = SHARED_TOOL_CATEGORIES.map((category) => ({
  id: category.id,
  title: category.name,
  desc: HOMEPAGE_CATEGORY_DESCRIPTIONS[category.id] ?? category.description,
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
          Explore All Free Online Tools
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
    description: HOMEPAGE_DESCRIPTION,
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
      "File and text sharing with a four-character code; selections up to 1 GB use temporary server storage for 15 minutes, while larger selections use direct browser-to-browser transfer",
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
      "Text tools, QR code generator and password generator",
      "File hash, metadata and file type utility tools",
      "No account required",
    ],
  };

  const webPageData = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": `${SITE_URL}/#webpage`,
    url: `${SITE_URL}/`,
    name: HOMEPAGE_TITLE,
    description: HOMEPAGE_DESCRIPTION,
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
        className="homepage-main"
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

        {/* ── TOOL CATEGORIES ── */}
        <ToolCategories />

        {/* ── POPULAR TOOLS ── */}
        <PopularTools />

        {/* ── WHAT YOU CAN DO ── */}
        <WhatCanYouDo />

        {/* ── HOW IT WORKS ── */}
        <HowItWorks />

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
