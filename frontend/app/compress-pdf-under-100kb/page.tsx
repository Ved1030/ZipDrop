"use client";

import CompressPdfTool from "@/components/compression/CompressPdfTool";
import Link from "next/link";

const faqData = [
  {
    q: "Can every PDF be compressed to under 100KB?",
    a: "Not always. Very long or image-heavy PDFs may not fit under 100KB without making text unreadable. ZipDrop tries progressively smaller settings and returns the smallest usable result, showing the exact final size on the result screen.",
  },
  {
    q: "Why do exam portals need a 100KB PDF?",
    a: "Many SSC, UPSC and university application portals cap file size to keep uploads fast. Check the size limit on the form you are filling in before compressing.",
  },
  {
    q: "Can I try 200KB instead of 100KB?",
    a: "Yes. Switch to the <Link className=\"zd-blog-link\" href=\"/compress-pdf-under-200kb\">200KB</Link> preset inside the tool for a higher-quality result that still fits many form limits. Also available: <Link className=\"zd-blog-link\" href=\"/compress-pdf-under-50kb\">50KB</Link> and <Link className=\"zd-blog-link\" href=\"/compress-pdf-under-500kb\">500KB</Link>.",
  },
  {
    q: "Does the compressor add a watermark?",
    a: "No. ZipDrop does not add watermarks to compressed PDFs.",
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
