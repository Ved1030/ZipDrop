import type { Metadata } from "next";
import Link from "next/link";
import { BLOG_CATEGORIES, BLOG_POSTS, type BlogCategory } from "@/data/blogPosts";
import { SITE_URL } from "@/lib/site";
import { toolMetadata } from "@/lib/seo";

export const metadata: Metadata = toolMetadata({
  title: "ZipDrop Blog – File Sharing, PDF & Image Guides",
  description:
    "Practical guides to sharing files without an account, transferring files between devices, editing PDFs, converting images and compressing documents.",
  path: "/blog",
  keywords: [
    "file sharing guides",
    "how to transfer files",
    "pdf tools guide",
    "image conversion guide",
    "zipdrop blog",
  ],
});

const postsByCategory = BLOG_CATEGORIES.map((category) => ({
  category,
  posts: BLOG_POSTS.filter((post) => post.category === category).sort((a, b) => {
    if (Boolean(a.featured) !== Boolean(b.featured)) return a.featured ? -1 : 1;
    return a.title.localeCompare(b.title);
  }),
})).filter((group) => group.posts.length > 0);

function categoryId(category: BlogCategory) {
  return category.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

export default function BlogPage() {
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Blog",
        "@id": `${SITE_URL}/blog#blog`,
        name: "ZipDrop Blog",
        url: `${SITE_URL}/blog`,
        description:
          "Guides, comparisons, and tips for sharing files, converting documents, compressing images, and managing your files online with ZipDrop.",
        publisher: { "@type": "Organization", name: "ZipDrop", url: SITE_URL },
        blogPost: BLOG_POSTS.map((post) => ({
          "@type": "BlogPosting",
          headline: post.title,
          url: `${SITE_URL}/blog/${post.slug}`,
          ...(post.modified ? { dateModified: post.modified } : {}),
        })),
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${SITE_URL}/blog#breadcrumb`,
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
          { "@type": "ListItem", position: 2, name: "Blog", item: `${SITE_URL}/blog` },
        ],
      },
      {
        "@type": "ItemList",
        name: "ZipDrop Blog articles",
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
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />

      <header style={{ marginBottom: "36px", textAlign: "center" }}>
        <h1
          style={{
            fontSize: "clamp(30px, 4vw, 42px)",
            fontWeight: 700,
            lineHeight: 1.1,
            letterSpacing: "-0.02em",
            color: "var(--text-primary)",
            marginBottom: "16px",
          }}
        >
          ZipDrop Blog
        </h1>
        <p
          style={{
            fontSize: "clamp(16px, 2vw, 18px)",
            color: "var(--text-secondary)",
            lineHeight: 1.7,
            maxWidth: "680px",
            margin: "0 auto",
          }}
        >
          Clear, practical guides for sharing files, moving them between devices,
          editing documents and working with PDFs and images in the browser.
        </p>
      </header>

      <nav aria-label="Blog categories" className="zd-blog-category-nav">
        {postsByCategory.map(({ category, posts }) => (
          <a key={category} href={`#${categoryId(category)}`}>
            {category} <span aria-hidden="true">({posts.length})</span>
          </a>
        ))}
      </nav>

      {postsByCategory.map(({ category, posts }) => (
        <section
          key={category}
          id={categoryId(category)}
          aria-labelledby={`${categoryId(category)}-heading`}
          style={{ marginTop: "40px" }}
        >
          <div className="zd-blog-section-head">
            <h2 id={`${categoryId(category)}-heading`}>{category}</h2>
            <p>
              {posts.length} {posts.length === 1 ? "guide" : "guides"}
            </p>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 290px), 1fr))",
              gap: "20px",
            }}
          >
            {posts.map((post) => (
              <Link key={post.slug} href={`/blog/${post.slug}`} className="zd-blog-card">
                <span className="zd-blog-card-badge">{post.category}</span>
                <h3 className="zd-blog-card-title">{post.title}</h3>
                <p className="zd-blog-card-desc">{post.description}</p>
                <span className="zd-blog-card-meta">
                  {post.readingTime} min read
                  {post.modified ? ` · Updated ${post.modified}` : ""}
                </span>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </main>
  );
}