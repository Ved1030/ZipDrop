import { CATEGORY_CONTENT } from "@/data/categoryContent";
import { getCategoryTools } from "@/data/categoryDirectory";
import { breadcrumbJsonLd } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";

/** Keep the directory's entities on the directory, not every nested converter. */
export default function ConversionDirectorySchema() {
 const content = CATEGORY_CONTENT["conversion-tools"], tools = getCategoryTools("conversion-tools");
 const graph = [{
  "@type": "WebPage", "@id": SITE_URL + "/conversion#webpage", name: content.h1,
  description: content.description, url: SITE_URL + "/conversion", isPartOf: { "@id": SITE_URL + "/#website" },
  mainEntity: { "@type": "ItemList", numberOfItems: tools.length, itemListElement: tools.map((tool, index) => ({
   "@type": "ListItem", position: index + 1, name: tool.name, url: SITE_URL + tool.href,
  })) },
 }, breadcrumbJsonLd("/conversion", ["Conversion Tools"])];
 return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", "@graph": graph }) }} />;
}
