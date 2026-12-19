import type { Metadata } from "next";
import { SITE_URL, OG_IMAGE } from "@/lib/site";

export function editorLandingMetadata(title: string, description: string, path: string): Metadata {
  return {
    title: { absolute: title }, description, alternates: { canonical: SITE_URL + path },
    openGraph: { title, description, url: SITE_URL + path, siteName: "ZipDrop", type: "website", images: [OG_IMAGE] },
    twitter: { card: "summary_large_image", title, description, images: [OG_IMAGE] },
  };
}
