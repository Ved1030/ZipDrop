import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";
import PdfSeoSection from "@/components/pdf/PdfSeoSection";
export const metadata: Metadata = toolMetadata({ title: "Rotate PDF Pages Online", description: "Rotate individual or all PDF pages by 90 degrees, review the result and download the corrected PDF in your browser without changing page content.", path: "/pdf-tools/rotate", keywords: ["rotate pdf"] });
export default function Layout({ children }: { children: React.ReactNode }) { return <>{children}<PdfSeoSection kind="rotate" /></>; }
