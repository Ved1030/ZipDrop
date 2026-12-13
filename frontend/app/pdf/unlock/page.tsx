import type { Metadata } from "next";
import PdfSecurityTool from "@/components/tool/PdfSecurityTool";
import PdfSeoSection from "@/components/pdf/PdfSeoSection";
import { toolMetadata } from "@/lib/seo";
export const metadata: Metadata = toolMetadata({ title: "Unlock PDF with Its Password", description: "Remove the password from a PDF you own or have the password for, or change permitted document restrictions in your browser.", path: "/pdf/unlock", keywords: ["unlock pdf", "remove pdf password"] });
export default function Page() { return <><PdfSecurityTool action="unlock" /><PdfSeoSection kind="unlock" /></>; }
