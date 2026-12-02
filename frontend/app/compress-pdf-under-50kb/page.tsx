"use client";

import CompressPdfTool from "@/components/compression/CompressPdfTool";
import Link from "next/link";

const faqData = [
  {
    q: "Can every PDF be compressed to under 50KB?",
    a: "Not always. Very long or image-heavy PDFs may not fit under 50KB without making text unreadable. ZipDrop tries progressively smaller settings and returns the smallest usable result, showing the exact final size on the result screen.",
  },
  {
    q: "Why do some forms require a 50KB PDF?",
    a: "Some government portals, exam forms (like SSC, UPSC) and email services have very strict file size limits. Check the size limit on the form you are filling in before compressing.",
  },
  {
    q: "What if my PDF cannot reach 50KB?",
    a: "If the PDF cannot reach 50KB without destroying readability, ZipDrop returns the smallest usable version and tells you the final size. You can then try the 100KB or 200KB presets for a higher-quality result.",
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

export default function CompressPdfUnder50KbPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLdFaq) }}
      />
      <div className="zd-tool-container">
        <CompressPdfTool defaultTargetKb={50} toolId="compress-pdf-under-50kb" />
        <section style={{ marginTop: "40px", paddingTop: "24px", borderTop: "1px solid var(--border)" }}>
          <h2 style={{ fontSize: "18px", fontWeight: 600, marginBottom: "12px" }}>About this tool</h2>
          <p style={{ fontSize: "14px", lineHeight: "1.6", color: "var(--text-secondary)", marginBottom: "12px" }}>
            The <strong>50KB PDF compressor</strong> is designed for the strictest upload limits — government exam forms (SSC, UPSC),
            university application portals, and email services that cap attachments at very small sizes. Select the 50KB preset,
            upload your PDF, and ZipDrop will try multiple compression levels to reach the target. The result screen shows the exact
            final size so you can confirm it meets the requirement before submitting.
          </p>
          <p style={{ fontSize: "14px", lineHeight: "1.6", color: "var(--text-secondary)", marginBottom: "12px" }}>
            <strong>Honest note:</strong> Image-heavy PDFs, scanned documents, or files that are already optimized may not reach 50KB
            without making text unreadable. If the tool cannot hit the target, it returns the smallest usable version. For a
            higher-quality result with a slightly larger limit, try the <Link className="zd-blog-link" href="/compress-pdf-under-100kb">100KB</Link>,
            <Link className="zd-blog-link" href="/compress-pdf-under-200kb">200KB</Link>, or <Link className="zd-blog-link" href="/compress-pdf-under-500kb">500KB</Link> presets.
          </p>
          <p style={{ fontSize: "14px", lineHeight: "1.6", color: "var(--text-secondary)" }}>
            Always check the size limit on the form you are filling in.
          </p>
        </section>
        <section style={{ marginTop: "24px", paddingTop: "16px", borderTop: "1px solid var(--border)" }}>
          <p style={{ fontSize: "14px", color: "var(--text-secondary)", marginBottom: "8px" }}>
            <strong>Other sizes:</strong>{" "}
            <Link className="zd-blog-link" href="/compress-pdf-under-100kb">100KB</Link>{" "}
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