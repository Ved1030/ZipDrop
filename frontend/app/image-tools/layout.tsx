import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";
export const metadata: Metadata = toolMetadata({ title: "Free Online Image Tools | ZipDrop", description: "Convert, compress, crop, resize, edit and remove backgrounds from images online with ZipDrop.", path: "/image-tools", keywords: ["online image tools", "image converter", "image editor"] });
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
