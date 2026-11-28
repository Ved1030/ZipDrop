import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

const TITLE = "WEBP to JPG Converter – Free Online, Wide Compatibility";
const DESCRIPTION =
  "Convert WEBP images to widely compatible JPG format online for free with ZipDrop. WEBP to JPG conversion. No account required.";

export const metadata: Metadata = toolMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/conversion/webp-to-jpg",
  keywords: [
  "webp to jpg converter",
  "webp to jpg online free",
  "convert webp to jpg",
  "zipdrop webp to jpg"
],
});

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "WEBP to JPG Converter",
  url: "https://www.getzipdrop.com/conversion/webp-to-jpg",
  applicationCategory: "ImageConverter",
  operatingSystem: "Web",
  description: "Free online WEBP to JPG converter. Convert WEBP to widely compatible JPG. No account required.",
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
      { "@type": "ListItem", position: 3, name: "WEBP to JPG", item: "https://www.getzipdrop.com/conversion/webp-to-jpg" },
    ],
  },
};

export default function WEBPtoJPGConverterLayout({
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
