import type { Metadata } from "next";
import { notFound } from "next/navigation";
import BlogArticle from "@/components/BlogArticle";
import GuideArticleBody from "@/components/GuideArticleBody";
import { blogMetadata } from "@/components/BlogArticleShared";
import { ALL_GUIDE_ARTICLES, getGuideArticle } from "@/data/guideArticles";

export function generateStaticParams() {
  return ALL_GUIDE_ARTICLES.map((article) => ({ slug: article.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const article = getGuideArticle(slug);
  return article ? blogMetadata(article) : {};
}

export default async function GuideArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const article = getGuideArticle(slug);
  if (!article) notFound();

  return (
    <BlogArticle
      meta={article}
      h1={article.title.replace(/\s*\|\s*ZipDrop\s*$/i, "")}
      intro={article.intro}
      related={article.related}
    >
      <GuideArticleBody slug={article.slug} />
    </BlogArticle>
  );
}
