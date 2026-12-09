import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

export const metadata: Metadata = toolMetadata({
  title: "Image Editor Online – Crop, Resize & Annotate",
  description: "Edit PNG, JPEG and WEBP images in your browser. Crop, resize, adjust, filter and annotate images without installing software or an account.",
  path: "/image-tools/editor",
  keywords: ["online image editor", "free image editor", "crop resize image online", "photo editor browser"],
});

export default function ImageEditorLayout({ children }: { children: React.ReactNode }) { return children; }
