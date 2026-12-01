import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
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

export default function BlogLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <Navbar />
      <main style={{ minHeight: "calc(100vh - 200px)", minWidth: 0 }}>
        {children}
      </main>
    </>
  );
}