import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";
export const metadata: Metadata = toolMetadata({ title: "Add Watermark to PDF Online | ZipDrop", description: "Apply a customizable text watermark across your PDF pages.", path: "/pdf-tools/watermark", keywords: ["watermark pdf"] });
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
