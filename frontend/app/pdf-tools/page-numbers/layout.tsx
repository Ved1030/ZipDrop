import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";
import PdfSeoSection from "@/components/pdf/PdfSeoSection";
export const metadata: Metadata = toolMetadata({ title: "Add Page Numbers to PDF", description: "Add page numbers to selected PDF pages with custom position, format, colour, size, margin and starting number controls in the preview.", path: "/pdf-tools/page-numbers", keywords: ["add page numbers pdf"] });
export default function Layout({ children }: { children: React.ReactNode }) { return <>{children}<PdfSeoSection kind="numbers" /></>; }
