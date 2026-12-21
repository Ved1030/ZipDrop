import type { Metadata } from "next";
import { MEDIA_TOOL_CONTENT } from "@/data/mediaToolContent";
import { SITE_URL, OG_IMAGE } from "@/lib/site";

export function mediaToolMetadata(path: string): Metadata {
 const c = MEDIA_TOOL_CONTENT[path], url = SITE_URL + path;
 const title = `${c.title.replace(/\s*\|\s*ZipDrop\s*$/i, "").trim()} | ZipDrop`;
 return { title: { absolute: title }, description: c.meta, alternates: { canonical: url },
  openGraph: { title: c.title, description: c.meta, url, siteName: "ZipDrop", type: "website", images: [OG_IMAGE] },
  twitter: { card: "summary_large_image", title: c.title, description: c.meta, images: [OG_IMAGE] },
 };
}
