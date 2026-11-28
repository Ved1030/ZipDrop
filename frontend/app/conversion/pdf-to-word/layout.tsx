import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

const PAGE_PATH = "/conversion/pdf-to-word";
const TITLE = "PDF to Word Converter – Free Online, Editable DOCX, No Sign-up";
const DESCRIPTION =
  "Convert PDF to editable Word (DOCX) online for free with ZipDrop. Choose Editable mode to revise text and tables, or Visual Fidelity mode to preserve layout. No watermark, no login, max 50 MB.";

export const metadata: Metadata = toolMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: PAGE_PATH,
  keywords: [
    "convert pdf to word",
    "pdf to word online free",
    "pdf to docx editable",
    "pdf to word layout preserved",
    "zipdrop pdf to word",
  ],
});

export default function PdfToWordLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}

