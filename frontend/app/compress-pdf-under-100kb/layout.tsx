import type { Metadata } from "next";
import TargetCompressionLayout from "@/components/seo/TargetCompressionLayout";
import { getTargetCompressionContent } from "@/data/targetCompressionContent";
import { toolMetadata } from "@/lib/seo";
export const metadata: Metadata = (() => { const c = getTargetCompressionContent("/compress-pdf-under-100kb")!; return toolMetadata({ title: c.title, description: c.description, path: c.path }); })();
export default function Layout({ children }: { children: React.ReactNode }) { return <TargetCompressionLayout path="/compress-pdf-under-100kb">{children}</TargetCompressionLayout>; }
