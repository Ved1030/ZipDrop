import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

const TITLE = "Images to PDF Converter – Free Online, Combine Multiple Images";
const DESCRIPTION =
  "Combine multiple images into a single PDF document online for free with ZipDrop. JPG, PNG, WEBP to PDF. No account required.";

export const metadata: Metadata = toolMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/conversion/images-to-pdf",
  keywords: [
  "images to pdf converter",
  "combine images to pdf",
  "jpg png to pdf online",
  "zipdrop images to pdf"
],
});

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Images to PDF Converter",
  url: "https://www.getzipdrop.com/conversion/images-to-pdf",
  applicationCategory: "FileConverter",
  operatingSystem: "Web",
  description: "Free online Images to PDF converter. Combine multiple images into a single PDF. No account required.",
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
      { "@type": "ListItem", position: 3, name: "Images to PDF", item: "https://www.getzipdrop.com/conversion/images-to-pdf" },
    ],
  },
};

export default function ImagestoPDFConverterLayout({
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
