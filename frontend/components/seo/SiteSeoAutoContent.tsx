"use client";

import { usePathname } from "next/navigation";
import ToolSeoContent from "@/components/seo/ToolSeoContent";
import { getToolSeoContent } from "@/data/toolSeoContent";

export default function SiteSeoAutoContent() {
  const pathname = usePathname() || "/";
  const excluded = ["/", "/editor", "/blog", "/about", "/contact", "/privacy", "/privacy-policy", "/terms", "/compression/create-zip", "/compression/extract-zip"];

  if (excluded.some((path) => pathname === path || pathname.startsWith(`${path}/`))) {
    return null;
  }

  const content = getToolSeoContent(pathname);
  if (!content) return null;

  return <ToolSeoContent content={content} />;
}
