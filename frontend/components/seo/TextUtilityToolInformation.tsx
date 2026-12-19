import Link from "next/link";
import { getTextUtilityContent } from "@/data/textUtilityToolContent";
import { SITE_URL } from "@/lib/site";
import ToolSeoSections from "@/components/seo/ToolSeoSections";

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
    <div className="zd-tool-container">
      <ToolSeoSections
        slug={slug}
        howTitle={`How to use ${c.h1}`}
        steps={c.steps}
        usecase={c.usecase}
        detailsTitle="Inputs, outputs and limitations"
        input={c.input}
        output={c.output}
        settings={c.settings}
        limitations={c.limitations}
        processing={<>{c.processing} <Link href="/privacy-policy">Read about file handling.</Link></>}
        faqs={c.faqs}
        links={c.links}
        relatedTitle="Related tools and guides"
        faqIdPrefix={`${slug}-faq`}
      />
    </div>
  </section>;
}
