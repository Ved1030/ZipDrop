import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

const TITLE = "JPG to PDF Converter – Free Online Image to PDF";
const DESCRIPTION =
  "Convert JPG images to PDF documents online for free with ZipDrop. High-quality image to PDF conversion. No account required.";

export const metadata: Metadata = toolMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/conversion/jpg-to-pdf",
  keywords: [
  "jpg to pdf converter",
  "jpg to pdf online free",
  "image to pdf converter",
  "zipdrop jpg to pdf"
],
});

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "JPG to PDF Converter",
  url: "https://www.getzipdrop.com/conversion/jpg-to-pdf",
  applicationCategory: "FileConverter",
  operatingSystem: "Web",
  description: "Free online JPG to PDF converter. Convert JPG images to PDF documents. No account required.",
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
      { "@type": "ListItem", position: 3, name: "JPG to PDF", item: "https://www.getzipdrop.com/conversion/jpg-to-pdf" },
    ],
  },
};

export default function JPGtoPDFConverterLayout({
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
