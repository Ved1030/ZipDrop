import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

const TITLE = "PNG to PDF Converter – Free Online Image to PDF";
const DESCRIPTION =
  "Convert PNG images to PDF documents online for free with ZipDrop. High-quality image to PDF conversion with transparency. No account required.";

export const metadata: Metadata = toolMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/conversion/png-to-pdf",
  keywords: [
  "png to pdf converter",
  "png to pdf online free",
  "image to pdf converter",
  "zipdrop png to pdf"
],
});

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "PNG to PDF Converter",
  url: "https://www.getzipdrop.com/conversion/png-to-pdf",
  applicationCategory: "FileConverter",
  operatingSystem: "Web",
  description: "Free online PNG to PDF converter. Convert PNG images to PDF documents with transparency. No account required.",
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
      { "@type": "ListItem", position: 3, name: "PNG to PDF", item: "https://www.getzipdrop.com/conversion/png-to-pdf" },
    ],
  },
};

export default function PNGtoPDFConverterLayout({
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
