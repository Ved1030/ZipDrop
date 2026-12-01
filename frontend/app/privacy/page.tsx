import type { Metadata } from "next";
import PageShell from "@/components/PageShell";
import { CONTACT_EMAIL, SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy Policy – ZipDrop File Sharing & Tools",
  description:
    "How ZipDrop handles your files and data: where files are stored, which third-party services are used, what is logged, and how retention currently works. Transparent privacy policy for our free file utility platform.",
  alternates: {
    canonical: `${SITE_URL}/privacy-policy`,
  },
  robots: {
    index: false,
    follow: true,
  },
  openGraph: {
    title: "Privacy Policy – ZipDrop File Sharing & Tools",
    description: "How ZipDrop handles your files and data. Transparent privacy policy for our free file utility platform.",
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
            <strong>Transfer details:</strong> the 4-character alphanumeric code generated for a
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
          ZipDrop has no user accounts, so we do not collect names, email addresses,
          or passwords from people using the service.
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
          The code is the primary way to access a transfer, and the code space is
          alphanumeric (roughly 1.6 million combinations), not limited to four digits.
        </p>
        <p>
          While the code is the access control, it can still be guessed. Do not use
          ZipDrop for confidential, financial, medical, identity, or otherwise
          sensitive material.
        </p>

        <h2>Encryption</h2>
        <ul>
          <li>
            <strong>In transit:</strong> All traffic between your browser and ZipDrop
            uses HTTPS (TLS).
          </li>
          <li>
            <strong>At rest (retained shares):</strong> Shared files that are retained
            use server-managed AES-256-GCM encryption. This is not end-to-end
            encryption; the service holds the keys and can read the content.
          </li>
          <li>
            <strong>Tool processing files:</strong> Files uploaded for conversion,
            compression, or editing are processed on our servers and temporary working
            files are cleaned up after processing. These temporary files do not follow
            the same retention or encryption policy as retained file-sharing transfers.
          </li>
        </ul>

        <h2>Retention and deletion</h2>
        <p>
          Each file-sharing transfer is given a 15-minute expiry timestamp.
          <strong>Automatic deletion is not yet enforced.</strong> Expired shares
          remain in storage until removed by cleanup processes. We cannot guarantee
          permanent erasure; copies may persist in provider backups for a limited
          period.
        </p>
        <p>
          If you want a file or transfer removed, email{" "}
          <a href={`mailto:${CONTACT_EMAIL}?subject=ZipDrop%20deletion%20request`}>
            {CONTACT_EMAIL}
          </a>{" "}
          with the 4-character code or the file URL and enough detail for us to identify
          it. We will remove it as soon as we reasonably can. This policy will be
          updated when automatic cleanup is added.
        </p>

        <h2>Cookies and analytics</h2>
        <ul>
          <li>
            Google Analytics uses cookies to distinguish visits and measure usage.
          </li>
          <li>
            Vercel Analytics and Speed Insights collect aggregated, privacy-oriented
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
          <a href="/contact">Contact page</a>.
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
          We will update this page when the service changes, for example when
          automatic deletion is added. The date at the top shows when it was last
          revised.
        </p>

        <h2>Contact</h2>
        <p>
          Questions about this policy can be sent to{" "}
          <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. You can also read
          more <a href="/about">about ZipDrop</a>.
        </p>
      </PageShell>
    </>
  );
}