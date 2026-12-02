import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

const TITLE = "Compress Image to 50KB Online – Free | ZipDrop";
const DESCRIPTION =
  "Compress a JPG, PNG or WEBP image to about 50KB online for free. Pick the 50KB preset, upload your file and download the smaller image—no account required.";
const PAGE_PATH = "/compress-image-to-50kb";
const URL = `https://www.getzipdrop.com${PAGE_PATH}`;

export const metadata: Metadata = toolMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: PAGE_PATH,
  keywords: [
    "compress image to 50kb",
    "image 50kb compressor",
    "reduce image size for upload",
    "compress jpg png webp 50kb free",
  ],
});

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Compress Image to 50KB",
  url: URL,
  applicationCategory: "ImageCompression",
  operatingSystem: "Web",
  description:
    "Compress a JPG, PNG or WEBP image to about 50KB online for free. Pick the 50KB preset, upload your file and download the smaller image—no account required.",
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
    "Target 50KB preset",
    "Supports JPG, PNG, WEBP",
    "Free online compression",
    "No account required",
  ],
  breadcrumb: {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://www.getzipdrop.com" },
      { "@type": "ListItem", position: 2, name: "Compression Tools", item: "https://www.getzipdrop.com/compression" },
      { "@type": "ListItem", position: 3, name: "Compress Image to 50KB", item: URL },
    ],
  },
};

export default function CompressImage50KbLayout({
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