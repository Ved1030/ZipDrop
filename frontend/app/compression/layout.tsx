import type { Metadata } from "next";
import { OG_IMAGE, SITE_NAME, SITE_URL } from "@/lib/site";
import { toolMetadata, itemListJsonLd, breadcrumbJsonLd } from "@/lib/seo";

export const metadata: Metadata = toolMetadata({
  title: "File Compression Online – PDF, JPG & PNG",
  description: "Compress PDF, JPG, PNG and WEBP files online with ZipDrop. Choose a quality level or target size, then download the result without an account.",
  path: "/compression",
  keywords: [
    "file compression getzipdrop",
    "compress pdf getzipdrop",
    "compress image online free",
    "zipdrop compression tools",
    "pdf compressor 100kb",
    "image compressor target kb",
  ],
});

const tools = [
  { name: "Compress PDF", slug: "pdf" },
  { name: "Compress JPG", slug: "jpg" },
  { name: "Compress PNG", slug: "png" },
  { name: "Compress WEBP", slug: "webp" },
  { name: "Compress Image (Target KB)", slug: "compress-image" },
  { name: "Create ZIP", slug: "create-zip" },
  { name: "Extract ZIP", slug: "extract-zip" },
];

const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@context": "https://schema.org",
      "@type": "WebPage",
      "@id": `${SITE_URL}/compression#webpage`,
      name: "ZipDrop File Compression",
      description: "Compress PDF, JPG, PNG and WEBP files online with ZipDrop. Choose a quality level or target size, then download the result without an account.",
      url: `${SITE_URL}/compression`,
      inLanguage: "en",
      isPartOf: { "@id": `${SITE_URL}/#website` },
      publisher: { "@id": `${SITE_URL}/#organization` },
      mainEntity: {
        "@type": "ItemList",
        numberOfItems: tools.length,
        itemListElement: tools.map((tool, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: tool.name,
          url: `${SITE_URL}/compression/${tool.slug}`,
        })),
      },
    },
    breadcrumbJsonLd("/compression", ["Compression Tools"]),
  ],
};

export default function CompressionLayout({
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
