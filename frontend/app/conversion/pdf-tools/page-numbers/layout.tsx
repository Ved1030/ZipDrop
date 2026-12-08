import type { Metadata } from "next"; import { toolMetadata } from "@/lib/seo";
export const metadata: Metadata = toolMetadata({ title: "Add Page Numbers to PDF | ZipDrop", description: "Add customizable page numbers to PDF pages.", path: "/conversion/pdf-tools/page-numbers", keywords: ["add page numbers pdf"] });
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
