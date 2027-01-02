"use client";

import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Archive,
  ArchiveRestore,
  ArrowLeftRight,
  FileCheck2,
  FileText,
  Image as ImageIcon,
} from "lucide-react";
import { SITE_URL } from "@/lib/site";
import { 
  blogMetadata, 
  Faq, 
  Note, 
  Table, 
  AuthorBox, 
  BLOG_AUTHOR,
  type BlogMeta,
  type FaqItem 
} from "./BlogArticleShared";
import styles from "./BlogArticle.module.css";
import { BLOG_POSTS } from "@/data/blogPosts";

export { blogMetadata, Faq, Note, Table, AuthorBox, BLOG_AUTHOR, type BlogMeta, type FaqItem };

function slugify(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

function formatDate(value: string): string {
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return value;
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

function getIntroText(intro: ReactNode): string {
  if (typeof intro === "string") return intro;
  if (Array.isArray(intro)) {
    return intro.filter(c => typeof c === "string").join("");
  }
  if (intro && typeof intro === "object" && "props" in intro) {
    const element = intro as React.ReactElement<{ children?: React.ReactNode }>;
    if (element.props?.children) {
      return getIntroText(element.props.children);
    }
  }
  return "";
}

const ARTICLE_ICONS = {
  share: ArrowLeftRight,
  convert: FileText,
  compress: Archive,
  pdf: FileCheck2,
  image: ImageIcon,
  zip: ArchiveRestore,
} as const;

const ARTICLE_ICON_STYLES = {
  share: { background: "var(--teal-light)", color: "var(--primary-teal)" },
  convert: { background: "var(--blue-light)", color: "#3189D5" },
  compress: { background: "var(--orange-light)", color: "var(--orange-highlight)" },
  pdf: { background: "#FCECEF", color: "#D45B67" },
  image: { background: "var(--purple-light)", color: "var(--purple-highlight)" },
  zip: { background: "var(--green-light)", color: "var(--green-highlight)" },
} as const;

type Props = {
  meta: BlogMeta;
  h1: string;
  intro: ReactNode;
  children: ReactNode;
  related: { href: string; label: string }[];
};

export default function BlogArticle({ meta, h1, intro, children, related }: Props) {
  const url = `${SITE_URL}/blog/${meta.slug}`;
  // Point each guide's CTA at the most relevant tool hub for its topic, so blog
  // posts link contextually to tools (not always the homepage). Explicit meta.cta wins.
  const CATEGORY_CTA: Record<string, { href: string; label: string }> = {
    "PDF Tools": { href: "/pdf-tools", label: "Open free PDF tools — no account needed" },
    "Image Tools": { href: "/image-tools", label: "Open free image tools — no account needed" },
    "File Conversion": { href: "/conversion", label: "Open the free file converter — no account needed" },
    "Compression": { href: "/compression", label: "Compress files free — no account needed" },
    "Document Tools": { href: "/document-tools", label: "Open free document tools — no account needed" },
  };
  const cta = meta.cta ?? (meta.category ? CATEGORY_CTA[meta.category] : undefined) ?? {
    href: "/#share-receive",
    label: "Try ZipDrop free — no account needed",
  };
  const [activeTocId, setActiveTocId] = useState<string>("");
  const [readingTime, setReadingTime] = useState<number>(0);
  const [isClient, setIsClient] = useState(false);
  const readingMinutes = meta.readingTime ?? readingTime;

  // Ensure every article links out to a few sibling guides so posts are not
  // internal-linking islands. Prefer same-category guides, then fill from the rest.
  const relatedLinks = (() => {
    const links = [...related];
    const seen = new Set<string>([`/blog/${meta.slug}`, ...links.map((l) => l.href)]);
    const add = (post: { slug: string; title: string }) => {
      const href = `/blog/${post.slug}`;
      if (seen.has(href)) return;
      seen.add(href);
      links.push({ href, label: post.title.replace(/\s*\|\s*ZipDrop\s*$/i, "").trim() });
    };
    const sameCategory = meta.category
      ? BLOG_POSTS.filter((p) => p.category === meta.category)
      : [];
    for (const post of sameCategory) { if (links.length >= 4) break; add(post); }
    for (const post of BLOG_POSTS) { if (links.length >= 4) break; add(post); }
    return links;
  })();

  // Build TOC items from meta.sections
  const tocItems = meta.sections.map((section) => ({
    id: slugify(section),
    text: section,
    level: 2,
  }));

  // Calculate reading time on client
  useEffect(() => {
    setIsClient(true);
    const introText = getIntroText(intro);
    const wordsPerMinute = 200;
    // Rough estimate: intro + sections * average words per section
    const estimatedWords = introText.trim().split(/\s+/).length + meta.sections.length * 80;
    setReadingTime(Math.ceil(estimatedWords / wordsPerMinute));
  }, [intro, meta.sections]);

  // IntersectionObserver for active TOC item
  useEffect(() => {
    if (!isClient) return;
    
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setActiveTocId(entry.target.id);
          }
        });
      },
      { rootMargin: "-100px 0px -80% 0px", threshold: 0 }
    );

    tocItems.forEach((item) => {
      const element = document.getElementById(item.id);
      if (element) observer.observe(element);
    });

    return () => observer.disconnect();
  }, [tocItems, isClient]);

  // Ensure headings in content have IDs matching TOC
  useEffect(() => {
    if (!isClient) return;
    tocItems.forEach((item) => {
      const headings = document.querySelectorAll(`h2, h3`);
      headings.forEach((heading) => {
        if (heading.textContent?.trim().toLowerCase() === item.text.toLowerCase()) {
          heading.id = item.id;
        }
      });
    });
  }, [tocItems, isClient]);

  const article = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: h1,
    description: meta.description,
    url,
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    datePublished: meta.published,
    dateModified: meta.modified,
    inLanguage: "en",
    articleSection: meta.category ?? meta.sections,
    keywords: meta.keywords?.join(", "),
    author: [
      { "@type": "Person", name: BLOG_AUTHOR.name, url: BLOG_AUTHOR.url },
      { "@type": "Person", name: BLOG_AUTHOR.secondAuthor },
    ],
    publisher: { "@type": "Organization", name: "ZipDrop", url: SITE_URL },
    image: `${SITE_URL}/og-image.png`,
    isPartOf: { "@type": "Blog", name: "ZipDrop Blog", url: `${SITE_URL}/blog` },
  };

  const breadcrumbs = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Blog", item: `${SITE_URL}/blog` },
      { "@type": "ListItem", position: 3, name: h1, item: url },
    ],
  };

  const faqPage = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: meta.faqs.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };

  return (
    <main className={styles.article}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(article) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbs) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqPage) }}
      />

      <article className={styles.content}>
        <Link className={styles.backLink} href="/blog">
          ← Back to guides
        </Link>
        <nav className="zd-article-breadcrumb" aria-label="Breadcrumb">
          <ol>
            <li>
              <Link href="/">Home</Link>
            </li>
            <li aria-hidden="true">›</li>
            <li>
              <Link href="/blog">Blog</Link>
            </li>
            <li aria-hidden="true">›</li>
            <li aria-current="page">{h1}</li>
          </ol>
        </nav>
        <header>
          {meta.icon && (() => {
            const Icon = ARTICLE_ICONS[meta.icon];
            return (
              <div className={styles.categoryIcon} style={ARTICLE_ICON_STYLES[meta.icon]} aria-hidden="true">
                <Icon size={24} strokeWidth={2} />
              </div>
            );
          })()}
          {meta.category && (
            <p className={styles.category}>{meta.category}</p>
          )}
          <h1>{h1}</h1>
          <p className={styles.meta}>
            <span className={styles.metaItem}>
              By {BLOG_AUTHOR.name} and {BLOG_AUTHOR.secondAuthor}
            </span>
            <span aria-hidden="true"> · </span>
            {meta.published && <time dateTime={meta.published} className={styles.metaItem}>
              Published {formatDate(meta.published)}
            </time>}
            {meta.modified && meta.modified !== meta.published && (
              <>
                <span aria-hidden="true"> · </span>
                <time dateTime={meta.modified} className={styles.metaItem}>
                  Updated {formatDate(meta.modified)}
                </time>
              </>
            )}
            {readingMinutes > 0 && (
              <>
                <span aria-hidden="true"> · </span>
                <span className={styles.metaItem}>
                  {readingMinutes} min read
                </span>
              </>
            )}
          </p>
        </header>

        <p className={styles.lede}>{intro}</p>

        <div id="article-content">{children}</div>

        {meta.faqs.length > 0 && (
          <>
            <h2 id="faq">Frequently asked questions</h2>
            <Faq items={meta.faqs} />
          </>
        )}

        <AuthorBox />

        <Link className={`zd-blog-cta ${styles.cta}`} href={cta.href}>
          {cta.label}
        </Link>

        {relatedLinks.length > 0 && (
          <>
            <h2 id="related">Related reading</h2>
            <div className={styles.relatedGrid}>
              {relatedLinks.map((r) => (
                <a key={r.href} className={styles.relatedCard} href={r.href}>
                  <span className={styles.relatedCardLabel}>Guide</span>
                  <span className="zd-blog-link">
                    {r.label}
                  </span>
                </a>
              ))}
            </div>
          </>
        )}
      </article>

      <aside className={styles.sidebar} aria-label="Article sidebar">
        {tocItems.length > 0 && (
          <nav className={styles.sidebarToc} aria-label="Table of contents">
            <h3>On this page</h3>
            <ul>
              {tocItems.map((item) => (
                <li key={item.id}>
                  <a
                    href={`#${item.id}`}
                    className={activeTocId === item.id ? "active" : ""}
                  >
                    {item.text}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}

        <div className={styles.sidebarCta}>
          <h3>Continue with ZipDrop</h3>
          <p>
            Free browser tools for sharing files, editing documents and working with PDFs and images. No account required.
          </p>
          <Link className="zd-blog-cta" href={cta.href} style={{ display: "inline-block" }}>
            Open ZipDrop
          </Link>
        </div>

        {relatedLinks.length > 0 && (
          <div className={styles.sidebarRelated}>
            <h3>Related articles</h3>
            <ul>
              {relatedLinks.slice(0, 3).map((r) => (
                <li key={r.href}>
                  <a href={r.href}>
                    <p className={styles.sidebarRelatedTitle}>{r.label}</p>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </aside>
    </main>
  );
}
