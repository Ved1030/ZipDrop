import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

const TITLE = "Word to Text Converter – Free Online DOCX to TXT";
const DESCRIPTION =
  "Extract plain text from Word documents online for free with ZipDrop. Convert DOCX/DOC to TXT. No account required.";

export const metadata: Metadata = toolMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/conversion/word-to-txt",
  keywords: [
  "word to text converter",
  "docx to txt online free",
  "word to plain text",
  "zipdrop word to txt"
],
});

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Word to Text Converter",
  url: "https://www.getzipdrop.com/conversion/word-to-txt",
  applicationCategory: "FileConverter",
  operatingSystem: "Web",
  description: "Free online Word to Text converter. Extract plain text from Word documents. No account required.",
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
      { "@type": "ListItem", position: 3, name: "Word to Text", item: "https://www.getzipdrop.com/conversion/word-to-txt" },
    ],
  },
};

export default function WordtoTextConverterLayout({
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
