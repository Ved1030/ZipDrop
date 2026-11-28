import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

const TITLE = "Word to HTML Converter – Free Online DOCX to Clean HTML";
const DESCRIPTION =
  "Convert Word documents to clean HTML online for free with ZipDrop. DOCX to HTML conversion. No account required.";

export const metadata: Metadata = toolMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/conversion/word-to-html",
  keywords: [
  "word to html converter",
  "docx to html online free",
  "word document to html",
  "zipdrop word to html"
],
});

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Word to HTML Converter",
  url: "https://www.getzipdrop.com/conversion/word-to-html",
  applicationCategory: "FileConverter",
  operatingSystem: "Web",
  description: "Free online Word to HTML converter. Convert DOCX to clean HTML. No account required.",
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD",
    availability: "https://schema.org/InStock",
  },
  creator: {
    "@type": "Organization",
    name: "ZipDrop",
    url: "https://www.getzipdrop.com",
  },
  breadcrumb: {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://www.getzipdrop.com" },
      { "@type": "ListItem", position: 2, name: "Conversion Tools", item: "https://www.getzipdrop.com/conversion" },
      { "@type": "ListItem", position: 3, name: "Word to HTML", item: "https://www.getzipdrop.com/conversion/word-to-html" },
    ],
  },
};

export default function WordtoHTMLConverterLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      {children}
    </>
  );
}
