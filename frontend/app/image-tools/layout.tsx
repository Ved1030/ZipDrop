import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";
export const metadata: Metadata = toolMetadata({ title: "Image Tools Online – Convert, Compress & Edit", description: "Convert, compress, crop, resize, edit and remove backgrounds from images online with ZipDrop. No account or software install required.", path: "/image-tools", keywords: ["online image tools", "image converter", "image editor"] });
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
