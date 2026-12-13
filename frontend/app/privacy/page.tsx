import type { Metadata } from "next";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import type { LucideIcon } from "lucide-react";
import {
  Baby,
  Ban,
  CalendarDays,
  Clock3,
  Cookie,
  FileText,
  Globe2,
  LockKeyhole,
  Mail,
  RefreshCw,
  Scale,
  Settings2,
  Share2,
  ShieldCheck,
} from "lucide-react";
import { CONTACT_EMAIL, SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy Policy – File Sharing & Tools",
  description:
    "Learn how ZipDrop handles 15-minute shares, scheduled deletion, encryption at rest and temporary tool files.",
  alternates: {
    canonical: `${SITE_URL}/privacy-policy`,
  },
  robots: {
    index: false,
    follow: true,
  },
  openGraph: {
    title: "Privacy Policy – ZipDrop File Sharing & Tools",
    description: "How ZipDrop handles 15-minute shares, scheduled deletion and temporary processing files.",
    url: `${SITE_URL}/privacy-policy`,
    siteName: "ZipDrop",
    type: "website",
    images: ["/og-image.png"],
  },
  twitter: {
    card: "summary_large_image",
    title: "Privacy Policy – ZipDrop",
    description: "How ZipDrop handles your files and data. Transparent privacy policy.",
    images: ["/og-image.png"],
  },
};

const structuredData = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  name: "Privacy Policy",
  description: "How ZipDrop handles your files and data: storage, third-party services, logging, and retention.",
  url: `${SITE_URL}/privacy-policy`,
  publisher: {
    "@type": "Organization",
    name: "ZipDrop",
    url: SITE_URL,
  },
  breadcrumb: {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Privacy Policy", item: `${SITE_URL}/privacy-policy` },
    ],
  },
};

export default function PrivacyPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      <Navbar />
      <main className="privacy-page">
        <div className="privacy-container">
          <Link href="/" className="privacy-back"><span aria-hidden="true">←</span> Back to home</Link>

          <section className="privacy-hero" aria-labelledby="privacy-title">
            <div className="privacy-hero-copy">
              <p className="privacy-eyebrow">Privacy &amp; Security</p>
              <h1 id="privacy-title">Privacy Policy</h1>
              <p>
                ZipDrop is a free file and text sharing service operated by Ved Mehta and
                Virti Panchamia. This page explains, in plain language, what data ZipDrop
                handles, where it is stored, and what you should know before uploading a
                file.
              </p>
            </div>
            <div className="privacy-hero-art" aria-hidden="true">
              <svg viewBox="0 0 240 220" role="presentation">
                <path className="privacy-shield-shadow" d="M120 14 205 45v55c0 52-35 86-85 106-50-20-85-54-85-106V45l85-31Z" />
                <path className="privacy-shield" d="M120 21 196 49v50c0 46-30 76-76 96-46-20-76-50-76-96V49l76-28Z" />
                <path className="privacy-shield-check" d="m82 111 25 25 52-57" />
                <rect className="privacy-lock-body" x="99" y="151" width="42" height="34" rx="8" />
                <path className="privacy-lock-shackle" d="M108 151v-9a12 12 0 0 1 24 0v9" />
              </svg>
            </div>
          </section>

          <section className="privacy-highlights" aria-label="Privacy highlights">
            <div className="privacy-highlight"><ShieldCheck size={22} aria-hidden="true" /><div><strong>Zero Accounts</strong><span>No Name or Email Needed</span><p>File sharing does not require an account, name or email address.</p></div></div>
            <div className="privacy-highlight"><Clock3 size={22} aria-hidden="true" /><div><strong>Auto-Deletion</strong><span>15-Minute Expiry</span><p>Shares expire after 15 minutes and scheduled cleanup removes files and records.</p></div></div>
            <div className="privacy-highlight"><LockKeyhole size={22} aria-hidden="true" /><div><strong>Honest Security</strong><span>HTTPS &amp; Encrypted at Rest</span><p>HTTPS protects transfers; retained shares use server-managed AES-256-GCM encryption.</p></div></div>
            <div className="privacy-highlight"><Ban size={22} aria-hidden="true" /><div><strong>Strict Boundaries</strong><span>No Data Sales or AI Training</span><p>We do not sell your data or use your files to train machine-learning models.</p></div></div>
          </section>

          <section className="privacy-sections" aria-label="Privacy policy sections">
            <PrivacyCard number="01" title="What we collect" icon={FileText}>
              <ul>
                <li><strong>Content you upload:</strong> the files and text you choose to share, along with file names and sizes.</li>
                <li><strong>Transfer details:</strong> the four-character code generated for a transfer, the upload time, and an expiry timestamp.</li>
                <li><strong>Technical data:</strong> IP address, browser and device type, and requested pages. This may be recorded in server logs at our hosting provider.</li>
                <li><strong>Analytics data:</strong> aggregated page views and performance measurements from Vercel Analytics and Speed Insights, and visit data from Google Analytics (which uses cookies).</li>
              </ul>
              <p>ZipDrop has no user accounts, so file sharing does not require a name, email address or password. If you choose to send feedback or contact support, we collect the details you provide in that form (such as your name, email address, category and message) and forward them through our Google Apps Script integration so we can respond and improve the service. We retain those submissions only for as long as needed for support, security and product-improvement purposes.</p>
            </PrivacyCard>

            <PrivacyCard number="02" title="Where your data is processed" icon={Globe2}>
              <ul>
                <li><strong>Vercel</strong> hosts the website, runs the server functions, and provides Vercel Analytics and Speed Insights.</li>
                <li><strong>Google Analytics</strong> collects usage statistics through the gtag.js script. Google Analytics sets cookies in your browser.</li>
                <li><strong>Google Fonts</strong> serves the fonts used on the site; your browser connects to Google&rsquo;s servers to load them.</li>
                <li><strong>Private server storage</strong> holds files shared via a code. Files are stored on our own server infrastructure, not in a public bucket.</li>
                <li><strong>Feedback and contact processing</strong> sends the information you submit on those forms to Google Apps Script for support and feedback handling. It is not used to grant access to shared files.</li>
              </ul>
              <p>Each provider processes data under its own terms and privacy policy. These providers may store data outside your country, including in the United States.</p>
            </PrivacyCard>

            <PrivacyCard number="03" title="How file sharing storage works" icon={Share2}>
              <p>Selections up to 1 GB combined that use the server-backed sharing path are uploaded to ZipDrop&apos;s private server storage and expire after 15 minutes. The sender can close the site after upload. Larger selections use direct browser-to-browser WebRTC transfer while the sender remains connected and do not create server file objects. There is no fixed file-count or overall file-size limit; practical limits depend on the browser, device and network. Both methods use a four-character code, and no account is required.</p>
              <p>While the code is the access control, it can still be guessed. Do not use ZipDrop for confidential, financial, medical, identity, or otherwise sensitive material.</p>
            </PrivacyCard>

            <PrivacyCard number="04" title="Encryption" icon={LockKeyhole}>
              <ul>
                <li><strong>In transit:</strong> Uploads and downloads between your browser and ZipDrop use HTTPS (TLS).</li>
                <li><strong>At rest (retained shares):</strong> Shared files that are retained use server-managed AES-256-GCM encryption.</li>
                <li><strong>Direct transfers:</strong> WebRTC uses the browser&apos;s encrypted transport while files move between connected browsers.</li>
                <li><strong>Tool processing files:</strong> Some tools process files locally in your browser. For tools that upload files for processing, temporary server working files are cleaned up after processing. The 15-minute expiry and server-managed encryption described for retained shares apply to the sharing service.</li>
              </ul>
              <p className="privacy-note"><strong>Honest limitation:</strong> This is not end-to-end encryption; the service holds the keys and can read the content.</p>
            </PrivacyCard>

            <PrivacyCard number="05" title="Retention and deletion" icon={Clock3}>
              <p>File and text shares expire 15 minutes after creation. ZipDrop blocks access at expiry. Scheduled cleanup deletes the stored files and their associated share records. If storage deletion fails, cleanup retries and the share stays inaccessible. Copies may persist in provider backups for a limited period.</p>
              <p>If you want a file or transfer removed, email <a href={`mailto:${CONTACT_EMAIL}?subject=ZipDrop%20deletion%20request`}>{CONTACT_EMAIL}</a> with the 4-character code or the file URL and enough detail for us to identify it. We will remove it as soon as we reasonably can.</p>
            </PrivacyCard>

            <PrivacyCard number="06" title="Cookies and analytics" icon={Cookie}>
              <ul>
                <li>Google Analytics uses cookies to distinguish visits and measure usage.</li>
                <li>On Vercel deployments, Vercel Analytics and Speed Insights collect aggregated usage and performance data.</li>
                <li>You can block or delete cookies in your browser settings. Blocking them does not prevent you from uploading or downloading files.</li>
              </ul>
            </PrivacyCard>

            <PrivacyCard number="07" title="What we do not do" icon={Ban}>
              <ul>
                <li>We do not sell your data.</li>
                <li>We do not require an account or email address to share a file.</li>
                <li>We do not use your files to train machine-learning models.</li>
                <li>We do not provide end-to-end encryption. Retained shares use server-managed AES-256-GCM encryption at rest, but the service holds the keys.</li>
                <li>We do not guarantee 100% security, zero data collection, guaranteed permanent erasure, or complete anonymity.</li>
              </ul>
            </PrivacyCard>

            <PrivacyCard number="08" title="When we may share information" icon={Scale}>
              <p>We may disclose information if required by law, to respond to a valid legal request, to investigate misuse, or to protect the safety and rights of others. Misuse reports are handled as described on the <Link href="/contact">Contact page</Link>.</p>
            </PrivacyCard>

            <PrivacyCard number="09" title="Children" icon={Baby}>
              <p>ZipDrop is not intended for children under 13, and we do not knowingly collect their data. If you believe a child has uploaded personal information, contact us so we can remove it.</p>
            </PrivacyCard>

            <PrivacyCard number="10" title="Your choices" icon={Settings2}>
              <p>You can ask what data we hold about a transfer, request deletion, or raise a privacy concern by emailing <a href={`mailto:${CONTACT_EMAIL}?subject=ZipDrop%20privacy%20request`}>{CONTACT_EMAIL}</a>. Because there are no accounts, we may need the transfer code or file URL to identify the relevant record.</p>
            </PrivacyCard>

            <PrivacyCard number="11" title="Changes to this policy" icon={RefreshCw}>
              <p>We will update this page when the service changes, including changes to retention, scheduled cleanup or processing. The date at the top shows when it was last revised.</p>
            </PrivacyCard>

            <PrivacyCard number="12" title="Contact" icon={Mail}>
              <p>Questions about this policy can be sent to <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. You can also read more <Link href="/about">about ZipDrop</Link>.</p>
            </PrivacyCard>
          </section>

          <section className="privacy-contact" aria-label="Privacy contact">
            <div className="privacy-contact-icon"><Mail size={22} aria-hidden="true" /></div>
            <div><h2>Questions about privacy?</h2><a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></div>
            <div className="privacy-updated"><CalendarDays size={19} aria-hidden="true" /><span>Last updated: 2 November 2026</span></div>
          </section>
        </div>
      </main>
    </>
  );
}

function PrivacyCard({
  number,
  title,
  icon: Icon,
  children,
}: {
  number: string;
  title: string;
  icon: LucideIcon;
  children: React.ReactNode;
}) {
  return (
    <article className="privacy-card">
      <div className="privacy-card-heading">
        <div className="privacy-card-icon"><Icon size={21} aria-hidden="true" /></div>
        <div><span className="privacy-card-number">{number}</span><h2>{title}</h2></div>
      </div>
      <div className="privacy-card-content">{children}</div>
    </article>
  );
}
