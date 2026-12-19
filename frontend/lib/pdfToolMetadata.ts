import type { Metadata } from "next";
import { PDF_TOOL_CONTENT } from "@/data/pdfToolContent";
import { SITE_URL, OG_IMAGE } from "@/lib/site";

export function pdfToolMetadata(path: string): Metadata {
 const c = PDF_TOOL_CONTENT[path], url = SITE_URL + path;
 return { title: { absolute: c.title }, description: c.meta, alternates: { canonical: url },
  openGraph: { title: c.title, description: c.meta, url, siteName: "ZipDrop", type: "website", images: [OG_IMAGE] },
  twitter: { card: "summary_large_image", title: c.title, description: c.meta, images: [OG_IMAGE] },
 };
}
