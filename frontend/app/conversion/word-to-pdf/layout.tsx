import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

const TITLE = "Word to PDF Converter – Free Online DOCX/DOC to PDF";
const DESCRIPTION =
  "Convert Word documents to PDF online for free with ZipDrop. High-fidelity conversion preserving layout, fonts, and formatting. No watermark, no sign-up.";

export const metadata: Metadata = toolMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/conversion/word-to-pdf",
  keywords: [
    "word to pdf converter",
    "docx to pdf online free",
    "doc to pdf converter",
    "word to pdf layout intact",
    "zipdrop word to pdf",
  ],
});

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Word to PDF Converter",
  url: "https://www.getzipdrop.com/conversion/word-to-pdf",
  applicationCategory: "FileConverter",
  operatingSystem: "Web",
  description: "Free online Word to PDF converter. Convert DOCX/DOC to PDF preserving formatting. No account required.",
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
      { "@type": "ListItem", position: 3, name: "Word to PDF", item: "https://www.getzipdrop.com/conversion/word-to-pdf" },
    ],
  },
};

export default function WordToPdfLayout({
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
