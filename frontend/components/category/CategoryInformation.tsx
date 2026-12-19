import Link from "next/link";
import { FAQAccordion } from "@/components/FAQ";
import { CATEGORY_CONTENT } from "@/data/categoryContent";
import { getCategoryTools } from "@/data/categoryDirectory";
import { breadcrumbJsonLd } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";

export default function CategoryInformation({ categoryId }: { categoryId: string }) {
  const content = CATEGORY_CONTENT[categoryId];
  const tools = getCategoryTools(categoryId);
  const graph: object[] = [{
    "@type": "FAQPage", "@id": SITE_URL + content.path + "#faq",
    mainEntity: content.faqs.map(([question, answer]) => ({
      "@type": "Question", name: question, acceptedAnswer: { "@type": "Answer", text: answer },
    })),
  }];
  // These two directories already supply their WebPage and ItemList in their layouts.
  if (categoryId !== "conversion-tools" && categoryId !== "compression-tools") {
    graph.unshift({
      "@type": "WebPage", "@id": SITE_URL + content.path + "#webpage",
      name: content.h1, description: content.description, url: SITE_URL + content.path,
      isPartOf: { "@id": SITE_URL + "/#website" },
      mainEntity: { "@type": "ItemList", numberOfItems: tools.length,
        itemListElement: tools.map((tool, index) => ({
          "@type": "ListItem", position: index + 1, name: tool.name, url: SITE_URL + tool.href,
        })) },
    }, breadcrumbJsonLd(content.path, [content.h1]));
  }
  return <div data-category-information={categoryId} style={{ display: "grid", gap: 24, marginTop: 32, minWidth: 0 }}>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c") }} />
    <section className="glass-card" aria-labelledby={categoryId + "-information"} style={{ padding: 24 }}>
      <h2 id={categoryId + "-information"} style={{ fontSize: 22, fontWeight: 650, margin: "0 0 12px", color: "var(--text-primary)" }}>{content.heading}</h2>
      {content.paragraphs.map(paragraph => <p key={paragraph} style={{ color: "var(--text-secondary)", lineHeight: 1.7, margin: "12px 0" }}>{paragraph}</p>)}
      <nav aria-label={content.h1 + " related resources"} style={{ display: "flex", flexWrap: "wrap", gap: "12px 20px", marginTop: 18 }}>
        {content.links.map(([label, href]) => <Link key={href} href={href} style={{ color: "var(--primary-teal)", fontSize: 14, fontWeight: 600, textUnderlineOffset: 3 }}>{label}</Link>)}
      </nav>
    </section>
    <section className="glass-card" aria-labelledby={categoryId + "-faq-heading"} style={{ padding: 24 }}>
      <h2 id={categoryId + "-faq-heading"} style={{ fontSize: 22, fontWeight: 650, margin: "0 0 18px", color: "var(--text-primary)" }}>Frequently asked questions</h2>
      <FAQAccordion idPrefix={categoryId + "-faq"} items={content.faqs.map(([question, answer]) => ({ question, answer }))} />
    </section>
  </div>;
}
