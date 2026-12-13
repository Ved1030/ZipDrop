import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

export const metadata: Metadata = toolMetadata({ title: "Image Cropper Online", description: "Crop images online with free-form selection and preset aspect ratios, then download the result with its proportions preserved.", path: "/image-tools/crop", keywords: ["image cropper", "crop image online"] });
export default function CropLayout({ children }: { children: React.ReactNode }) { return children; }
