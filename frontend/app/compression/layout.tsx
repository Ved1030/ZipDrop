import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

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

export default function CompressionLayout({ children }: { children: React.ReactNode }) { return <>{children}</>; }
