import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import { SITE_URL } from "@/lib/site";
import { toolMetadata } from "@/lib/seo";

export const metadata: Metadata = toolMetadata({
  title: "ZipDrop Blog – File Sharing Guides, Tool Comparisons & Tips",
  description: "Guides, comparisons, and tips for sharing files, converting documents, compressing images, and managing your files online with ZipDrop.",
  path: "/blog",
  keywords: [
    "zipdrop blog",
    "file sharing guides",
    "file conversion guides",
    "pdf compression guide",
    "file transfer tips",
  ],
});

const structuredData = {
  "@context": "https://schema.org",
  "@type": "Blog",
  name: "ZipDrop Blog",
  url: `${SITE_URL}/blog`,
  description: "Guides, comparisons, and tips for sharing files, converting documents, compressing images, and managing your files online with ZipDrop.",
  publisher: {
    "@type": "Organization",
    name: "ZipDrop",
    url: SITE_URL,
  },
  blogPosts: [],
  breadcrumb: {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Blog", item: `${SITE_URL}/blog` },
    ],
  },
};

export default function BlogLayout({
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
      <Navbar />
      <main style={{ minHeight: "calc(100vh - 200px)", minWidth: 0 }}>
        {children}
      </main>
    </>
  );
}