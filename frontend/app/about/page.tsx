import type { Metadata } from "next";
import Link from "next/link";
import { Archive, ArrowRight, Check, CloudUpload, Edit3, FileImage, FileText, FileType, PenTool, RefreshCw, Share2, ShieldCheck, Type, Wrench } from "lucide-react";
import PublicPage from "@/components/public/PublicPage";
import { CONTACT_EMAIL, SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: "About ZipDrop – Simple File Tools for Everyday Work",
  description: "Learn how ZipDrop brings file sharing, document editing, PDF tools, image editing, conversion, compression and everyday utilities together in one browser-based platform.",
  alternates: { canonical: `${SITE_URL}/about` },
  openGraph: { title: "About ZipDrop – Simple File Tools", description: "A browser-based platform for sharing files and completing everyday file tasks.", url: `${SITE_URL}/about`, siteName: "ZipDrop", type: "website", images: ["/og-image.png"] },
};

const structuredData = {
  "@context": "https://schema.org", "@type": "AboutPage", name: "About ZipDrop",
  description: "ZipDrop is an independent browser-based file-sharing and file utility platform.", url: `${SITE_URL}/about`,
  mainEntity: { "@type": "Organization", name: "ZipDrop", url: SITE_URL, logo: `${SITE_URL}/zipdrop-logo.png`, email: CONTACT_EMAIL, contactPoint: { "@type": "ContactPoint", contactType: "customer support", email: CONTACT_EMAIL, availableLanguage: "English" } },
};

const OFFERINGS = [
  { Icon: Share2, name: "File Sharing", description: "Share files between devices with a simple four-character code.", href: "/#share-receive", color: "#078C91", featured: false },
  { Icon: FileText, name: "PDF Tools", description: "Merge, split, organize, convert and work with PDF documents.", href: "/pdf-tools", color: "#E45B55", featured: false },
  { Icon: FileType, name: "Document Tools", description: "Convert and edit supported Word, Excel and PowerPoint files.", href: "/document-tools", color: "#3189D5", featured: false },
  { Icon: FileImage, name: "Image Tools", description: "Crop, resize, convert, enhance and remove image backgrounds.", href: "/image-tools", color: "#9152D4", featured: false },
  { Icon: Archive, name: "Compression Tools", description: "Reduce PDF, image and archive sizes in your browser.", href: "/compression", color: "#E58A35", featured: false },
  { Icon: RefreshCw, name: "Conversion Tools", description: "Move between popular document, spreadsheet and image formats.", href: "/conversion", color: "#078C91", featured: false },
  { Icon: Type, name: "Text Tools", description: "Format, compare, encode and work with text quickly.", href: "/text-tools", color: "#368BD2", featured: false },
  { Icon: Wrench, name: "Utility Tools", description: "Generate QR codes, calculate hashes and handle useful everyday tasks.", href: "/utility-tools", color: "#8054C8", featured: false },
  { Icon: PenTool, name: "Online Editor", description: "Edit supported documents directly in the browser.", href: "/editor", color: "#22A765", featured: true },
] as const;
const MISSION_VISUAL = [
  { Icon: CloudUpload, label: "Share", color: "#078C91" }, { Icon: FileText, label: "Convert", color: "#3189D5" },
  { Icon: Edit3, label: "Edit", color: "#8054C8" }, { Icon: RefreshCw, label: "Manage", color: "#E58A35" },
] as const;
const BENEFITS = ["No account or app installation required.", "Works in a modern browser on phones, tablets and computers.", "Convenient sharing with a short four-character code.", "A growing collection of practical file tools in one place."] as const;

export default function AboutPage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
      <PublicPage title="About ZipDrop" subtitle="Your all-in-one platform for everyday file tasks." description="ZipDrop brings file sharing, document editing, PDF tools, image editing, conversion, compression and everyday utilities together in one free, browser-based platform." icon="sparkles" hideIcon className="zd-about-page">
        <section className="zd-about-section zd-about-mission">
          <div className="zd-about-copy"><p className="zd-about-kicker">Our mission</p><h2>Make everyday digital tasks feel simple.</h2><p>We believe everyday digital tasks should feel simple, accessible and convenient. ZipDrop brings useful file tools together in one calm workspace, without an account or a complicated setup.</p></div>
          <div className="zd-about-mission-visual" aria-label="ZipDrop tools for sharing, converting, editing and managing files">{MISSION_VISUAL.map(({ Icon, label, color }) => <div className="zd-about-mission-item" key={label}><span style={{ color }}><Icon size={22} strokeWidth={1.9} aria-hidden="true" /></span><strong>{label}</strong></div>)}</div>
        </section>

        <section className="zd-about-section"><div className="zd-about-section-heading"><p className="zd-about-kicker">One calm workspace</p><h2>What ZipDrop offers</h2><p>Practical tools for moving, transforming and managing the files you use every day.</p></div><div className="zd-about-offerings">{OFFERINGS.map(({ Icon, name, description, href, color, featured }) => <Link className={`zd-about-offer${featured ? " featured" : ""}`} href={href} key={name}><span className="zd-about-offer-icon" style={{ color }}><Icon size={22} strokeWidth={1.9} aria-hidden="true" /></span><span><strong>{name}</strong><small>{description}</small></span><ArrowRight className="zd-about-offer-arrow" size={17} aria-hidden="true" /></Link>)}</div></section>

        <section className="zd-about-section"><div className="zd-about-section-heading"><p className="zd-about-kicker">Simple, size-aware sharing</p><h2>How file sharing works</h2><p>ZipDrop chooses the transfer path based on the combined size of the selected files.</p></div><div className="zd-about-transfer-grid"><article><CloudUpload size={25} strokeWidth={1.8} aria-hidden="true" /><p className="zd-about-transfer-label">Up to 1 GB</p><h3>Temporary encrypted storage</h3><p>Files use temporary encrypted server storage and expire automatically after 15 minutes, along with their share records.</p></article><article><Share2 size={25} strokeWidth={1.8} aria-hidden="true" /><p className="zd-about-transfer-label">Above 1 GB</p><h3>Direct browser-to-browser transfer</h3><p>Files transfer directly between the sender&apos;s and receiver&apos;s browsers while the sender remains connected.</p></article></div></section>

        <section className="zd-about-section zd-about-security"><ShieldCheck size={28} strokeWidth={1.7} aria-hidden="true" /><div><p className="zd-about-kicker">Privacy and security</p><h2>Clear protections, honestly described.</h2><p>Connections use HTTPS. Server-stored shares use server-managed AES-256-GCM encryption and are automatically removed with their share records after expiry. Temporary processing files are cleaned up after the requested tool completes.</p><p>ZipDrop does not claim end-to-end encryption: server-managed shares are processed by the service so the requested download or conversion can happen.</p><Link href="/privacy" className="zd-about-inline-link">Read the Privacy Policy <ArrowRight size={15} aria-hidden="true" /></Link></div></section>

        <section className="zd-about-section zd-about-why"><div className="zd-about-section-heading"><p className="zd-about-kicker">Why choose ZipDrop?</p><h2>Useful tools, without the extra steps.</h2></div><div className="zd-about-benefits">{BENEFITS.map((benefit) => <p key={benefit}><Check size={18} strokeWidth={2.4} aria-hidden="true" />{benefit}</p>)}</div></section>

        <section className="zd-about-cta"><h2>Everything you need to work with files, in one place.</h2><div><Link href="/conversion" className="zd-public-button">Explore All Tools <ArrowRight size={17} aria-hidden="true" /></Link><Link href="/#share-receive" className="zd-public-button secondary">Share a File</Link></div></section>
      </PublicPage>
    </>
  );
}
