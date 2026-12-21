"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Search, Home, FileText, Image, Archive, RotateCw, Share2, ExternalLink } from "lucide-react";
import Navbar from "@/components/Navbar";
import { SITE_URL } from "@/lib/site";

const POPULAR_TOOLS = [
  { href: "/compression/pdf", label: "Compress PDF", icon: FileText, description: "Reduce PDF to 100KB, 200KB, 500KB" },
  { href: "/conversion/pdf-to-word", label: "PDF to Word", icon: FileText, description: "Editable DOCX conversion" },
  { href: "/conversion/pdf-to-jpg", label: "PDF to JPG", icon: Image, description: "Rasterize PDF pages to images" },
  { href: "/conversion/word-to-pdf", label: "Word to PDF", icon: FileText, description: "Convert DOCX to PDF" },
  { href: "/compression/compress-image", label: "Compress Image", icon: Image, description: "JPG, PNG, WEBP compression" },
  { href: "/image-tools/background-remover", label: "Background Remover", icon: Image, description: "AI-powered transparent PNG" },
  { href: "/pdf/merge", label: "Merge PDF", icon: FileText, description: "Combine multiple PDFs" },
  { href: "/pdf/split", label: "Split PDF", icon: FileText, description: "Split by page ranges" },
  { href: "/editor", label: "Online Editor", icon: FileText, description: "Edit DOCX documents" },
  { href: "/#share-receive", label: "Share Files", icon: Share2, description: "4-character code transfer" },
];

const HELPFUL_LINKS = [
  { href: "/blog", label: "Blog & Guides", icon: FileText },
  { href: "/conversion", label: "All Conversion Tools", icon: RotateCw },
  { href: "/compression", label: "All Compression Tools", icon: Archive },
  { href: "/about", label: "About ZipDrop", icon: Home },
  { href: "/contact", label: "Contact", icon: ExternalLink },
];

export default function NotFound() {
  useEffect(() => {
    if (typeof window !== "undefined" && window.gtag) {
      window.gtag("event", "page_not_found", {
        page_path: window.location.pathname,
        page_referrer: document.referrer || "(direct)",
      });
    }
  }, []);

  return (
    <>
      <Navbar />
      <main style={{
        minHeight: "calc(100vh - 80px)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "clamp(40px, 8vh, 80px) 24px",
        textAlign: "center",
      }}>
        <div style={{ maxWidth: "560px" }}>
          <div style={{
            fontSize: "clamp(80px, 15vw, 140px)",
            fontWeight: 800,
            lineHeight: 1,
            color: "var(--primary-teal)",
            letterSpacing: "-0.05em",
            marginBottom: "8px",
          }}>
            404
          </div>
          <h1 style={{
            fontSize: "clamp(28px, 4vw, 36px)",
            fontWeight: 700,
            color: "var(--text-primary)",
            marginBottom: "12px",
          }}>
            Page Not Found
          </h1>
          <p style={{
            fontSize: "clamp(16px, 2vw, 18px)",
            color: "var(--text-secondary)",
            lineHeight: 1.6,
            marginBottom: "32px",
          }}>
            The page you&apos;re looking for doesn&apos;t exist or has been moved.
            Let&apos;s get you to the right tool.
          </p>

          <div style={{
            display: "flex",
            gap: "12px",
            justifyContent: "center",
            flexWrap: "wrap",
            marginBottom: "40px",
          }}>
            <Link
              href="/"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                padding: "14px 28px",
                background: "var(--primary-teal)",
                color: "white",
                borderRadius: "12px",
                fontSize: "15px",
                fontWeight: 600,
                textDecoration: "none",
                transition: "background 0.2s ease",
              }}
              onMouseEnter={(e) => e.currentTarget.style.background = "var(--primary-teal-dark)"}
              onMouseLeave={(e) => e.currentTarget.style.background = "var(--primary-teal)"}
            >
              <Home size={18} />
              Go Home
            </Link>
            <Link
              href="/conversion"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                padding: "14px 28px",
                background: "var(--bg-card)",
                color: "var(--text-primary)",
                border: "1px solid var(--border)",
                borderRadius: "12px",
                fontSize: "15px",
                fontWeight: 600,
                textDecoration: "none",
              }}
            >
              <RotateCw size={18} />
              Browse Tools
            </Link>
          </div>

          <div style={{ textAlign: "left", marginBottom: "40px" }}>
            <h2 style={{
              fontSize: "18px",
              fontWeight: 600,
              color: "var(--text-primary)",
              marginBottom: "16px",
              display: "flex",
              alignItems: "center",
              gap: "8px",
            }}>
              <Search size={20} style={{ color: "var(--primary-teal)" }} />
              Popular Tools
            </h2>
            <div style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
              gap: "12px",
            }}>
              {POPULAR_TOOLS.map((tool) => {
                const Icon = tool.icon;
                return (
                  <Link
                    key={tool.href}
                    href={tool.href}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "12px",
                      padding: "14px 16px",
                      background: "var(--bg-card)",
                      border: "1px solid var(--border)",
                      borderRadius: "12px",
                      textDecoration: "none",
                      color: "inherit",
                      transition: "all 0.2s ease",
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.borderColor = "var(--primary-teal)";
                      e.currentTarget.style.boxShadow = "0 4px 16px rgba(var(--brand-rgb),0.1)";
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.borderColor = "var(--border)";
                      e.currentTarget.style.boxShadow = "none";
                    }}
                  >
                    <div style={{
                      width: 40,
                      height: 40,
                      borderRadius: "10px",
                      background: "var(--teal-light)",
                      border: "1px solid rgba(var(--brand-rgb),0.24)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      color: "var(--primary-teal)",
                      flexShrink: 0,
                    }}>
                      <Icon size={18} strokeWidth={2} aria-hidden="true" />
                    </div>
                    <div style={{ textAlign: "left", minWidth: 0 }}>
                      <p style={{
                        fontSize: "14px",
                        fontWeight: 600,
                        color: "var(--text-primary)",
                        margin: "0 0 2px",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}>
                        {tool.label}
                      </p>
                      <p style={{
                        fontSize: "12px",
                        color: "var(--text-secondary)",
                        margin: 0,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}>
                        {tool.description}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>

          <div style={{ textAlign: "left" }}>
            <h2 style={{
              fontSize: "18px",
              fontWeight: 600,
              color: "var(--text-primary)",
              marginBottom: "16px",
              display: "flex",
              alignItems: "center",
              gap: "8px",
            }}>
              <FileText size={20} style={{ color: "var(--primary-teal)" }} />
              Helpful Links
            </h2>
            <div style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "12px",
              justifyContent: "center",
            }}>
              {HELPFUL_LINKS.map((link) => {
                const Icon = link.icon;
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "8px",
                      padding: "10px 18px",
                      background: "var(--bg-card)",
                      border: "1px solid var(--border)",
                      borderRadius: "10px",
                      textDecoration: "none",
                      color: "var(--text-secondary)",
                      fontSize: "13px",
                      fontWeight: 500,
                      transition: "all 0.2s ease",
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.borderColor = "var(--primary-teal)";
                      e.currentTarget.style.color = "var(--primary-teal)";
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.borderColor = "var(--border)";
                      e.currentTarget.style.color = "var(--text-secondary)";
                    }}
                  >
                    <Icon size={15} strokeWidth={2} />
                    {link.label}
                  </Link>
                );
              })}
            </div>
          </div>

          <p style={{
            marginTop: "40px",
            fontSize: "13px",
            color: "var(--text-muted)",
            lineHeight: 1.6,
          }}>
            If you followed a link from another site, it may be outdated.
            <br />
            Try searching for the tool you need above, or{" "}
            <Link href="/contact" style={{ color: "var(--primary-teal)", textDecoration: "underline" }}>
              contact us
            </Link>
            {" "}and we&apos;ll help you find it.
          </p>
        </div>
      </main>
    </>
  );
}
