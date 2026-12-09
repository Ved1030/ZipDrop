import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";
export const metadata: Metadata = toolMetadata({ title: "PDF Tools Online – Merge, Convert & Edit", description: "Merge, split, organize, protect, convert and edit PDF files online with ZipDrop. Use browser-based tools without an account.", path: "/pdf-tools", keywords: ["online pdf tools", "free pdf tools"] });
export default function Layout({ children }: { children: React.ReactNode }) { return children; }
