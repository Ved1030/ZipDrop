import Link from "next/link";
import { CONVERSION_CONTENT } from "@/data/conversionContent";
import { SITE_URL } from "@/lib/site";
import ToolSeoSections from "@/components/seo/ToolSeoSections";
import { getGoogleWorkspaceContent } from "@/data/googleWorkspaceContent";

export default function ConversionInformation({ slug }: { slug: string }) {
 const c = CONVERSION_CONTENT[slug], path = "/conversion/" + slug;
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
   { "@type": "ListItem", position: 2, name: "Conversion Tools", item: SITE_URL + "/conversion" },
   { "@type": "ListItem", position: 3, name: c.h1, item: SITE_URL + path },
  ],
 }, {
  "@type": "FAQPage", "@id": SITE_URL + path + "#faq", mainEntity: faqs.map(([question, answer]) => ({
   "@type": "Question", name: question, acceptedAnswer: { "@type": "Answer", text: answer },
  })),
 }];
 return <section className="zd-tool-shell" aria-label={c.h1 + " guide"} data-conversion-guide={slug}>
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
    processing={<>This conversion uploads the selected file to the backend. File, resource and processing limits apply; a local preview does not mean conversion is browser-only. <Link href="/privacy-policy">Read about file handling.</Link></>}
    faqs={faqs}
    links={c.links}
    relatedTitle="Related tools and guides"
    faqIdPrefix={`${slug}-conversion-faq`}
   />
  </div>
 </section>;
}
