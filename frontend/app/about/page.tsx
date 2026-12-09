import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Cloud, FileArchive, FileImage, FileText, LockKeyhole, RefreshCw, ShieldCheck, Sparkles, Type, Wrench } from "lucide-react";
import PublicPage from "@/components/public/PublicPage";
import { CONTACT_EMAIL, SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: "About ZipDrop – Simple File Tools for Everyday Work",
  description: "Learn how ZipDrop makes file sharing, conversion, compression and everyday file tasks simpler in the browser.",
  alternates: { canonical: `${SITE_URL}/about` },
  openGraph: { title: "About ZipDrop – Simple File Tools", description: "A browser-based platform for sharing files and completing everyday file tasks.", url: `${SITE_URL}/about`, siteName: "ZipDrop", type: "website", images: ["/og-image.png"] },
};

const structuredData = {
  "@context": "https://schema.org", "@type": "AboutPage", name: "About ZipDrop",
  description: "ZipDrop is an independent browser-based file-sharing and file utility platform.", url: `${SITE_URL}/about`,
  mainEntity: { "@type": "Organization", name: "ZipDrop", url: SITE_URL, logo: `${SITE_URL}/zipdrop-logo.png`, email: CONTACT_EMAIL, contactPoint: { "@type": "ContactPoint", contactType: "customer support", email: CONTACT_EMAIL, availableLanguage: "English" } },
};

const OFFERINGS = [
  [FileArchive, "File Sharing", "Share files between devices with a simple four-character code."],
  [FileText, "PDF Tools", "Merge, split, organize, convert and work with PDF documents."],
  [FileText, "Document Tools", "Convert and edit supported Word, Excel and PowerPoint files."],
  [FileImage, "Image Tools", "Crop, resize, convert, enhance and remove image backgrounds."],
  [FileArchive, "Compression Tools", "Reduce PDF, image and archive sizes in your browser."],
  [RefreshCw, "Conversion Tools", "Move between popular document, spreadsheet and image formats."],
  [Type, "Text Tools", "Format, compare, encode and work with text quickly."],
  [Wrench, "Utility Tools", "Generate QR codes, calculate hashes and handle useful everyday tasks."],
  [Sparkles, "Online Editor", "Edit supported documents directly in the browser."],
] as const;

export default function AboutPage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
      <PublicPage eyebrow="About ZipDrop" title="Making everyday file tasks simpler." description="ZipDrop is an all-in-one, browser-based file-sharing and file utility platform for the moments when you need to move, convert, organize or improve a file quickly." icon="sparkles">
        <section className="zd-public-card zd-public-section"><h2>Our mission</h2><p>We believe everyday digital tasks should feel simple, accessible and convenient. ZipDrop brings useful file tools together in one calm workspace, without an account or a complicated setup.</p></section>
        <section className="zd-public-section"><h2>What ZipDrop offers</h2><div className="zd-public-feature-grid">{OFFERINGS.map(([Icon, name, text]) => <article className="zd-public-feature" key={name}><Icon className="zd-public-feature-icon" size={20} strokeWidth={1.8} aria-hidden="true" /><div><h3>{name}</h3><p>{text}</p></div></article>)}</div></section>
        <section className="zd-public-grid zd-public-section">
          <article className="zd-public-card"><Cloud className="zd-public-feature-icon" size={23} aria-hidden="true" /><h2>How file sharing works</h2><p>ZipDrop chooses the transfer path based on the combined size of the selected files:</p><ul className="zd-public-list"><li><span><strong>Up to 1 GB:</strong> files use temporary encrypted server storage and expire automatically after 15 minutes.</span></li><li><span><strong>Above 1 GB:</strong> files transfer directly between the sender’s and receiver’s browsers while the sender remains connected.</span></li></ul></article>
          <article className="zd-public-card"><ShieldCheck className="zd-public-feature-icon" size={23} aria-hidden="true" /><h2>Privacy and security</h2><p>Connections use HTTPS. Server-stored shares use server-managed AES-256-GCM encryption and are automatically removed with their share records after expiry. Temporary processing files are cleaned up after the requested tool completes.</p><p style={{ marginTop: 12 }}>ZipDrop does not claim end-to-end encryption: server-managed shares are processed by the service so the requested download or conversion can happen.</p></article>
        </section>
        <section className="zd-public-card zd-public-section"><LockKeyhole className="zd-public-feature-icon" size={23} aria-hidden="true" /><h2>Why choose ZipDrop?</h2><ul className="zd-public-list"><li><span>No account or app installation required.</span></li><li><span>Works in a modern browser on phones, tablets and computers.</span></li><li><span>Convenient sharing with a short four-character code.</span></li><li><span>A growing collection of practical file tools in one place.</span></li></ul></section>
        <div className="zd-public-cta"><Link href="/conversion" className="zd-public-button">Explore all tools <ArrowRight size={17} aria-hidden="true" /></Link><Link href="/#share-receive" className="zd-public-button secondary">Share a file</Link></div>
      </PublicPage>
    </>
  );
}
