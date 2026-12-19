import { SITE_URL } from "@/lib/site";
import { CATEGORY_CONTENT } from "@/data/categoryContent";
import { getCategoryTools } from "@/data/categoryDirectory";
import { breadcrumbJsonLd } from "@/lib/seo";

const tools = getCategoryTools("compression-tools");

const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@context": "https://schema.org",
      "@type": "WebPage",
      "@id": `${SITE_URL}/compression#webpage`,
      name: CATEGORY_CONTENT["compression-tools"].h1,
      description: CATEGORY_CONTENT["compression-tools"].description,
      url: `${SITE_URL}/compression`,
      inLanguage: "en",
      isPartOf: { "@id": `${SITE_URL}/#website` },
      publisher: { "@id": `${SITE_URL}/#organization` },
      mainEntity: {
        "@type": "ItemList",
        numberOfItems: tools.length,
        itemListElement: tools.map((tool, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: tool.name,
          url: `${SITE_URL}${tool.href}`,
        })),
      },
    },
    breadcrumbJsonLd("/compression", ["Compression Tools"]),
  ],
};


export default function CompressionDirectorySchema() {
 return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }} />;
}
