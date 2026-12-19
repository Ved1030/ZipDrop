import type { Metadata } from "next";
import { CONVERSION_CONTENT } from "@/data/conversionContent";
import { SITE_URL, OG_IMAGE } from "@/lib/site";

export function conversionMetadata(slug: string): Metadata {
 const c = CONVERSION_CONTENT[slug], url = SITE_URL + "/conversion/" + slug;
 return { title: { absolute: c.title }, description: c.meta, alternates: { canonical: url },
  openGraph: { title: c.title, description: c.meta, url, siteName: "ZipDrop", type: "website", images: [OG_IMAGE] },
  twitter: { card: "summary_large_image", title: c.title, description: c.meta, images: [OG_IMAGE] },
 };
}
