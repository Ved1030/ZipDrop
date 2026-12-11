"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Search, ArrowRight } from "lucide-react";
import { BLOG_CATEGORIES, BLOG_POSTS, type BlogCategory } from "@/data/blogPosts";

function categoryId(category: BlogCategory) {
  return category.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

export default function GuidesIndex() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<BlogCategory | "All guides">("All guides");
  const normalizedQuery = query.trim().toLowerCase();
  const filteredPosts = useMemo(
    () => BLOG_POSTS.filter((post) => {
      const matchesCategory = category === "All guides" || post.category === category;
      const haystack = `${post.title} ${post.description} ${post.category}`.toLowerCase();
      return matchesCategory && (!normalizedQuery || haystack.includes(normalizedQuery));
    }),
    [category, normalizedQuery],
  );

  return (
    <>
      <header style={{ marginBottom: "30px", textAlign: "center" }}>
        <h1
          style={{
            fontSize: "clamp(30px, 4vw, 42px)",
            fontWeight: 700,
            lineHeight: 1.1,
            letterSpacing: "-0.02em",
            color: "var(--text-primary)",
            marginBottom: "14px",
          }}
        >
          ZipDrop Guides &amp; Resources
        </h1>
        <p style={{ fontSize: "clamp(16px, 2vw, 18px)", color: "var(--text-secondary)", lineHeight: 1.7, maxWidth: "680px", margin: "0 auto" }}>
          Clear, practical guides for sharing files, converting documents, compressing images and managing everyday file tasks.
        </p>
      </header>

      <div className="zd-guides-controls">
        <label className="zd-guides-search">
          <Search size={18} aria-hidden="true" />
          <span className="sr-only">Search guides</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search guides"
          />
        </label>
        <div className="zd-guides-filter" aria-label="Filter guides by category" role="group">
          <button type="button" aria-pressed={category === "All guides"} className={category === "All guides" ? "active" : ""} onClick={() => setCategory("All guides")}>All guides</button>
          {BLOG_CATEGORIES.map((item) => (
            <button key={item} type="button" aria-pressed={category === item} className={category === item ? "active" : ""} onClick={() => setCategory(item)}>
              {item}
            </button>
          ))}
        </div>
      </div>

      <p className="zd-guides-count" aria-live="polite">
        {filteredPosts.length} {filteredPosts.length === 1 ? "guide" : "guides"}
        {normalizedQuery ? ` matching “${query.trim()}”` : ""}
      </p>

      {filteredPosts.length > 0 ? (
        <div className="zd-guides-grid">
          {filteredPosts.map((post) => (
            <Link key={post.slug} href={`/blog/${post.slug}`} className="zd-blog-card">
              <span className="zd-blog-card-badge">{post.category}</span>
              <h2 className="zd-blog-card-title">{post.title}</h2>
              <p className="zd-blog-card-desc">{post.description}</p>
              <span className="zd-blog-card-meta">{post.readingTime} min read <ArrowRight size={15} aria-hidden="true" /></span>
            </Link>
          ))}
        </div>
      ) : (
        <div className="zd-guides-empty">
          <h2>No guides found</h2>
          <p>Try a different search term or choose All guides.</p>
        </div>
      )}

      <div className="zd-guides-anchor-list" aria-hidden="true">
        {BLOG_CATEGORIES.map((item) => <span key={item} id={categoryId(item)} />)}
      </div>
    </>
  );
}
