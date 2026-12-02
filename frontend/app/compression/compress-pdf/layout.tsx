import type { Metadata } from "next";
import { toolMetadata, canonicalUrl } from "@/lib/seo";

const TITLE = "Compress PDF Online Free – Reduce to 100KB, 200KB, 500KB (No Watermark)";
const DESCRIPTION =
  "Compress PDF files online for free with ZipDrop. Target size presets for 100 KB, 200 KB, 500 KB, or Low/Recommended/High compression levels. No login, no watermark, max 100 MB.";

export const metadata: Metadata = toolMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/compression/compress-pdf",
  keywords: [
    "compress pdf under 100kb",
    "compress pdf to 200kb",
    "compress pdf to 500kb",
    "pdf compressor online free",
    "reduce pdf size no watermark",
  ],
});

export default function CompressPdfAliasLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}

