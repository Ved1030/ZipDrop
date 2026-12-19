import { notFound } from "next/navigation";
import BlogArticle from "@/components/BlogArticle";
import GuideArticleBody from "@/components/GuideArticleBody";
import { getGuideArticle } from "@/data/guideArticles";

export default function LegacyBlogArticlePage({ slug }: { slug: string }) {
  const article = getGuideArticle(slug);
  if (!article) notFound();
  return <BlogArticle meta={article} h1={article.title.replace(/\s*\|\s*ZipDrop\s*$/i, "")} intro={article.intro} related={article.related}>
    <GuideArticleBody slug={article.slug} />
  </BlogArticle>;
}
