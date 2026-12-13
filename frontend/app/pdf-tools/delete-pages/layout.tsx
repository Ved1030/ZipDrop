import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";
import PdfSeoSection from "@/components/pdf/PdfSeoSection";
export const metadata: Metadata = toolMetadata({ title: "Delete PDF Pages Online", description: "Delete selected pages from a PDF, keep the remaining content and download the edited document in your browser as a new PDF.", path: "/pdf-tools/delete-pages", keywords: ["delete pdf pages"] });
export default function Layout({ children }: { children: React.ReactNode }) { return <>{children}<PdfSeoSection kind="delete" /></>; }
