import type { Metadata } from "next"; import { toolMetadata } from "@/lib/seo";
export const metadata: Metadata = toolMetadata({ title: "Rotate PDF Pages Online | ZipDrop", description: "Rotate selected PDF pages without rasterizing the document.", path: "/conversion/pdf-tools/rotate", keywords: ["rotate pdf pages"] });
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
