import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";
export const metadata: Metadata = toolMetadata({ title: "Free Online Utility Tools | ZipDrop", description: "Generate QR codes, calculate hashes, encode data and access useful everyday utilities in your browser.", path: "/utility-tools", keywords: ["online utility tools", "qr code generator", "file hash generator"] });
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
