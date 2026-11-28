import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

const TITLE = "JPG to WEBP Converter – Free Online, Modern Format";
const DESCRIPTION =
  "Convert JPG images to modern WEBP format online for free with ZipDrop. JPG to WEBP conversion for web optimization. No account required.";

export const metadata: Metadata = toolMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/conversion/jpg-to-webp",
  keywords: [
  "jpg to webp converter",
  "jpg to webp online free",
  "convert jpg to webp",
  "zipdrop jpg to webp"
],
});

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "JPG to WEBP Converter",
  url: "https://www.getzipdrop.com/conversion/jpg-to-webp",
  applicationCategory: "ImageConverter",
  operatingSystem: "Web",
  description: "Free online JPG to WEBP converter. Convert JPG to modern WEBP format. No account required.",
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
      { "@type": "ListItem", position: 3, name: "JPG to WEBP", item: "https://www.getzipdrop.com/conversion/jpg-to-webp" },
    ],
  },
};

export default function JPGtoWEBPConverterLayout({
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
