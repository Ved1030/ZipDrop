import type { Metadata } from "next";
import Link from "next/link";
import { Archive, ArrowRight, Check, CloudUpload, Code2, Edit3, Clock3, Layers, LockKeyhole, Mail, MessageCircle, RefreshCw, ShieldCheck, UserRound } from "lucide-react";
import PublicPage from "@/components/public/PublicPage";
import AboutSuiteExplorer from "@/components/about/AboutSuiteExplorer";
import GoogleDriveIcon from "@/components/GoogleDriveIcon";
import { CONTACT_EMAIL, SITE_URL } from "@/lib/site";

const TITLE = "About ZipDrop – Free File Sharing and Online Tools";
const DESCRIPTION = "Discover ZipDrop, a free online platform for sharing files, editing PDFs and Word documents, converting files, compressing images and importing from Google Drive.";

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: `${SITE_URL}/about` },
  openGraph: { title: TITLE, description: DESCRIPTION, url: `${SITE_URL}/about`, siteName: "ZipDrop", type: "website", images: ["/og-image.png"] },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: ["/og-image.png"] },
};

const structuredData = { "@context": "https://schema.org", "@type": "AboutPage", name: "About ZipDrop", description: DESCRIPTION, url: `${SITE_URL}/about`, mainEntity: { "@type": "Organization", name: "ZipDrop", url: SITE_URL, logo: `${SITE_URL}/branding/zipdrop-icon-512.png`, email: CONTACT_EMAIL, contactPoint: { "@type": "ContactPoint", contactType: "customer support", email: CONTACT_EMAIL, availableLanguage: "English" } } };

const MISSION_VISUAL = [
  { Icon: CloudUpload, label: "Share", description: "Transfer files and text across devices.", color: "var(--primary-teal)" },
  { Icon: RefreshCw, label: "Convert", description: "Switch between supported file formats.", color: "#3189D5" },
  { Icon: Edit3, label: "Edit", description: "Edit documents, PDFs and images online.", color: "#8054C8" },
  { Icon: Archive, label: "Manage", description: "Compress, organize, protect and process files.", color: "#E58A35" },
] as const;
const BENEFITS = ["Free to use without account registration.", "No application or software installation required.", "Multiple files and folders, within device and transfer limits.", "Convenient cross-device file sharing.", "Free online editing and everyday file utilities.", "No watermarks on supported tools."] as const;

function WorkspaceFileIcon({ kind }: { kind: "docs" | "sheets" | "slides" }) {
  const colors = { docs: ["#4285f4", "#a1c2fa"], sheets: ["#0f9d58", "#87ceac"], slides: ["#f4b400", "#ffe08a"] };
  const [base, fold] = colors[kind];
  return <svg viewBox="0 0 24 24" aria-hidden="true">
    <path fill={base} d="M5 2h9l6 6v14H5z" /><path fill={fold} d="M14 2v6h6z" />
    {kind === "docs" ? <path stroke="white" strokeWidth="1.5" d="M8 11h9M8 14h9M8 17h7" /> : kind === "sheets" ? <path fill="none" stroke="white" strokeWidth="1.3" d="M8 11h9v7H8zM8 14.5h9M12.5 11v7" /> : <path fill="none" stroke="white" strokeWidth="1.5" d="M8 11h9v6H8z" />}
  </svg>;
}

export default function AboutPage() {
  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
    <div className="zd-about-waves" aria-hidden="true"><span className="zd-about-wave zd-about-wave-left" /><span className="zd-about-wave zd-about-wave-right" /></div>
    <PublicPage title={<span>About ZipDrop</span>} description="ZipDrop brings file sharing, PDF tools, image editing, document conversion, compression and everyday utilities together in one free online platform. Share files between devices, edit documents and prepare files for everyday tasks without creating an account or installing software." icon="sparkles" hideIcon className="zd-about-page">
      <section className="zd-about-glance" aria-labelledby="about-glance-heading"><h2 id="about-glance-heading">ZipDrop at a Glance</h2><div className="zd-about-glance-stats"><div><span className="zd-about-glance-icon mint"><UserRound size={23} aria-hidden="true" /></span><strong>0 Accounts</strong><span>No Registration Required</span></div><div><span className="zd-about-glance-icon blue"><Code2 size={23} aria-hidden="true" /></span><strong>4 Characters</strong><span>Simple Transfer Code</span></div><div><span className="zd-about-glance-icon mint"><Clock3 size={23} aria-hidden="true" /></span><strong>15 Minutes</strong><span>Stored Share Expiry</span></div><div><span className="zd-about-glance-icon blue"><Layers size={23} aria-hidden="true" /></span><strong>9 Tool Suites</strong><span>All-in-One File Platform</span></div></div></section>
      <section className="zd-about-section zd-about-mission" aria-labelledby="mission-heading"><div className="zd-about-copy"><p className="zd-about-kicker">Our mission</p><h2 id="mission-heading">Why We Built ZipDrop</h2><p>Moving a photo from your phone to your laptop should be simple. So should making a PDF small enough to upload. We built ZipDrop to bring everyday file tasks together in one place, without requiring separate applications or unnecessary registrations.</p></div><div className="zd-about-mission-visual" aria-label="ZipDrop tools for sharing, converting, editing and managing files">{MISSION_VISUAL.map(({ Icon, label, description, color }) => <div className="zd-about-mission-item" key={label}><span style={{ color }}><Icon size={22} strokeWidth={1.9} aria-hidden="true" /></span><div><strong>{label}</strong><small>{description}</small></div></div>)}</div></section>
      <section className="zd-about-section" aria-labelledby="offers-heading"><div className="zd-about-section-heading"><p className="zd-about-kicker">One calm workspace</p><h2 id="offers-heading">What ZipDrop Offers</h2><p>Share files and text, edit PDFs directly or create Word documents, and explore conversion, PDF, document, image, compression, text and utility tools. Select one of the 9 suites below to see its tools.</p></div><AboutSuiteExplorer /></section>
      <section className="zd-about-section" aria-labelledby="workspace-heading">
        <div className="zd-about-section-heading"><h2 id="workspace-heading">Google Workspace Integration</h2><p>Import files from Google Drive. Google Docs, Sheets and Slides are exported to DOCX, XLSX and PPTX for supported tools.</p></div>
        <div className="zd-about-workspace-icons">
          <span><i><GoogleDriveIcon /></i>Google Drive</span><span><i><WorkspaceFileIcon kind="docs" /></i>Google Docs</span><span><i><WorkspaceFileIcon kind="sheets" /></i>Google Sheets</span><span><i><WorkspaceFileIcon kind="slides" /></i>Google Slides</span>
        </div>
      </section>
      <section className="zd-about-section zd-about-security" aria-labelledby="security-heading"><div><p className="zd-about-kicker">Privacy &amp; security</p><h2 id="security-heading">How We Handle Your Files</h2><p className="zd-about-lead">Some tools process files in your browser; others upload them for server processing, including background removal and some conversions.</p><div className="zd-about-pillars"><article><LockKeyhole size={22} aria-hidden="true" /><h3>Encryption in Transit &amp; at Rest</h3><p>HTTPS protects server uploads and downloads. Stored shares use server-managed AES-256-GCM encryption; the service holds the keys.</p></article><article><RefreshCw size={22} aria-hidden="true" /><h3>15-Minute Share Access</h3><p>Server-stored shares expire after 15 minutes by default. Access expiry is separate from physical deletion by scheduled cleanup.</p></article><article><ShieldCheck size={22} aria-hidden="true" /><h3>Know Who Has Your Code</h3><p>Anyone possessing an active code can retrieve the share. Server-stored shares are not end-to-end encrypted; avoid sensitive material.</p></article></div><div className="zd-about-sharing"><h3>How File Sharing Works</h3><div><p><strong>Up to 1 GB combined:</strong> Select files or folders, start sharing and send the 4-character code. Temporary server storage lets the sender close the site after upload; the recipient enters the code and selects Receive.</p><p><strong>Above 1 GB:</strong> Direct browser-to-browser WebRTC transfer requires the sender to remain available until completion. Browser, device and network limits can affect transfers. Use Share Text for a message or link.</p></div></div><Link href="/privacy-policy" className="zd-about-inline-link">Read Our Privacy Policy <ArrowRight size={15} aria-hidden="true" /></Link></div></section>
      <section className="zd-about-section zd-about-why" aria-labelledby="why-heading"><div className="zd-about-section-heading"><p className="zd-about-kicker">Why ZipDrop exists</p><h2 id="why-heading">Why Use ZipDrop</h2></div><div className="zd-about-comparison"><div><h3>Everyday file tasks</h3>{["Moving photos or documents between your phone and laptop.", "Preparing a file in the format an application accepts.", "Reducing PDF or image sizes without a guaranteed target size.", "Editing supported PDF content directly, without converting it to Word."].map((item) => <p key={item}><span className="zd-about-cross" aria-hidden="true">×</span>{item}</p>)}</div><div><h3>The ZipDrop way</h3>{BENEFITS.slice(0, 4).map((benefit) => <p key={benefit}><Check size={17} aria-hidden="true" />{benefit}</p>)}</div></div></section>
      <section className="zd-about-section zd-about-contact" aria-labelledby="contact-heading"><div><p className="zd-about-kicker">Get in touch</p><h2 id="contact-heading">We&apos;d Love to Hear From You</h2><p>Have a question, suggestion or feedback? Help us make ZipDrop better for everyone.</p></div><div className="zd-about-contact-links"><Link href="/contact"><Mail size={18} aria-hidden="true" />Contact Us</Link><Link href="/help"><MessageCircle size={18} aria-hidden="true" />Help Center</Link><Link href="/feedback"><Check size={18} aria-hidden="true" />Send Feedback</Link></div></section>
      <section className="zd-about-cta"><h2>What Would You Like to Do Next?</h2><p>Share, convert, compress, edit and manage your files with ZipDrop. Free to use, with no account or installation required.</p><div><Link href="/#tool-categories" className="zd-public-button">Explore All Tools <ArrowRight size={17} aria-hidden="true" /></Link><Link href="/#share-receive" className="zd-public-button secondary">Share a File</Link></div></section>
    </PublicPage>
  </>;
}
