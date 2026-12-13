import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";
import PdfSeoSection from "@/components/pdf/PdfSeoSection";
export const metadata: Metadata = toolMetadata({ title: "Add Watermark to PDF Online", description: "Add repeated diagonal text to selected PDF pages with controls for opacity, angle, spacing, font size and colour before download.", path: "/pdf-tools/watermark", keywords: ["watermark pdf"] });
export default function Layout({ children }: { children: React.ReactNode }) { return <>{children}<PdfSeoSection kind="watermark" /></>; }
