"use client";

import Link from "next/link";
import { Send, RefreshCw, Archive, Eye } from "lucide-react";

const WHAT_YOU_CAN_DO = [
  {
    id: "file-sharing",
    title: "Share Across Devices",
    description: "Transfer files, folders or text using a simple 4-character code.",
    href: "/#share-receive",
    icon: Send,
    iconColor: "var(--primary-teal)",
    iconBg: "var(--teal-light)",
  },
  {
    id: "document-conversion",
    title: "Edit Documents",
    description: "Create and edit Word documents, annotate PDFs and organize pages.",
    href: "/editor",
    icon: RefreshCw,
    iconColor: "var(--secondary-blue)",
    iconBg: "var(--blue-light)",
  },
  {
    id: "file-compression",
    title: "Convert and Compress Files",
    description: "Convert file formats and reduce PDF and image sizes for easier sharing and uploading.",
    href: "/#tool-categories",
    icon: Archive,
    iconColor: "var(--orange-highlight)",
    iconBg: "var(--orange-light)",
  },
  {
    id: "background-removal",
    title: "Edit Images",
    description: "Crop, resize, enhance images and remove backgrounds online.",
    href: "/image-tools",
    icon: Eye,
    iconColor: "var(--purple-highlight)",
    iconBg: "var(--purple-light)",
  },
];

export default function WhatCanYouDo() {
  return (
    <section
      id="what-you-can-do"
      style={{
        width: "100%",
        maxWidth: "1280px",
        padding: "clamp(32px, 5vh, 48px) 24px 0",
        animation: "fadeInUp 0.8s 0.6s cubic-bezier(0.22, 1, 0.36, 1) both",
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
          What You Can Do with ZipDrop
        </h2>
        <p
          style={{
            fontSize: "clamp(15px, 1.6vw, 16px)",
            color: "var(--text-secondary)",
            lineHeight: 1.7,
            margin: 0,
          }}
        >
          From sharing files across devices to converting documents, compressing files and editing images, ZipDrop brings your everyday file essentials together in one place.
        </p>
      </div>

      <div
        className="what-grid"
        style={{
          display: "grid",
          gap: "20px",
          width: "100%",
        }}
      >
        {WHAT_YOU_CAN_DO.map((item) => (
          <Link
            key={item.id}
            href={item.href}
            className="what-card-link"
            style={{
              textDecoration: "none",
              color: "inherit",
              display: "block",
            }}
          >
            <div className="glass-card what-card" style={{ padding: "28px 24px", textAlign: "center" }}>
              <div
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: 56,
                  height: 56,
                  borderRadius: "14px",
                  background: item.iconBg,
                  color: item.iconColor,
                  marginBottom: "16px",
                  transition: "transform 0.2s ease",
                }}
              >
                <item.icon size={26} strokeWidth={2} aria-hidden="true" />
              </div>
              <h3
                style={{
                  fontSize: "17px",
                  fontWeight: 600,
                  color: "var(--text-primary)",
                  margin: "0 0 8px 0",
                }}
              >
                {item.title}
              </h3>
              <p
                style={{
                  fontSize: "13.5px",
                  fontWeight: 400,
                  color: "var(--text-secondary)",
                  lineHeight: 1.6,
                  margin: 0,
                }}
              >
                {item.description}
              </p>
            </div>
          </Link>
        ))}
      </div>

      <style jsx>{`
        .what-grid {
          grid-template-columns: repeat(4, minmax(0, 1fr));
          align-items: stretch;
        }
        .what-card-link {
          display: flex !important;
          height: 100%;
          min-width: 0;
        }
        .what-card {
          display: flex;
          flex: 1;
          flex-direction: column;
          align-items: center;
          width: 100%;
          box-sizing: border-box;
        }
        @media (max-width: 767px) {
          .what-grid { grid-template-columns: minmax(0, 1fr); }
        }
        @media (min-width: 768px) and (max-width: 1023px) {
          .what-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }
      `}</style>
    </section>
  );
}
