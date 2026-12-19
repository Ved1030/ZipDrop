import type { Metadata } from "next";
import { blogMetadata } from "@/components/BlogArticleShared";
import { getGuideArticle } from "@/data/guideArticles";

export function legacyBlogMetadata(slug: string): Metadata {
  const article = getGuideArticle(slug);
  return article ? blogMetadata(article) : {};
}
