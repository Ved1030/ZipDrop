import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";
import { CATEGORY_CONTENT } from "@/data/categoryContent";

export function categoryMetadata(id: string): Metadata {
  const content = CATEGORY_CONTENT[id];
  const base = toolMetadata({ title: content.title, description: content.meta, path: content.path });
  const title = content.title + " | ZipDrop";
  return { ...base, title: { absolute: title },
    openGraph: { ...base.openGraph, title }, twitter: { ...base.twitter, title } };
}
