import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";
export const metadata: Metadata = toolMetadata({ title: "Rotate PDF Pages Online | ZipDrop", description: "Rotate individual or all PDF pages and download the corrected document.", path: "/pdf-tools/rotate", keywords: ["rotate pdf"] });
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
