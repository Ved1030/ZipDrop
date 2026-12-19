import Link from "next/link";
import { FAQAccordion } from "@/components/FAQ";
import { getTextUtilityContent } from "@/data/textUtilityToolContent";
import { SITE_URL } from "@/lib/site";

export default function TextUtilityToolInformation({ path }: { path: string }) {
  const c = getTextUtilityContent(path);
  if (!c) return null;
  const slug = path.split("/").pop() ?? "tool";
  const graph = [{
    "@type": "WebPage", "@id": `${SITE_URL}${path}#webpage`, name: c.h1, description: c.intro, url: `${SITE_URL}${path}`,
    isPartOf: { "@id": `${SITE_URL}/#website` }, mainEntity: { "@id": `${SITE_URL}${path}#application` },
  }, {
    "@type": "SoftwareApplication", "@id": `${SITE_URL}${path}#application`, name: c.h1, description: c.intro,
    url: `${SITE_URL}${path}`, applicationCategory: c.category === "Text Tools" ? "UtilitiesApplication" : "UtilitiesApplication", operatingSystem: "Web",
    isAccessibleForFree: true, offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    featureList: [c.input, c.output, c.settings],
  }, {
    "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
      { "@type": "ListItem", position: 2, name: c.category, item: `${SITE_URL}${c.categoryPath}` },
      { "@type": "ListItem", position: 3, name: c.h1, item: `${SITE_URL}${path}` },
    ],
  }, {
    "@type": "FAQPage", "@id": `${SITE_URL}${path}#faq`, mainEntity: c.faqs.map(([question, answer]) => ({
      "@type": "Question", name: question, acceptedAnswer: { "@type": "Answer", text: answer },
    })),
  }];
  return <section className="zd-tool-shell" aria-label={`${c.h1} guide`} data-text-utility-guide={slug}>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c") }} />
    <div className="zd-tool-container" style={{ display: "grid", gap: 24 }}>
      <section className="glass-card" aria-labelledby={`${slug}-how`} style={{ padding: 24 }}>
        <h2 id={`${slug}-how`} style={{ fontSize: 22, margin: "0 0 16px" }}>How to use {c.h1}</h2>
        <ol style={{ margin: 0, paddingLeft: 22, color: "var(--text-secondary)", lineHeight: 1.8 }}>{c.steps.map(step => <li key={step}>{step}</li>)}</ol>
        <p style={{ color: "var(--text-secondary)", lineHeight: 1.7, marginBottom: 0 }}><strong>Useful for:</strong> {c.usecase}</p>
      </section>
      <section className="glass-card" aria-labelledby={`${slug}-details`} style={{ padding: 24 }}>
        <h2 id={`${slug}-details`} style={{ fontSize: 22, margin: "0 0 16px" }}>Inputs, outputs and limitations</h2>
        <p style={{ color: "var(--text-secondary)", lineHeight: 1.7 }}><strong>Input:</strong> {c.input}. <strong>Output:</strong> {c.output}.</p>
        <p style={{ color: "var(--text-secondary)", lineHeight: 1.7 }}><strong>Available controls:</strong> {c.settings}</p>
        <p style={{ color: "var(--text-secondary)", lineHeight: 1.7 }}>{c.limitations}</p>
        <p style={{ color: "var(--text-secondary)", lineHeight: 1.7, marginBottom: 0 }}>{c.processing} <Link href="/privacy-policy" style={{ color: "var(--primary-teal)" }}>Read about file handling.</Link></p>
      </section>
      <section className="glass-card" aria-labelledby={`${slug}-faq-heading`} style={{ padding: 24 }}>
        <h2 id={`${slug}-faq-heading`} style={{ fontSize: 22, margin: "0 0 18px" }}>Frequently asked questions</h2>
        <FAQAccordion idPrefix={`${slug}-faq`} items={c.faqs.map(([question, answer]) => ({ question, answer }))} />
      </section>
      <section className="glass-card" aria-labelledby={`${slug}-related`} style={{ padding: 24 }}>
        <h2 id={`${slug}-related`} style={{ fontSize: 22, margin: "0 0 18px" }}>Related tools and guides</h2>
        <nav aria-label={`${c.h1} related resources`} style={{ display: "flex", flexWrap: "wrap", gap: "14px 22px" }}>{c.links.map(([label, href]) => <Link href={href} key={`${label}-${href}`} style={{ color: "var(--primary-teal)", fontWeight: 600 }}>{label}</Link>)}</nav>
      </section>
    </div>
  </section>;
}
