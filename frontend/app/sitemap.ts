import type { MetadataRoute } from "next";
import { canonicalUrl } from "@/lib/site";
import { BLOG_POSTS } from "@/data/blogPosts";

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  const paths = [
    "/",
    "/about",
    "/contact",
    "/privacy",
    "/privacy-policy",
    "/terms",
    "/conversion",
    "/compression",
    "/compression/compress-image",
    "/compression/compress-pdf",
    "/compression/jpg",
    "/compression/pdf",
    "/compression/png",
    "/compression/webp",
    "/editor",
    "/compress-pdf-under-100kb",
    "/pdf/merge",
    "/pdf/split",
    "/pdf/organize",
    "/image-tools/background-remover",
    "/blog",
    "/conversion/csv-to-excel",
    "/conversion/excel-to-csv",
    "/conversion/excel-to-pdf",
    "/conversion/html-to-pdf",
    "/conversion/images-to-pdf",
    "/conversion/jpg-to-pdf",
    "/conversion/jpg-to-png",
    "/conversion/jpg-to-webp",
    "/conversion/pdf-to-excel",
    "/conversion/pdf-to-html",
    "/conversion/pdf-to-jpg",
    "/conversion/pdf-to-pdfa",
    "/conversion/pdf-to-png",
    "/conversion/pdf-to-ppt",
    "/conversion/pdf-to-txt",
    "/conversion/pdf-to-word",
    "/conversion/png-to-jpg",
    "/conversion/png-to-pdf",
    "/conversion/png-to-webp",
    "/conversion/ppt-to-pdf",
    "/conversion/rtf-to-word",
    "/conversion/svg-to-png",
    "/conversion/txt-to-pdf",
    "/conversion/webp-to-jpg",
    "/conversion/word-to-html",
    "/conversion/word-to-pdf",
    "/conversion/word-to-txt",
  ];

  const pages: MetadataRoute.Sitemap = paths.map((p) => ({
    url: canonicalUrl(p),
    lastModified,
    changeFrequency: p === "/" ? "weekly" : "monthly",
    priority: p === "/" ? 1 : 0.7,
  }));

  const blogPages: MetadataRoute.Sitemap = BLOG_POSTS.map((post) => ({
    url: canonicalUrl(`/blog/${post.slug}`),
    lastModified: post.modified ? new Date(`${post.modified}T00:00:00.000Z`) : lastModified,
    changeFrequency: "monthly",
    priority: post.featured ? 0.8 : 0.7,
  }));

  return [...pages, ...blogPages];
}