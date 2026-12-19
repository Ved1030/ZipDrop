import Link from "next/link";
import { getTargetCompressionContent } from "@/data/targetCompressionContent";
import { SITE_URL } from "@/lib/site";
import ToolSeoSections from "@/components/seo/ToolSeoSections";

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
    <div className="zd-tool-container">
      <ToolSeoSections
        slug={slug}
        howTitle={`How to use ${c.h1}`}
        steps={c.steps}
        usecase={c.usecase}
        intro={c.intro}
        detailsTitle="Target, settings and limitations"
        limitations={c.limitations}
        detailsContent={<>
          <p><strong>Target:</strong> approximately {c.targetKb} KB. <strong>Controls:</strong> {c.settings}</p>
          <p>{c.limitations} <Link href="/privacy-policy">Read about file handling.</Link></p>
        </>}
        faqs={c.faqs}
        links={related}
        relatedTitle="Related compression tools"
        faqIdPrefix={`${slug}-faq`}
      />
    </div>
  </section>;
}
