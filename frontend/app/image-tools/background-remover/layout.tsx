import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

const PAGE_PATH = "/image-tools/background-remover";
const TITLE = "Remove Image Background Online";
const DESCRIPTION =
  "Remove backgrounds from JPG, PNG and WEBP images in your browser and download a transparent PNG result. Files up to 20 MB are supported.";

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

