import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";
import PdfSeoSection from "@/components/pdf/PdfSeoSection";
export const metadata: Metadata = toolMetadata({ title: "Extract PDF Pages Online", description: "Extract selected PDF pages into a new document or separate PDFs in a ZIP, with page ranges chosen and downloaded in your browser.", path: "/pdf-tools/extract", keywords: ["extract pdf pages"] });
export default function Layout({ children }: { children: React.ReactNode }) { return <>{children}<PdfSeoSection kind="extract" /></>; }
