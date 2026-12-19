"use client";

import { usePathname } from "next/navigation";
import ToolSeoContent from "@/components/seo/ToolSeoContent";
import { isConversionToolPath } from "@/data/conversionRoutes";
import { isPdfToolPath } from "@/data/pdfToolRoutes";
import { isMediaToolPath } from "@/data/mediaToolRoutes";
import { isTextUtilityToolPath } from "@/data/textUtilityToolContent";
import { isTargetCompressionToolPath } from "@/data/targetCompressionContent";
import { getToolSeoContent } from "@/data/toolSeoContent";

export default function SiteSeoAutoContent() {
  const pathname = usePathname() || "/";
  const excluded = ["/", "/editor", "/blog", "/about", "/contact", "/privacy", "/privacy-policy", "/terms", "/compression/create-zip", "/compression/extract-zip"];

  if (excluded.some((path) => pathname === path || pathname.startsWith(`${path}/`))) {
    return null;
  }

  // Scoped converter and PDF layouts own their visible content and canonical schema.
  if (isConversionToolPath(pathname) || isPdfToolPath(pathname) || isMediaToolPath(pathname) || isTextUtilityToolPath(pathname) || isTargetCompressionToolPath(pathname)) return null;

  const content = getToolSeoContent(pathname);
  if (!content) return null;

  return <ToolSeoContent content={content} />;
}
