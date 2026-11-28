import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

const TITLE = "SVG to PNG Converter – Free Online Vector to Raster";
const DESCRIPTION =
  "Rasterize vector SVG to PNG images online for free with ZipDrop. SVG to PNG conversion preserving quality. No account required.";

export const metadata: Metadata = toolMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/conversion/svg-to-png",
  keywords: [
  "svg to png converter",
  "svg to png online free",
  "vector to raster",
  "zipdrop svg to png"
],
});

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "SVG to PNG Converter",
  url: "https://www.getzipdrop.com/conversion/svg-to-png",
  applicationCategory: "ImageConverter",
  operatingSystem: "Web",
  description: "Free online SVG to PNG converter. Rasterize vector SVG to PNG. No account required.",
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
      { "@type": "ListItem", position: 3, name: "SVG to PNG", item: "https://www.getzipdrop.com/conversion/svg-to-png" },
    ],
  },
};

export default function SVGtoPNGConverterLayout({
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
