import type { ToolSeoContent as ToolSeoContentData } from "@/data/toolSeoContent";
import {
  breadcrumbJsonLd,
  faqPageJsonLd,
  howToJsonLd,
  softwareApplicationJsonLd,
  webPageJsonLd,
} from "@/lib/seo";

export interface ToolSeoContentProps {
  content: ToolSeoContentData;
}

export default function ToolSeoContent({ content }: ToolSeoContentProps) {
  const { name, path, howTo, features, faqs, category } = content;
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      webPageJsonLd({
        name,
        description: content.intro,
        path,
        image: "/og-image.png",
      }),
      softwareApplicationJsonLd({
        name,
        path,
        description: content.intro,
        applicationCategory: content.applicationCategory,
        featureList: features,
      }),
      faqPageJsonLd(faqs),
      howToJsonLd(name, path, howTo),
      breadcrumbJsonLd(path, [category, name]),
    ],
  };

  return (
    <section className="zd-tool-seo-content" aria-labelledby={`${path.replace(/\W+/g, "-")}-guide`}>
      <h2 id={`${path.replace(/\W+/g, "-")}-guide`}>About {name}</h2>
      <p>{content.intro}</p>
      <h3>How to use it</h3>
      <ol>{howTo.map((step) => <li key={step}>{step}</li>)}</ol>
      <h3>Common questions</h3>
      <div className="zd-tool-faqs">
        {faqs.map((faq) => <details key={faq.question}><summary>{faq.question}</summary><p>{faq.answer}</p></details>)}
      </div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
    </section>
  );
}
