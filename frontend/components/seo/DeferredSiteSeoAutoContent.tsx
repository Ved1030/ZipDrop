"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";

// Keep the tool SEO registry out of the shared homepage bundle. The content
// remains server-rendered on routes where this component is displayed.
const SiteSeoAutoContent = dynamic(() => import("./SiteSeoAutoContent"));
const excluded = ["/", "/editor", "/blog", "/about", "/contact", "/privacy", "/privacy-policy", "/terms", "/compression/create-zip", "/compression/extract-zip"];

export default function DeferredSiteSeoAutoContent() {
  const pathname = usePathname() || "/";
  if (excluded.some(path => pathname === path || pathname.startsWith(`${path}/`))) return null;
  return <SiteSeoAutoContent />;
}
