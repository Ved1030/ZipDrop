import type { Metadata } from "next";
import { OG_IMAGE, SITE_NAME, SITE_URL } from "@/lib/site";
import { toolMetadata } from "@/lib/seo";

const PAGE_PATH = "/compression/pdf";
const TITLE = "Compress PDF Online Free – Reduce to 100KB, 200KB, 500KB (No Watermark)";
const DESCRIPTION =
  "Compress PDF files online for free with ZipDrop. Target size presets for 100 KB, 200 KB, 500 KB, or Low/Recommended/High compression levels. No login, no watermark, max 100 MB.";
const URL = `${SITE_URL}${PAGE_PATH}`;

export const metadata: Metadata = toolMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: PAGE_PATH,
  keywords: [
    "compress pdf online free",
    "compress pdf under 100kb",
    "compress pdf to 200kb",
    "compress pdf to 500kb",
    "reduce pdf size no watermark",
    "pdf compressor zipdrop",
  ],
});

export default function CompressPdfLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
