import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";
export const metadata: Metadata = toolMetadata({ title: "Free Online Text Tools | ZipDrop", description: "Count, format, sort, compare and clean text privately in your browser with ZipDrop.", path: "/text-tools", keywords: ["online text tools", "text formatter", "word counter"] });
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
