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
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
    />
  );
}
