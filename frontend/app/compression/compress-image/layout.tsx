import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

const TITLE = "Compress Image Online to Target KB Size";
const DESCRIPTION =
  "Compress JPG, PNG and WEBP images online with target size presets and quality controls. Download smaller files in your browser without an account.";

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

