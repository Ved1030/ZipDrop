import Link from "next/link";
import { SITE_URL } from "@/lib/site";
import { BlogPostingJsonLd } from "@/components/BlogArticleShared";

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "How to Transfer Files From iPhone to Windows",
  description:
    "Learn how to transfer files from iPhone to Windows quickly without cables or complicated software.",
  alternates: {
    canonical: `${SITE_URL}/blog/transfer-files-iphone-to-windows`,
  },
  openGraph: {
    title: "How to Transfer Files From iPhone to Windows",
    description: "Learn how to transfer files from iPhone to Windows quickly without cables or complicated software.",
    url: `${SITE_URL}/blog/transfer-files-iphone-to-windows`,
    siteName: "ZipDrop",
    type: "article",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "How to Transfer Files From iPhone to Windows",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "How to Transfer Files From iPhone to Windows",
    description: "Learn how to transfer files from iPhone to Windows quickly without cables or complicated software.",
    images: ["/og-image.png"],
  },
};

export default function Page() {
  return (
    <main className="max-w-4xl mx-auto p-8">
      <BlogPostingJsonLd slug="transfer-files-iphone-to-windows" title={"How to Transfer Files From iPhone to Windows"} description={"Learn how to transfer files from iPhone to Windows quickly without cables or complicated software."} />
      <h1>How to Transfer Files From iPhone to Windows</h1>

      <p>
        Sharing files between iPhone and Windows devices can be frustrating.
        Many methods require cables, software installation, or cloud accounts.
      </p>

      <h2>Common Challenges</h2>

      <ul>
        <li>Compatibility issues</li>
        <li>Multiple transfer steps</li>
        <li>Extra software requirements</li>
        <li>Slow workflows</li>
      </ul>

      <h2>Use ZipDrop Instead</h2>

      <p>
        ZipDrop enables file sharing between iPhone and Windows devices using a
        4-character code.
      </p>

      <ol>
        <li>Open ZipDrop on your iPhone.</li>
        <li>Upload your file.</li>
        <li>Receive a 4-character code.</li>
        <li>Open ZipDrop on your Windows PC.</li>
        <li>Enter the code.</li>
        <li>Download the file.</li>
      </ol>

      <h2>Benefits</h2>

      <ul>
        <li>No cables required</li>
        <li>No account creation</li>
        <li>Works across devices</li>
        <li>No fixed file-count limit per transfer</li>
      </ul>

      <p>
        ZipDrop provides a direct way to transfer files from iPhone to Windows
        through the browser.
      </p>
      <div className="mt-10">
  <Link
    href="/"
    className="zd-blog-cta"
  >
    Try ZipDrop Now
  </Link>
</div>
    </main>
  );
}