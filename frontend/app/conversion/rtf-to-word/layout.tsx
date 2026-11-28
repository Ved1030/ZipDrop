import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

const TITLE = "RTF to Word Converter – Free Online RTF to DOCX";
const DESCRIPTION =
  "Convert Rich Text Format files to Word documents online for free with ZipDrop. RTF to DOCX conversion. No account required.";

export const metadata: Metadata = toolMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/conversion/rtf-to-word",
  keywords: [
  "rtf to word converter",
  "rtf to docx online free",
  "rich text to word",
  "zipdrop rtf to word"
],
});

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "RTF to Word Converter",
  url: "https://www.getzipdrop.com/conversion/rtf-to-word",
  applicationCategory: "FileConverter",
  operatingSystem: "Web",
  description: "Free online RTF to Word converter. Convert RTF to DOCX format. No account required.",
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
      { "@type": "ListItem", position: 3, name: "RTF to Word", item: "https://www.getzipdrop.com/conversion/rtf-to-word" },
    ],
  },
};

export default function RTFtoWordConverterLayout({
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
