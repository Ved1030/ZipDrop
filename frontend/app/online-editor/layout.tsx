import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";
export const metadata: Metadata = toolMetadata({ title: "Free Online Document Editor | ZipDrop", description: "Edit Word documents and convert PDFs to editable documents in ZipDrop's browser editor.", path: "/online-editor", keywords: ["online document editor", "online word editor"] });
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
