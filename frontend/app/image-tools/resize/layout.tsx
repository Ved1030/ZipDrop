import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

export const metadata: Metadata = toolMetadata({ title: "Free Online Image Resizer | ZipDrop", description: "Resize images online to custom pixel dimensions while preserving proportions.", path: "/image-tools/resize", keywords: ["image resizer", "resize image online"] });
export default function ResizeLayout({ children }: { children: React.ReactNode }) { return children; }
