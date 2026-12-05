"use client";

import CompressPdfTool from "@/components/compression/CompressPdfTool";
import Link from "next/link";

const faqData = [
  {
    q: "Can every PDF reach 100 KB?",
    a: "No. The result depends on page count, images and existing compression. If 100 KB would harm readability, ZipDrop shows the smallest validated result instead.",
  },
  {
    q: "Is text kept in a compressed PDF?",
    a: "Normal compression keeps the PDF structure when a validated result is available. Optional extreme compression can rasterize pages and may remove selectable text and interactive features.",
  },
  {
    q: "What target sizes can I choose?",
    a: "Choose 100 KB, 200 KB, 500 KB or enter a custom KB target in the tool.",
  },
  {
    q: "What if my file is already under 100 KB?",
    a: "The tool returns the original file unchanged when it already meets the selected target.",
  },
];

const jsonLdFaq = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqData.map((faq) => ({
    "@type": "Question",
    name: faq.q,
    acceptedAnswer: {
      "@type": "Answer",
      text: faq.a,
    },
  })),
};

export default function CompressPdfUnder100KbPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLdFaq) }}
      />
      <div className="zd-tool-container">
        <CompressPdfTool defaultTargetKb={100} toolId="compress-pdf-under-100kb" />
        <section style={{ marginTop: "40px", paddingTop: "24px", borderTop: "1px solid var(--border)" }}>
          <h2 style={{ fontSize: "18px", fontWeight: 600, marginBottom: "12px" }}>About this tool</h2>
          <p style={{ fontSize: "14px", lineHeight: "1.6", color: "var(--text-secondary)", marginBottom: "12px" }}>
            The <strong>100KB PDF compressor</strong> is the most popular preset for SSC, UPSC, and college portal uploads.
            Pick the 100KB preset, upload your PDF, and ZipDrop will try multiple compression levels to hit the target.
            The result screen displays the exact final size so you can verify it meets the requirement before submitting.
          </p>
          <p style={{ fontSize: "14px", lineHeight: "1.6", color: "var(--text-secondary)", marginBottom: "12px" }}>
            <strong>Honest note:</strong> Image-heavy PDFs, scanned documents, or files that are already optimized may not reach 100KB
            without making text unreadable. If the tool cannot hit the target, it returns the smallest usable version. For a
            softer limit, try the <Link className="zd-blog-link" href="/compress-pdf-under-200kb">200KB</Link> or
            <Link className="zd-blog-link" href="/compress-pdf-under-500kb">500KB</Link> presets. For a stricter limit, try
            <Link className="zd-blog-link" href="/compress-pdf-under-50kb">50KB</Link>.
          </p>
          <p style={{ fontSize: "14px", lineHeight: "1.6", color: "var(--text-secondary)" }}>
            Always check the size limit on the form you are filling in.
          </p>
        </section>
        <section style={{ marginTop: "24px", paddingTop: "16px", borderTop: "1px solid var(--border)" }}>
          <p style={{ fontSize: "14px", color: "var(--text-secondary)", marginBottom: "8px" }}>
            <strong>Other sizes:</strong>{" "}
            <Link className="zd-blog-link" href="/compress-pdf-under-50kb">50KB</Link>{" "}
            <Link className="zd-blog-link" href="/compress-pdf-under-200kb">200KB</Link>{" "}
            <Link className="zd-blog-link" href="/compress-pdf-under-500kb">500KB</Link>{" "}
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
