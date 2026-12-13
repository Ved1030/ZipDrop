import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";
import PdfSeoSection from "@/components/pdf/PdfSeoSection";
export const metadata: Metadata = toolMetadata({ title: "Edit PDF Online", description: "Convert a PDF to DOCX, open it in the ZipDrop Word Editor and continue editing the generated document in your browser with the output filename preserved.", path: "/pdf-tools/edit", keywords: ["edit pdf online"] });
export default function Layout({ children }: { children: React.ReactNode }) { return <>{children}<PdfSeoSection kind="edit" /></>; }
