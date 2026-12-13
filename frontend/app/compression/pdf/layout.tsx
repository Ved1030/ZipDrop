import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";
import PdfSeoSection from "@/components/pdf/PdfSeoSection";

const PAGE_PATH = "/compression/pdf";
const TITLE = "Compress PDF Online Free – Set Any Target Size";
const DESCRIPTION =
  "Compress PDF files online with a custom target size or Low, Recommended and High settings. Choose 100 KB, 200 KB, 500 KB or another target.";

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
  return <>{children}<PdfSeoSection kind="compress" /></>;
}
