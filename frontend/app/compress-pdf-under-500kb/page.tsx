"use client";

import CompressPdfTool from "@/components/compression/CompressPdfTool";
import Link from "next/link";

const faqData = [
  {
    q: "Can every PDF be compressed to under 500KB?",
    a: "Most standard PDFs can reach 500KB easily. Very long documents with many high-resolution images may exceed this limit. ZipDrop tries multiple compression levels and returns the smallest usable result, showing the exact final size on the result screen.",
  },
  {
    q: "When do I need a 500KB PDF?",
    a: "Many email services, messaging apps, and online forms have 500KB attachment limits. Check the size limit on the form you are filling in before compressing.",
  },
  {
    q: "What if my PDF cannot reach 500KB?",
    a: "If the PDF cannot reach 500KB without destroying readability, ZipDrop returns the smallest usable version. For a stricter limit, try the <Link className=\"zd-blog-link\" href=\"/compress-pdf-under-200kb\">200KB</Link>, <Link className=\"zd-blog-link\" href=\"/compress-pdf-under-100kb\">100KB</Link>, or <Link className=\"zd-blog-link\" href=\"/compress-pdf-under-50kb\">50KB</Link> presets.",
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

export default function CompressPdfUnder500KbPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLdFaq) }}
      />
      <div className="zd-tool-container">
        <CompressPdfTool defaultTargetKb={500} toolId="compress-pdf-under-500kb" />
        <section style={{ marginTop: "40px", paddingTop: "24px", borderTop: "1px solid var(--border)" }}>
          <h2 style={{ fontSize: "18px", fontWeight: 600, marginBottom: "12px" }}>About this tool</h2>
          <p style={{ fontSize: "14px", lineHeight: "1.6", color: "var(--text-secondary)", marginBottom: "12px" }}>
            The <strong>500KB PDF compressor</strong> targets a common limit for email attachments, messaging apps,
            and online forms. Pick the 500KB preset, upload your PDF, and ZipDrop will try multiple compression levels
            to hit the target. The result screen displays the exact final size so you can verify it meets the requirement
            before submitting.
          </p>
          <p style={{ fontSize: "14px", lineHeight: "1.6", color: "var(--text-secondary)", marginBottom: "12px" }}>
            <strong>Honest note:</strong> Very long or image-heavy PDFs may not reach 500KB without quality loss.
            If the tool cannot hit the target, it returns the smallest usable version. For a stricter limit, try the
            <Link className="zd-blog-link" href="/compress-pdf-under-200kb">200KB</Link>,
            <Link className="zd-blog-link" href="/compress-pdf-under-100kb">100KB</Link>, or
            <Link className="zd-blog-link" href="/compress-pdf-under-50kb">50KB</Link> presets.
          </p>
          <p style={{ fontSize: "14px", lineHeight: "1.6", color: "var(--text-secondary)" }}>
            Always check the size limit on the form you are filling in.
          </p>
        </section>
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