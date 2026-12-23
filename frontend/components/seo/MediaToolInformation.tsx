import Link from "next/link";
import { MEDIA_TOOL_CONTENT } from "@/data/mediaToolContent";
import { SITE_URL } from "@/lib/site";
import ToolSeoSections from "@/components/seo/ToolSeoSections";
import { getGoogleWorkspaceContent } from "@/data/googleWorkspaceContent";

export default function MediaToolInformation({ path }: { path: string }) {
 const c = MEDIA_TOOL_CONTENT[path], slug = path.split("/").pop()!;
 const workspace = getGoogleWorkspaceContent(path);
 const faqs = [...c.faqs, ...(workspace?.faqs ?? [])];
 const graph = [{
  "@type": "WebPage", "@id": SITE_URL + path + "#webpage", name: c.h1, description: c.intro, url: SITE_URL + path,
  isPartOf: { "@id": SITE_URL + "/#website" }, mainEntity: { "@id": SITE_URL + path + "#application" },
 }, {
  "@type": "SoftwareApplication", "@id": SITE_URL + path + "#application", name: c.h1, description: c.intro,
  url: SITE_URL + path, applicationCategory: "FileConverter", operatingSystem: "Web",
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" }, featureList: [c.input + " input", c.output + " output", c.settings, ...(workspace ? [workspace.feature] : [])],
 }, {
  "@type": "BreadcrumbList", itemListElement: [
   { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL + "/" },
   { "@type": "ListItem", position: 2, name: c.category, item: SITE_URL + c.categoryPath },
   { "@type": "ListItem", position: 3, name: c.h1, item: SITE_URL + path },
  ],
 }, {
  "@type": "FAQPage", "@id": SITE_URL + path + "#faq", mainEntity: faqs.map(([question, answer]) => ({
   "@type": "Question", name: question, acceptedAnswer: { "@type": "Answer", text: answer },
  })),
 }];
 return <section className="zd-tool-shell" aria-label={c.h1 + " guide"} data-media-guide={slug}>
  <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c") }} />
  <div className="zd-tool-container">
   <ToolSeoSections
    slug={slug}
    howTitle={`How to use ${c.h1}`}
    steps={c.steps}
    usecase={c.usecase}
    detailsTitle="Supported formats and important limitations"
    input={c.input}
    output={c.output}
    settings={c.settings}
    limitations={c.limitations}
    processing={<>{c.processing} <Link href="/privacy-policy">Read about file handling.</Link></>}
    faqs={faqs}
    links={c.links}
    relatedTitle="Related tools and guides"
    faqIdPrefix={`${slug}-media-faq`}
   />
  </div>
 </section>;
}
