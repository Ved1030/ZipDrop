import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

export const metadata: Metadata = toolMetadata({ title: "Image Resizer Online", description: "Resize images online to custom pixel dimensions or presets while preserving proportions, then download the result in your chosen format.", path: "/image-tools/resize", keywords: ["image resizer", "resize image online"] });
export default function ResizeLayout({ children }: { children: React.ReactNode }) { return children; }
