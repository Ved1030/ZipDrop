import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

const PAGE_PATH = "/image-tools/background-remover";
const TITLE = "Remove Image Background Free – AI Background Remover, Transparent PNG";
const DESCRIPTION =
  "Remove the background from any photo in one click with ZipDrop's AI background remover. Free, no watermark, transparent PNG download. Supports JPG, PNG, WEBP up to 20 MB.";

export const metadata: Metadata = toolMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: PAGE_PATH,
  keywords: [
    "background remover online free",
    "remove image background ai",
    "transparent png maker",
    "remove bg from photo online",
    "ai background removal zipdrop",
  ],
});

export default function BackgroundRemoverLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}

