import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import { toolMetadata } from "@/lib/seo";

export const metadata: Metadata = toolMetadata({
  title: "ZipDrop Guides & Resources – File Sharing, PDF & Image Help",
  description: "Practical guides for sharing files, converting documents, compressing images, managing PDFs and working with ZIP archives online.",
  path: "/blog",
  keywords: [
    "zipdrop guides",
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
