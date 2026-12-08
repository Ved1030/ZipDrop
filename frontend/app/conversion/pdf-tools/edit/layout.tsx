import type { Metadata } from "next"; import { toolMetadata } from "@/lib/seo";
export const metadata: Metadata = toolMetadata({ title: "Edit PDF Online | ZipDrop", description: "Convert a PDF to editable DOCX and continue in ZipDrop Online Editor.", path: "/conversion/pdf-tools/edit", keywords: ["edit pdf online"] });
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
