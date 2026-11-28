import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

const TITLE = "Compress PNG Online Free – Lossless & Optimized Modes";
const DESCRIPTION =
  "Compress PNG images online for free with ZipDrop. Lossless and optimized compression modes. Preserve transparency. No account required.";

export const metadata: Metadata = toolMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/compression/png",
  keywords: [
    "compress png online free",
    "reduce png file size",
    "png lossless compression",
    "png optimized compression",
    "zipdrop png compressor",
  ],
});

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Compress PNG",
  url: "https://www.getzipdrop.com/compression/png",
  applicationCategory: "ImageCompression",
  operatingSystem: "Web",
  description: "Free online PNG compression with lossless and optimized modes. Preserves transparency. No account required.",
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
  featureList: [
    "Lossless compression",
    "Optimized compression",
    "Preserves transparency",
    "No account required",
    "Real compression stats",
  ],
  breadcrumb: {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://www.getzipdrop.com" },
      { "@type": "ListItem", position: 2, name: "Compression Tools", item: "https://www.getzipdrop.com/compression" },
      { "@type": "ListItem", position: 3, name: "Compress PNG", item: "https://www.getzipdrop.com/compression/png" },
    ],
  },
};

export default function CompressPngLayout({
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
