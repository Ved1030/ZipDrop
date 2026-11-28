import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

const TITLE = "Text to PDF Converter – Free Online TXT to PDF";
const DESCRIPTION =
  "Convert plain text files to PDF documents online for free with ZipDrop. TXT to PDF conversion. No account required.";

export const metadata: Metadata = toolMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/conversion/txt-to-pdf",
  keywords: [
  "text to pdf converter",
  "txt to pdf online free",
  "plain text to pdf",
  "zipdrop txt to pdf"
],
});

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Text to PDF Converter",
  url: "https://www.getzipdrop.com/conversion/txt-to-pdf",
  applicationCategory: "FileConverter",
  operatingSystem: "Web",
  description: "Free online Text to PDF converter. Convert plain text files to PDF documents. No account required.",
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
      { "@type": "ListItem", position: 3, name: "Text to PDF", item: "https://www.getzipdrop.com/conversion/txt-to-pdf" },
    ],
  },
};

export default function TexttoPDFConverterLayout({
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
