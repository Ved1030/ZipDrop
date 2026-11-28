import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

const TITLE = "Compress JPG Online Free – Reduce JPG File Size with Quality Presets";
const DESCRIPTION =
  "Compress JPG images online for free with ZipDrop. Adjustable quality presets (High, Balanced, Smaller, Custom). Progressive JPG option. No account required.";

export const metadata: Metadata = toolMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/compression/jpg",
  keywords: [
    "compress jpg online free",
    "reduce jpg file size",
    "jpg compressor quality presets",
    "progressive jpg online",
    "zipdrop jpg compression",
  ],
});

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Compress JPG",
  url: "https://www.getzipdrop.com/compression/jpg",
  applicationCategory: "ImageCompression",
  operatingSystem: "Web",
  description: "Free online JPG compression with adjustable quality: High, Balanced, Smaller, Custom. Progressive JPG support. No account required.",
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
    "Quality presets",
    "Progressive JPG option",
    "Custom quality slider",
    "Real-time preview",
    "No account required",
  ],
  breadcrumb: {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://www.getzipdrop.com" },
      { "@type": "ListItem", position: 2, name: "Compression Tools", item: "https://www.getzipdrop.com/compression" },
      { "@type": "ListItem", position: 3, name: "Compress JPG", item: "https://www.getzipdrop.com/compression/jpg" },
    ],
  },
};

export default function CompressJpgLayout({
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
