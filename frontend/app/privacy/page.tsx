import type { Metadata } from "next";
import Link from "next/link";
import PageShell from "@/components/PageShell";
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
      <PageShell title="Privacy Policy" updated="2 November 2026">
        <p>
          ZipDrop is a free file and text sharing service operated by Ved Mehta and
          Virti Panchamia. This page explains, in plain language, what data ZipDrop
          handles, where it is stored, and what you should know before uploading a
          file.
        </p>

        <h2>What we collect</h2>
        <ul>
          <li>
            <strong>Content you upload:</strong> the files and text you choose to
            share, along with file names and sizes.
          </li>
          <li>
            <strong>Transfer details:</strong> the four-character code generated for a
            transfer, the upload time, and an expiry timestamp.
          </li>
          <li>
            <strong>Technical data:</strong> IP address, browser and device type,
            and requested pages. This may be recorded in server logs at our hosting
            provider.
          </li>
          <li>
            <strong>Analytics data:</strong> aggregated page views and performance
            measurements from Vercel Analytics and Speed Insights, and visit data
            from Google Analytics (which uses cookies).
          </li>
        </ul>

        <p>
          ZipDrop has no user accounts, so file sharing does not require a name,
          email address or password. If you choose to send feedback or contact
          support, we collect the details you provide in that form (such as your
          name, email address, category and message) and forward them through our
          Google Apps Script integration so we can respond and improve the service.
          We retain those submissions only for as long as needed for support,
          security and product-improvement purposes.
        </p>

        <h2>Where your data is processed</h2>
        <ul>
          <li>
            <strong>Vercel</strong> hosts the website, runs the server functions,
            and provides Vercel Analytics and Speed Insights.
          </li>
          <li>
            <strong>Google Analytics</strong> collects usage statistics through the
            gtag.js script. Google Analytics sets cookies in your browser.
          </li>
          <li>
            <strong>Google Fonts</strong> serves the fonts used on the site; your
            browser connects to Google&rsquo;s servers to load them.
          </li>
          <li>
            <strong>Private server storage</strong> holds files shared via a code.
            Files are stored on our own server infrastructure, not in a public bucket.
          </li>
          <li>
            <strong>Feedback and contact processing</strong> sends the information
            you submit on those forms to Google Apps Script for support and feedback
            handling. It is not used to grant access to shared files.
          </li>
        </ul>

        <p>
          Each provider processes data under its own terms and privacy policy. These
          providers may store data outside your country, including in the United
          States.
        </p>

        <h2>How file sharing storage works</h2>
        <p>
          Files shared with a 4-character code are uploaded to ZipDrop&apos;s private
          server storage. They are not placed in a publicly readable storage bucket.
          New share codes use four characters. Anyone with an active code can access
          the transfer.
        </p>
        <p>
          While the code is the access control, it can still be guessed. Do not use
          ZipDrop for confidential, financial, medical, identity, or otherwise
          sensitive material.
        </p>

        <h2>Encryption</h2>
        <ul>
          <li>
            <strong>In transit:</strong> Uploads and downloads between your browser and
            ZipDrop use HTTPS (TLS).
          </li>
          <li>
            <strong>At rest (retained shares):</strong> Shared files that are retained
            use server-managed AES-256-GCM encryption. This is not end-to-end
            encryption; the service holds the keys and can read the content.
          </li>
          <li>
            <strong>Tool processing files:</strong> Some tools process files locally in your
            browser. For tools that upload files for processing, temporary server working
            files are cleaned up after processing. The 15-minute expiry and server-managed
            encryption described for retained shares apply to the sharing service.
          </li>
        </ul>

        <h2>Retention and deletion</h2>
        <p>
          File and text shares expire 15 minutes after creation. ZipDrop blocks
          access at expiry. Scheduled cleanup deletes the stored files and their
          associated share records. If storage deletion fails, cleanup retries
          and the share stays inaccessible. Copies may persist in provider backups
          for a limited period.
        </p>
        <p>
          If you want a file or transfer removed, email{" "}
          <a href={`mailto:${CONTACT_EMAIL}?subject=ZipDrop%20deletion%20request`}>
            {CONTACT_EMAIL}
          </a>{" "}
          with the 4-character code or the file URL and enough detail for us to identify
          it. We will remove it as soon as we reasonably can.
        </p>

        <h2>Cookies and analytics</h2>
        <ul>
          <li>
            Google Analytics uses cookies to distinguish visits and measure usage.
          </li>
          <li>
            On Vercel deployments, Vercel Analytics and Speed Insights collect aggregated
            usage and performance data.
          </li>
          <li>
            You can block or delete cookies in your browser settings. Blocking them
            does not prevent you from uploading or downloading files.
          </li>
        </ul>

        <h2>What we do not do</h2>
        <ul>
          <li>We do not sell your data.</li>
          <li>We do not require an account or email address to share a file.</li>
          <li>We do not use your files to train machine-learning models.</li>
          <li>We do not provide end-to-end encryption. Retained shares use server-managed AES-256-GCM encryption at rest, but the service holds the keys.</li>
          <li>We do not guarantee 100% security, zero data collection, guaranteed permanent erasure, or complete anonymity.</li>
        </ul>

        <h2>When we may share information</h2>
        <p>
          We may disclose information if required by law, to respond to a valid
          legal request, to investigate misuse, or to protect the safety and rights
          of others. Misuse reports are handled as described on the{" "}
          <Link href="/contact">Contact page</Link>.
        </p>

        <h2>Children</h2>
        <p>
          ZipDrop is not intended for children under 13, and we do not knowingly
          collect their data. If you believe a child has uploaded personal
          information, contact us so we can remove it.
        </p>

        <h2>Your choices</h2>
        <p>
          You can ask what data we hold about a transfer, request deletion, or raise
          a privacy concern by emailing{" "}
          <a href={`mailto:${CONTACT_EMAIL}?subject=ZipDrop%20privacy%20request`}>
            {CONTACT_EMAIL}
          </a>
          . Because there are no accounts, we may need the transfer code or file URL
          to identify the relevant record.
        </p>

        <h2>Changes to this policy</h2>
        <p>
          We will update this page when the service changes, including changes to
          retention, scheduled cleanup or processing. The date at the top shows
          when it was last revised.
        </p>

        <h2>Contact</h2>
        <p>
          Questions about this policy can be sent to{" "}
          <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. You can also read
          more <Link href="/about">about ZipDrop</Link>.
        </p>
      </PageShell>
    </>
  );
}
