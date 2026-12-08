import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

export const metadata: Metadata = toolMetadata({
  title: "Free Online Image Editor – Crop, Resize, Filter & Annotate | ZipDrop",
  description: "Edit images online in your browser. Crop, resize, adjust, filter, annotate and remove backgrounds from PNG, JPEG and WEBP images without installing software.",
  path: "/image-tools/editor",
  keywords: ["online image editor", "free image editor", "crop resize image online", "photo editor browser"],
});

export default function ImageEditorLayout({ children }: { children: React.ReactNode }) { return children; }
