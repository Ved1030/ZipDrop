import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

const TITLE = "PDF to JPG Converter – Free Online, High-Quality Images";
const DESCRIPTION =
  "Convert PDF pages to high-quality JPG images online for free with ZipDrop. Adjustable DPI, quality, and grayscale options. Rasterize each page as a separate JPG. No account required.";

export const metadata: Metadata = toolMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/conversion/pdf-to-jpg",
  keywords: [
    "pdf to jpg converter",
    "pdf to jpg online free",
    "pdf pages to jpg",
    "rasterize pdf to images",
    "zipdrop pdf to jpg",
  ],
});

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "PDF to JPG Converter",
  url: "https://www.getzipdrop.com/conversion/pdf-to-jpg",
  applicationCategory: "FileConverter",
  operatingSystem: "Web",
  description: "Free online PDF to JPG converter. Rasterize PDF pages to high-quality JPG images. No account required.",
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
      { "@type": "ListItem", position: 3, name: "PDF to JPG", item: "https://www.getzipdrop.com/conversion/pdf-to-jpg" },
    ],
  },
};

export default function PdfToJpgLayout({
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