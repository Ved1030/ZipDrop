"use client";

import CompressPdfTool from "@/components/compression/CompressPdfTool";
import Link from "next/link";

export default function CompressPdfUnder500KbPage() {
  return (
    <>
      <div className="zd-tool-container">
        <CompressPdfTool defaultTargetKb={500} toolId="compress-pdf-under-500kb" />
        <section style={{ marginTop: "24px", paddingTop: "16px", borderTop: "1px solid var(--border)" }}>
          <p style={{ fontSize: "14px", color: "var(--text-secondary)", marginBottom: "8px" }}>
            <strong>Other sizes:</strong>{" "}
            <Link className="zd-blog-link" href="/compress-pdf-under-50kb">50KB</Link>{" "}
            <Link className="zd-blog-link" href="/compress-pdf-under-100kb">100KB</Link>{" "}
            <Link className="zd-blog-link" href="/compress-pdf-under-200kb">200KB</Link>{" "}
            <Link className="zd-blog-link" href="/compression">All compression tools</Link>
          </p>
          <p style={{ fontSize: "14px", color: "var(--text-secondary)" }}>
            <strong>Related tools:</strong>{" "}
            <Link className="zd-blog-link" href="/conversion/pdf-to-word">PDF to Word</Link>{" "}
            <Link className="zd-blog-link" href="/pdf/merge">Merge PDF</Link>{" "}
            <Link className="zd-blog-link" href="/compression/compress-image">Compress Image</Link>
          </p>
        </section>
      </div>
    </>
  );
}
