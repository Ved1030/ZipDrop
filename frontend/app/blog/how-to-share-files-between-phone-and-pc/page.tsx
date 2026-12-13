import Link from "next/link";
import { SITE_URL } from "@/lib/site";
import { BlogPostingJsonLd } from "@/components/BlogArticleShared";

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "How to Share Files Between Phone and PC, No Cable | ZipDrop",
  description:
    "Step-by-step ways to move files between your phone and PC without a cable or app, including quick sharing with a ZipDrop code.",
  alternates: { canonical: `${SITE_URL}/blog/how-to-share-files-between-phone-and-pc` },
  openGraph: {
    title: "How to Share Files Between Phone and PC, No Cable | ZipDrop",
    description:
      "Step-by-step ways to move files between your phone and PC without a cable or app, including quick sharing with a ZipDrop code.",
    url: `${SITE_URL}/blog/how-to-share-files-between-phone-and-pc`,
    siteName: "ZipDrop",
    type: "article",
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: "How to Share Files Between Phone and PC" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "How to Share Files Between Phone and PC, No Cable | ZipDrop",
    description:
      "Step-by-step ways to move files between your phone and PC without a cable or app, including quick sharing with a ZipDrop code.",
    images: ["/og-image.png"],
  },
};

const FAQ = [
  { q: "Can I share files without a cable?", a: "Yes, browser-based and cloud methods need no cable." },
  { q: "Do I need an app for ZipDrop?", a: "No, ZipDrop runs in a browser." },
  { q: "How many files can I send?", a: "ZipDrop has no fixed file-count limit. Selections up to 1 GB combined use temporary server storage; larger selections use direct transfer while the sender remains connected." },
  { q: "Does it work on both Android and iPhone?", a: "ZipDrop runs in modern browsers on both." },
];

export default function Page() {
  const faqJsonLd = { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) };
  return (
    <main className="max-w-4xl mx-auto p-8">
      <BlogPostingJsonLd slug="how-to-share-files-between-phone-and-pc" title="How to Share Files Between Phone and PC, No Cable" description="Step-by-step ways to move files between your phone and PC without a cable or app, including quick sharing with a ZipDrop code." datePublished="2026-12-01" dateModified="2026-12-01" />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />
      <h1>How to Share Files Between Phone and PC, No Cable</h1>
      <p>Last updated: December 1, 2026</p>
      <p>
        You can move files between your phone and PC without a cable using cloud storage, messaging apps, or a browser-based code. This guide covers three methods and their trade-offs.
      </p>
      <h2>Method 1: USB cable</h2>
      <p>
        Connect the phone to the PC with a cable and copy files. Pros: works offline and handles large files. Cons: needs the right cable and drivers, and can be slow to set up.
      </p>
      <h2>Method 2: Cloud or app</h2>
      <p>
        Upload to a cloud service or send via a messaging app, then download on the PC. Pros: familiar and works anywhere. Cons: usually needs an account and extra steps.
      </p>
      <h2>Method 3: Browser-based code sharing with ZipDrop</h2>
      <p>
        ZipDrop needs no cable and no account. You upload on one device, get a code, and download on the other.
      </p>
      <ol>
        <li>Open ZipDrop on your phone.</li>
        <li>Upload your files.</li>
        <li>Get a short code.</li>
        <li>Open ZipDrop on your PC.</li>
        <li>Enter the code.</li>
        <li>Download the files.</li>
      </ol>
      <p>ZipDrop has no fixed file-count limit. Selections up to 1 GB combined use temporary server storage; larger selections use direct transfer while the sender remains connected.</p>
      <h2>Android tip</h2>
      <p>On Android, open ZipDrop in Chrome and allow file access when prompted so uploads work smoothly.</p>
      <h2>iPhone tip</h2>
      <p>On iPhone, use Safari and pick files from the Photos or Files app when uploading.</p>
      <h2>Frequently asked questions</h2>
      {FAQ.map((f) => (<div key={f.q}><h3>{f.q}</h3><p>{f.a}</p></div>))}
      <p>
        Explore <Link href="/blog/best-file-sharing-website">file sharing websites</Link> and{" "}
        <Link href="/blog/snapdrop-alternative">Snapdrop alternatives</Link>, plus{" "}
        <Link href="/conversion">conversion tools</Link>.
      </p>
      <div className="mt-10"><Link href="/" className="zd-blog-cta">Try ZipDrop Now</Link></div>
    </main>
  );
}
