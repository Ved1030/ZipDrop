import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";
export const metadata: Metadata = toolMetadata({ title: "Free Online Document Tools | ZipDrop", description: "Convert and edit Word, Excel, PowerPoint and other documents online with ZipDrop.", path: "/document-tools", keywords: ["online document tools", "word excel tools"] });
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
