import type { Metadata } from "next"; import { toolMetadata } from "@/lib/seo";
export const metadata: Metadata = toolMetadata({ title: "Delete PDF Pages Online | ZipDrop", description: "Remove selected PDF pages while preserving the remaining content.", path: "/conversion/pdf-tools/delete-pages", keywords: ["delete pdf pages"] });
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
