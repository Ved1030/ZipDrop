
import type { MetadataRoute } from "next";
import { canonicalUrl } from "@/lib/site";
import { BLOG_POSTS } from "@/data/blogPosts";
import { textRoot, textTools } from "@/config/textTools";
import { utilityRoot, utilityTools } from "@/config/utilityTools";

export default function sitemap(): MetadataRoute.Sitemap {
  // Public website pages
  const mainPaths = [
    "/",
    "/about",
    "/contact",
    "/help",
    "/feedback",
    "/privacy-policy",
    "/terms",
    "/blog",
    "/editor",
    "/pdf-editor",
    "/word-editor",
    "/zipdrop-live",
    "/pdf-tools",
    "/document-tools",
    "/image-tools",
  ];

  // Tool category pages
  const categoryPaths = [
    "/conversion",
    "/compression",
  ];

  // Compression tools
  const compressionPaths = [
    "/compression/compress-image",
    "/compression/jpg",
    "/compression/pdf",
    "/compression/png",
    "/compression/webp",
    "/compression/create-zip",
    "/compression/extract-zip",
    "/compress-pdf-under-100kb",
    "/compress-pdf-under-50kb",
    "/compress-pdf-under-200kb",
    "/compress-pdf-under-500kb",
    "/compress-image-to-50kb",
    "/compress-image-to-100kb",
    "/compress-image-to-200kb",
  ];

  // PDF tools
  const pdfPaths = [
    "/pdf/merge",
    "/pdf/unlock",
    "/pdf/protect",
    "/pdf/split",
    "/pdf/organize",
    "/pdf-tools/delete-pages",
    "/pdf-tools/extract",
    "/pdf-tools/rotate",
    "/pdf-tools/page-numbers",
    "/pdf-tools/watermark",
    "/pdf-tools/edit",
  ];

  // Image tools
  const imagePaths = [
    "/image-tools/teeth-whitening",
    "/image-tools/add-text",
    "/image-tools/background-remover",
    "/image-tools/editor",
    "/image-tools/crop",
    "/image-tools/resize",
  ];

  // File conversion tools
  const conversionPaths = [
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

  // Combine all public routes
  const paths = [
    ...mainPaths,
    ...categoryPaths,
    textRoot,
    ...textTools.map((tool) => tool.href),
    utilityRoot,
    ...utilityTools.map((tool) => tool.href),
    ...compressionPaths,
    ...pdfPaths,
    ...imagePaths,
    ...conversionPaths,
  ];

  // Generate public page sitemap entries
  const pages: MetadataRoute.Sitemap = paths.map((path) => ({
    url: canonicalUrl(path),
  }));

  // Automatically generate sitemap entries for all blog articles
  const blogPages: MetadataRoute.Sitemap = BLOG_POSTS.map((post) => {
    const entry: MetadataRoute.Sitemap[number] = {
      url: canonicalUrl(`/blog/${post.slug}`),
    };

    // Use the actual article modification date when available
    if (post.modified) {
      const modifiedDate = new Date(
        `${post.modified}T00:00:00.000Z`
      );

      if (!Number.isNaN(modifiedDate.getTime())) {
        entry.lastModified = modifiedDate;
      }
    }

    return entry;
  });

  // Prevent duplicate sitemap URLs
  const uniquePages = new Map<
    string,
    MetadataRoute.Sitemap[number]
  >();

  for (const page of [...pages, ...blogPages]) {
    uniquePages.set(page.url, page);
  }

  return Array.from(uniquePages.values());
}
