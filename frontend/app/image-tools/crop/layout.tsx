import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

export const metadata: Metadata = toolMetadata({ title: "Free Online Image Cropper | ZipDrop", description: "Crop images online with free-form and preset aspect ratios.", path: "/image-tools/crop", keywords: ["image cropper", "crop image online"] });
export default function CropLayout({ children }: { children: React.ReactNode }) { return children; }
