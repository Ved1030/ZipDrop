"use client";

import Link from "next/link";
import {
  FileText,
  FileType,
  Archive,
  Crop,
  Type,
  GitCompare,
  Eye,
  Image as ImageIcon,
  Merge,
  QrCode,
} from "lucide-react";

const POPULAR_TOOLS = [
  {
    id: "pdf-editor",
    name: "PDF Editor",
    description: "Edit supported PDF text and add annotations",
    href: "/editor?type=pdf",
    icon: FileText,
    iconColor: "#E45B55",
    iconBg: "var(--red-light)",
  },
  {
    id: "word-editor",
    name: "Word Editor",
    description: "Create and format Word documents online",
    href: "/editor?type=word",
    icon: FileType,
    iconColor: "#3189D5",
    iconBg: "var(--blue-light)",
  },
  {
    id: "compress-pdf",
    name: "Compress PDF",
    description: "Reduce PDF size with target sizes or compression levels",
    href: "/compression/pdf",
    icon: Archive,
    iconColor: "#E45B55",
    iconBg: "var(--red-light)",
  },
  {
    id: "pdf-to-word",
    name: "PDF to Word",
    description: "Convert PDF to editable DOCX with Editable or Visual Fidelity mode",
    href: "/conversion/pdf-to-word",
    icon: FileText,
    iconColor: "#3189D5",
    iconBg: "var(--blue-light)",
  },
  {
    id: "word-to-pdf",
    name: "Word to PDF",
    description: "Convert DOCX/DOC to PDF preserving formatting",
    href: "/conversion/word-to-pdf",
    icon: FileType,
    iconColor: "#E45B55",
    iconBg: "var(--red-light)",
  },
  {
    id: "merge-pdf",
    name: "Merge PDF",
    description: "Combine multiple PDF files into one document",
    href: "/pdf/merge",
    icon: Merge,
    iconColor: "var(--primary-teal)",
    iconBg: "var(--teal-light)",
  },
  {
    id: "compress-image",
    name: "Compress Image",
    description: "Reduce image file sizes with adjustable quality",
    href: "/compression/compress-image",
    icon: ImageIcon,
    iconColor: "#9152D4",
    iconBg: "var(--purple-light)",
  },
  {
    id: "crop-image",
    name: "Crop Image",
    description: "Crop photos to the dimensions you need",
    href: "/image-tools/crop",
    icon: Crop,
    iconColor: "#9152D4",
    iconBg: "var(--purple-light)",
  },
  {
    id: "remove-background",
    name: "Remove Background",
    description: "Remove JPG, PNG or WEBP backgrounds to a transparent PNG",
    href: "/image-tools/background-remover",
    icon: Eye,
    iconColor: "#9152D4",
    iconBg: "var(--purple-light)",
  },
  {
    id: "word-counter",
    name: "Word Counter",
    description: "Count words and characters in your text",
    href: "/text-tools/word-counter",
    icon: Type,
    iconColor: "var(--primary-teal)",
    iconBg: "var(--teal-light)",
  },
  {
    id: "compare-text",
    name: "Compare Text",
    description: "Compare drafts and find text differences",
    href: "/text-tools/compare",
    icon: GitCompare,
    iconColor: "var(--primary-teal)",
    iconBg: "var(--teal-light)",
  },
  {
    id: "qr-generator",
    name: "QR Code Generator",
    description: "Create downloadable QR codes from text or links",
    href: "/utility-tools/qr-generator",
    icon: QrCode,
    iconColor: "#9152D4",
    iconBg: "var(--purple-light)",
  },
];

export default function PopularTools() {
  return (
    <section
      id="popular-tools"
      style={{
        width: "100%",
        maxWidth: "1280px",
        padding: "clamp(32px, 5vh, 48px) 24px 0",
        animation: "fadeInUp 0.8s 0.5s cubic-bezier(0.22, 1, 0.36, 1) both",
      }}
    >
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
          Featured Tools
        </h2>
        <p
          style={{
            fontSize: "clamp(15px, 1.6vw, 16px)",
            color: "var(--text-secondary)",
            lineHeight: 1.7,
          }}
        >
          Discover our most popular tools to convert, compress, edit and manage your files online. Simple, convenient and ready to use — no sign-up required.
        </p>
      </div>

      <div className="tools-grid">
        {POPULAR_TOOLS.map((tool) => (
          <Link
            key={tool.id}
            href={tool.href}
            style={{
              textDecoration: "none",
              color: "inherit",
              display: "block",
            }}
          >
            <div className="tool-category-card-new">
              <div className="tool-category-card-top">
                <div className="tool-category-icon-new" style={{ color: tool.iconColor, background: tool.iconBg }}>
                  <tool.icon size={24} strokeWidth={2} aria-hidden="true" />
                </div>
                <h3 className="tool-category-title-new">{tool.name}</h3>
                <div className="tool-category-arrow-new" aria-hidden="true">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 12h14M12 5l7 7-7 7" />
                  </svg>
                </div>
              </div>
              <p className="tool-category-desc-new">{tool.description}</p>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
