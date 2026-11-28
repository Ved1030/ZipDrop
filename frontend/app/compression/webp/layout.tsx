import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

const TITLE = "Compress WEBP Online Free – Lossy & Lossless Modes";
const DESCRIPTION =
  "Compress WEBP images online for free with ZipDrop. Lossy and lossless compression modes. Preserve transparency and animation. No account required.";

export const metadata: Metadata = toolMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/compression/webp",
  keywords: [
    "compress webp online free",
    "reduce webp file size",
    "webp lossy compression",
    "webp lossless compression",
    "zipdrop webp compressor",
  ],
});

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Compress WEBP",
  url: "https://www.getzipdrop.com/compression/webp",
  applicationCategory: "ImageCompression",
  operatingSystem: "Web",
  description: "Free online WEBP compression with lossy and lossless modes. Preserves transparency and animation. No account required.",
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
    "Lossy compression",
    "Lossless compression",
    "Preserves transparency",
    "Preserves animation",
    "No account required",
  ],
  breadcrumb: {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://www.getzipdrop.com" },
      { "@type": "ListItem", position: 2, name: "Compression Tools", item: "https://www.getzipdrop.com/compression" },
      { "@type": "ListItem", position: 3, name: "Compress WEBP", item: "https://www.getzipdrop.com/compression/webp" },
    ],
  },
};

export default function CompressWebpLayout({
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
