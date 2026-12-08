import type { Metadata } from "next"; import { toolMetadata } from "@/lib/seo";
export const metadata: Metadata = toolMetadata({ title: "Add Watermark to PDF | ZipDrop", description: "Repeat a diagonal watermark across PDF pages.", path: "/conversion/pdf-tools/watermark", keywords: ["watermark pdf"] });
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
