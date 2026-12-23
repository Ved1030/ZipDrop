import type { Metadata } from "next";
import { CONVERSION_CONTENT } from "@/data/conversionContent";
import { SITE_URL, OG_IMAGE } from "@/lib/site";
import { getGoogleWorkspaceContent } from "@/data/googleWorkspaceContent";

export function conversionMetadata(slug: string): Metadata {
 const c = CONVERSION_CONTENT[slug], url = SITE_URL + "/conversion/" + slug;
 const description = getGoogleWorkspaceContent("/conversion/" + slug)?.meta ?? c.meta;
 return { title: { absolute: c.title }, description, alternates: { canonical: url },
  openGraph: { title: c.title, description, url, siteName: "ZipDrop", type: "website", images: [OG_IMAGE] },
  twitter: { card: "summary_large_image", title: c.title, description, images: [OG_IMAGE] },
 };
}
