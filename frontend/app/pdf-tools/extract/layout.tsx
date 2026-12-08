import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";
export const metadata: Metadata = toolMetadata({ title: "Extract PDF Pages Online | ZipDrop", description: "Extract selected pages from a PDF into a new document.", path: "/pdf-tools/extract", keywords: ["extract pdf pages"] });
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
