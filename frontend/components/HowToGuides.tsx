"use client";

import Link from "next/link";
import { Smartphone, FileText, Archive, ChevronRight, FileCheck2, Image as ImageIcon, ArchiveRestore } from "lucide-react";

const HOW_TO_GUIDES = [
  {
    id: "transfer-files-between-any-device",
    title: "Transfer Files Between Any Device",
    description: "Share photos, documents and folders between your phone and laptop using a four-character code.",
    icon: Smartphone,
    iconColor: "var(--primary-teal)",
    iconBg: "var(--teal-light)",
    href: "/blog/transfer-files-between-any-device",
    available: true,
  },
  {
    id: "convert-files-without-installing-software",
    title: "Convert Files Without Installing Software",
    description: "Convert PDFs, Word documents and images into the formats you need.",
    icon: FileText,
    iconColor: "#3189D5",
    iconBg: "var(--blue-light)",
    href: "/blog/convert-files-without-installing-software",
    available: true,
  },
  {
    id: "reduce-file-size-easily",
    title: "Reduce File Size Easily",
    description: "Compress PDFs and images to save storage space and make sharing easier.",
    icon: Archive,
    iconColor: "var(--orange-highlight)",
    iconBg: "var(--orange-light)",
    href: "/blog/reduce-file-size-easily",
    available: true,
  },
  {
    id: "manage-and-edit-pdf-documents",
    title: "Manage and Edit PDF Documents",
    description: "Merge, split, rotate, protect and organize PDF pages online.",
    icon: FileCheck2,
    iconColor: "#D45B67",
    iconBg: "#FCECEF",
    href: "/blog/manage-and-edit-pdf-documents",
    available: true,
  },
  {
    id: "edit-images-like-a-pro",
    title: "Edit Images Like a Pro",
    description: "Crop, resize, remove backgrounds and enhance images directly in your browser.",
    icon: ImageIcon,
    iconColor: "var(--purple-highlight)",
    iconBg: "var(--purple-light)",
    href: "/blog/edit-images-like-a-pro",
    available: true,
  },
  {
    id: "create-and-extract-zip-files",
    title: "Create and Extract ZIP Files",
    description: "Package multiple files into a ZIP archive or extract files without installing software.",
    icon: ArchiveRestore,
    iconColor: "var(--green-highlight)",
    iconBg: "var(--green-light)",
    href: "/blog/create-and-extract-zip-files",
    available: true,
  },
];

export default function HowToGuides() {
  return (
    <section
      id="how-to-guides"
      style={{
        width: "100%",
        maxWidth: "1280px",
        padding: "clamp(32px, 5vh, 48px) 24px 0",
        animation: "fadeInUp 0.8s 0.8s cubic-bezier(0.22, 1, 0.36, 1) both",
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
          Make Everyday File Tasks Easier
        </h2>
        <p
          style={{
            fontSize: "clamp(15px, 1.6vw, 16px)",
            color: "var(--text-secondary)",
            lineHeight: 1.7,
          }}
        >
          Explore simple guides to share, convert, edit and manage your files effortlessly.
        </p>
      </div>

      <div
        className="guides-grid"
        style={{
          display: "grid",
          gap: "20px",
          width: "100%",
        }}
      >
        {HOW_TO_GUIDES.map((guide) => (
          <Link
            key={guide.id}
            href={guide.href}
            style={{
              textDecoration: "none",
              color: "inherit",
              display: "block",
            }}
          >
            <div className="guide-card-new">
              <div className="guide-card-top">
                <div className="guide-card-icon" style={{ background: guide.iconBg, color: guide.iconColor }}>
                  <guide.icon size={24} strokeWidth={2} aria-hidden="true" />
                </div>
                <h3>{guide.title}</h3>
                <ChevronRight className="guide-card-arrow" size={20} strokeWidth={2.5} aria-hidden="true" />
              </div>
              <p className="guide-card-description">{guide.description}</p>
              <span className="guide-card-link">Read guide</span>
            </div>
          </Link>
        ))}
      </div>

      <div style={{ display: "flex", justifyContent: "center", marginTop: "28px" }}>
        <Link href="/blog" className="zd-blog-cta">Explore All Guides <ChevronRight size={16} aria-hidden="true" /></Link>
      </div>

      <style jsx>{`
        .guides-grid {
          grid-template-columns: repeat(3, minmax(0, 1fr));
        }
        @media (max-width: 767px) {
          .guides-grid { grid-template-columns: minmax(0, 1fr); }
        }
        @media (min-width: 768px) and (max-width: 1023px) {
          .guides-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }
      `}</style>
    </section>
  );
}
