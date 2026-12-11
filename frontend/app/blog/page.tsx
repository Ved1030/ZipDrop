import type { Metadata } from "next";
import { BLOG_POSTS } from "@/data/blogPosts";
import GuidesIndex from "@/components/GuidesIndex";
import { SITE_URL } from "@/lib/site";
import { toolMetadata } from "@/lib/seo";

export const metadata: Metadata = toolMetadata({
  title: "ZipDrop Guides & Resources – File Sharing, PDF & Image Help",
  description:
    "Practical ZipDrop guides for sharing files, converting documents, editing images, managing PDFs and creating ZIP archives.",
  path: "/blog",
  keywords: [
    "file sharing guides",
    "how to transfer files",
    "pdf tools guide",
    "image editing guide",
    "zipdrop resources",
  ],
});

export default function BlogPage() {
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Blog",
        "@id": `${SITE_URL}/blog#guides`,
        name: "ZipDrop Guides & Resources",
        url: `${SITE_URL}/blog`,
        description:
          "Practical guides for sharing files, converting documents, compressing images, managing PDFs and working with ZIP archives online.",
        publisher: { "@type": "Organization", name: "ZipDrop", url: SITE_URL },
        blogPost: BLOG_POSTS.map((post) => ({
          "@type": "BlogPosting",
          headline: post.title,
          url: `${SITE_URL}/blog/${post.slug}`,
          ...(post.published ? { datePublished: post.published } : {}),
          ...(post.modified ? { dateModified: post.modified } : {}),
        })),
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${SITE_URL}/blog#breadcrumb`,
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
          { "@type": "ListItem", position: 2, name: "Guides & Resources", item: `${SITE_URL}/blog` },
        ],
      },
      {
        "@type": "ItemList",
        name: "ZipDrop guides",
        itemListElement: BLOG_POSTS.map((post, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: post.title,
          url: `${SITE_URL}/blog/${post.slug}`,
        })),
      },
    ],
  };

  return (
    <main className="zd-page-shell zd-blog-index" style={{ maxWidth: "1040px", margin: "0 auto" }}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
      <GuidesIndex />
    </main>
  );
}
