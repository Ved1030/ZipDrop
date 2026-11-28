import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

const TITLE = "Compress Image Online – JPG, PNG & WEBP to Target KB Size";
const DESCRIPTION =
  "Compress JPG, PNG and WEBP images to a target KB size online free with ZipDrop. Use 100 KB, 200 KB, 500 KB presets or quality levels. No watermark, no login.";

export const metadata: Metadata = toolMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/compression/compress-image",
  keywords: [
    "compress image to exact kb",
    "compress jpg to 100kb",
    "compress png online free",
    "compress webp image",
    "image compressor target size",
  ],
});

export default function CompressImageLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}

