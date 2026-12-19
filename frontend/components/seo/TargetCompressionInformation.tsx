import Link from "next/link";
import { FAQAccordion } from "@/components/FAQ";
import { getTargetCompressionContent } from "@/data/targetCompressionContent";
import { SITE_URL } from "@/lib/site";

export default function TargetCompressionInformation({ path }: { path: string }) {
  const c = getTargetCompressionContent(path);
  if (!c) return null;
  const slug = path.split("/").pop() ?? "compression";
  const related = c.kind === "PDF"
    ? [["PDF compression", "/compression/pdf"], ["Compress an image", "/compression/compress-image"], ["All compression tools", "/compression"]] as const
    : [["Image compression", "/compression/compress-image"], ["Resize an image", "/image-tools/resize"], ["All image tools", "/image-tools"]] as const;
  const graph = [{
    "@type": "WebPage", "@id": `${SITE_URL}${path}#webpage`, name: c.h1, description: c.intro, url: `${SITE_URL}${path}`,
    isPartOf: { "@id": `${SITE_URL}/#website` }, mainEntity: { "@id": `${SITE_URL}${path}#application` },
  }, {
    "@type": "SoftwareApplication", "@id": `${SITE_URL}${path}#application`, name: c.h1, description: c.intro,
    url: `${SITE_URL}${path}`, applicationCategory: "MultimediaApplication", operatingSystem: "Web", isAccessibleForFree: true,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" }, featureList: [c.settings, c.kind === "PDF" ? "PDF output" : "Image output"],
  }, {
    "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
      { "@type": "ListItem", position: 2, name: "Compression Tools", item: `${SITE_URL}/compression` },
      { "@type": "ListItem", position: 3, name: c.h1, item: `${SITE_URL}${path}` },
    ],
  }, {
    "@type": "FAQPage", "@id": `${SITE_URL}${path}#faq`, mainEntity: c.faqs.map(([question, answer]) => ({
      "@type": "Question", name: question, acceptedAnswer: { "@type": "Answer", text: answer },
    })),
  }];
  return <section className="zd-tool-shell" aria-label={`${c.h1} guide`} data-target-compression-guide={slug}>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c") }} />
    <div className="zd-tool-container" style={{ display: "grid", gap: 24 }}>
      <section className="glass-card" aria-labelledby={`${slug}-how`} style={{ padding: 24 }}>
        <h2 id={`${slug}-how`} style={{ fontSize: 22, margin: "0 0 16px" }}>How to use {c.h1}</h2>
        <p style={{ color: "var(--text-secondary)", lineHeight: 1.7 }}>{c.intro}</p>
        <ol style={{ margin: 0, paddingLeft: 22, color: "var(--text-secondary)", lineHeight: 1.8 }}>{c.steps.map(step => <li key={step}>{step}</li>)}</ol>
        <p style={{ color: "var(--text-secondary)", lineHeight: 1.7, marginBottom: 0 }}><strong>Useful for:</strong> {c.usecase}</p>
      </section>
      <section className="glass-card" aria-labelledby={`${slug}-details`} style={{ padding: 24 }}>
        <h2 id={`${slug}-details`} style={{ fontSize: 22, margin: "0 0 16px" }}>Target, settings and limitations</h2>
        <p style={{ color: "var(--text-secondary)", lineHeight: 1.7 }}><strong>Target:</strong> approximately {c.targetKb} KB. <strong>Controls:</strong> {c.settings}</p>
        <p style={{ color: "var(--text-secondary)", lineHeight: 1.7, marginBottom: 0 }}>{c.limitations} <Link href="/privacy-policy" style={{ color: "var(--primary-teal)" }}>Read about file handling.</Link></p>
      </section>
      <section className="glass-card" aria-labelledby={`${slug}-faq`} style={{ padding: 24 }}>
        <h2 id={`${slug}-faq`} style={{ fontSize: 22, margin: "0 0 18px" }}>Frequently asked questions</h2>
        <FAQAccordion idPrefix={`${slug}-faq`} items={c.faqs.map(([question, answer]) => ({ question, answer }))} />
      </section>
      <section className="glass-card" aria-labelledby={`${slug}-related`} style={{ padding: 24 }}>
        <h2 id={`${slug}-related`} style={{ fontSize: 22, margin: "0 0 18px" }}>Related compression tools</h2>
        <nav aria-label={`${c.h1} related tools`} style={{ display: "flex", flexWrap: "wrap", gap: "14px 22px" }}>{related.map(([label, href]) => <Link href={href} key={href} style={{ color: "var(--primary-teal)", fontWeight: 600 }}>{label}</Link>)}</nav>
      </section>
    </div>
  </section>;
}
