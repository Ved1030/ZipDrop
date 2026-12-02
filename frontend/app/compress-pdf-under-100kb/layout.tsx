import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

const TITLE = "Compress PDF Under 100KB Online Free – No Watermark | ZipDrop";
const DESCRIPTION =
  "Reduce a PDF to under 100 KB for SSC, UPSC and college portal uploads. Pick the 100 KB preset, compress your PDF and download the result free without login or watermark.";
const PAGE_PATH = "/compress-pdf-under-100kb";
const URL = `https://www.getzipdrop.com${PAGE_PATH}`;

export const metadata: Metadata = toolMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: PAGE_PATH,
  keywords: [
    "compress pdf under 100kb",
    "pdf 100kb compressor",
    "reduce pdf size for exam form",
    "compress pdf 100 kb online free",
  ],
});

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Compress PDF Under 100KB",
  url: URL,
  applicationCategory: "FileCompression",
  operatingSystem: "Web",
  description:
    "Reduce a PDF to under 100 KB for SSC, UPSC and college portal uploads. Pick the 100 KB preset, compress your PDF and download the result free without login or watermark.",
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
    "Target 100KB preset",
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
      { "@type": "ListItem", position: 3, name: "Compress PDF Under 100KB", item: URL },
    ],
  },
};

export default function CompressPdf100KbLayout({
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
