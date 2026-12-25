import type { Metadata } from "next";
import { CONVERSION_CONTENT } from "@/data/conversionContent";
import { SITE_URL, OG_IMAGE } from "@/lib/site";
import { getGoogleWorkspaceContent } from "@/data/googleWorkspaceContent";

export function conversionMetadata(slug: string): Metadata {
 const c = CONVERSION_CONTENT[slug], url = SITE_URL + "/conversion/" + slug;
 const description = getGoogleWorkspaceContent("/conversion/" + slug)?.meta ?? c.meta;
 const title = `${c.title.replace(/\s*\|\s*ZipDrop\s*$/i, "").trim()} | ZipDrop`;
 return { title: { absolute: title }, description, alternates: { canonical: url },
  openGraph: { title: c.title, description, url, siteName: "ZipDrop", type: "website", images: [OG_IMAGE] },
  twitter: { card: "summary_large_image", title: c.title, description, images: [OG_IMAGE] },
 };
}
