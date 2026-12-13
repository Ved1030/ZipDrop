import type { Metadata } from "next";
import PdfSecurityTool from "@/components/tool/PdfSecurityTool";
import PdfSeoSection from "@/components/pdf/PdfSeoSection";
import { toolMetadata } from "@/lib/seo";
export const metadata: Metadata = toolMetadata({ title: "Protect PDF with a Password", description: "Add a PDF opening password or control printing, copying and editing permissions in your browser with clear settings before downloading the new file.", path: "/pdf/protect", keywords: ["protect pdf", "password protect pdf"] });
export default function Page() { return <><PdfSecurityTool action="protect" /><PdfSeoSection kind="protect" /></>; }
