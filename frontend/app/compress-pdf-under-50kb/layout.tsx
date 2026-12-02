import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

const TITLE = "Compress PDF Under 50KB Online – Free | ZipDrop";
const DESCRIPTION =
  "Try to compress a PDF to under 50KB online for free. Set the target size, upload your file and download the smaller PDF—no account required.";
const PAGE_PATH = "/compress-pdf-under-50kb";
const URL = `https://www.getzipdrop.com${PAGE_PATH}`;

export const metadata: Metadata = toolMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: PAGE_PATH,
  keywords: [
    "compress pdf under 50kb",
    "pdf 50kb compressor",
    "reduce pdf size for exam form",
    "compress pdf 50 kb online free",
  ],
});

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Compress PDF Under 50KB",
  url: URL,
  applicationCategory: "FileCompression",
  operatingSystem: "Web",
  description:
    "Try to compress a PDF to under 50KB online for free. Set the target size, upload your file and download the smaller PDF—no account required.",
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
    "Free online compression",
    "No account required",
    "No watermark",
  ],
  breadcrumb: {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://www.getzipdrop.com" },
      { "@type": "ListItem", position: 2, name: "Compression Tools", item: "https://www.getzipdrop.com/compression" },
      { "@type": "ListItem", position: 3, name: "Compress PDF Under 50KB", item: URL },
    ],
  },
};

export default function CompressPdf50KbLayout({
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