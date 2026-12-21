import type { Metadata } from "next";
import { toolMetadata, canonicalUrl } from "@/lib/seo";

const TITLE = "Compress PDF – 100 KB, 200 KB and 500 KB Targets";
const DESCRIPTION =
  "Compress PDFs toward 100 KB, 200 KB or 500 KB, or choose a quality level. Results vary by document; no account or added watermark.";

export const metadata: Metadata = toolMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/compression/pdf",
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

