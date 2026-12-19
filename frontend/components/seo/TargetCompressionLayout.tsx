import type { ReactNode } from "react";
import TargetCompressionInformation from "@/components/seo/TargetCompressionInformation";

export default function TargetCompressionLayout({ path, children }: { path: string; children: ReactNode }) {
  return <>{children}<TargetCompressionInformation path={path} /></>;
}
