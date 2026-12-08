import Link from "next/link";
import type { Metadata } from "next";
import PageShell from "@/components/PageShell";
import { AUTHORS, CONTACT_EMAIL, GITHUB_URL, SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: "About ZipDrop – Free File Tools & Sharing",
  description:
    "Learn about ZipDrop: a free, browser-based file utility platform built by Ved Mehta and Virti Panchamia. Share files with a 4-character uppercase alphanumeric code, convert 30+ formats, compress PDFs and images, remove backgrounds, and edit documents online — no account needed.",
  alternates: {
    canonical: `${SITE_URL}/about`,
  },
  openGraph: {
    title: "About ZipDrop – Free File Tools & Sharing",
    description:
      "Learn about ZipDrop: a free file utility platform for sharing, converting, compressing, and editing files online.",
    url: `${SITE_URL}/about`,
    siteName: "ZipDrop",
    type: "website",
    images: ["/og-image.png"],
  },
  twitter: {
    card: "summary_large_image",
    title: "About ZipDrop – Free File Tools & Sharing",
    description: "Learn about ZipDrop: free file sharing, conversion, compression, and editing online.",
    images: ["/og-image.png"],
  },
};

const structuredData = {
  "@context": "https://schema.org",
  "@type": "AboutPage",
  name: "About ZipDrop",
  description: "Learn about ZipDrop: a free, browser-based file utility platform built by Ved Mehta and Virti Panchamia.",
  url: `${SITE_URL}/about`,
  mainEntity: {
    "@type": "Organization",
    name: "ZipDrop",
    url: SITE_URL,
    logo: `${SITE_URL}/zipdrop-logo.png`,
    founder: AUTHORS.map((author) => ({
      "@type": "Person",
      name: author.name,
      url: author.linkedin,
      affiliation: {
        "@type": "CollegeOrUniversity",
        name: "DJ Sanghvi College of Engineering",
      },
    })),
    contactPoint: {
      "@type": "ContactPoint",
      email: CONTACT_EMAIL,
      contactType: "customer service",
      availableLanguage: "English",
    },
    sameAs: [
      GITHUB_URL,
      AUTHORS[0].linkedin,
      AUTHORS[1].linkedin,
    ],
  },
  breadcrumb: {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "About", item: `${SITE_URL}/about` },
    ],
  },
};

export default function AboutPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      <PageShell title="About ZipDrop">
        <p>
          ZipDrop is a free file and text sharing site. You open it in a browser,
          upload what you want to send, and get a four-character code using uppercase letters (A–Z) and digits (0–9). The recipient opens
          the same site, enters the code, and downloads the files. There is no
          account, no app, and no fee.
        </p>

        <h2>Why we built it</h2>
        <p>
          Sharing a file between two devices should not require a login, a
          subscription, or a lesson in folder permissions. We wanted something as
          simple as reading out four characters, so we built it.
        </p>

        <h2>How it works</h2>
        <ol>
          <li>Upload files up to 1 GB combined per transfer.</li>
          <li>ZipDrop uploads them and gives you a 4-character uppercase alphanumeric code.</li>
          <li>You send the code to the person who needs the files.</li>
          <li>They open ZipDrop, enter the code, and download.</li>
        </ol>
        <p>
          Files are uploaded to our private server storage and downloaded from there. ZipDrop does
          not make a direct device-to-device connection. The sender can close the website after a
          successful upload; the recipient can still download within the 15-minute window.
        </p>

        <h2>What ZipDrop does not do</h2>
        <ul>
          <li>
            It does not provide end-to-end encryption. Retained shared files use server-managed
            AES-256-GCM encryption at rest, but the service holds the keys.
          </li>
          <li>
            Download access ends when the share expires after 15 minutes.
            Scheduled cleanup then deletes stored files and their share records.
          </li>
          <li>
            It does not use a private vault in the sense of zero-access storage. Files are stored
            on our server, and a 4-character code can be guessed. Please do not upload
            sensitive or confidential material.
          </li>
          <li>It does not sell data or use uploaded files to train models.</li>
        </ul>
        <p>
          The <a href="/privacy">Privacy Policy</a> explains storage, logging, and
          retention in more detail.
        </p>

        <h2>Who we are</h2>
        <p>
          ZipDrop is built and maintained by{" "}
          <a href={AUTHORS[0].linkedin} target="_blank" rel="noopener noreferrer">
            Ved Mehta
          </a>{" "}
          and{" "}
          <a href={AUTHORS[1].linkedin} target="_blank" rel="noopener noreferrer">
            Virti Panchamia
          </a>
          , engineering students at DJ Sanghvi College of Engineering. You can find
          our code on{" "}
          <a href={GITHUB_URL} target="_blank" rel="noopener noreferrer">
            GitHub
          </a>
          .
        </p>

        <h2>Get in touch</h2>
        <p>
          Feedback, bug reports, and questions are welcome at{" "}
          <a href={`mailto:${CONTACT_EMAIL}?subject=ZipDrop%20feedback`}>
            {CONTACT_EMAIL}
          </a>
          . The <a href="/contact">Contact page</a> explains what to include.
        </p>

        <div className="cta-row">
          <Link className="cta" href="/">
            Try ZipDrop
          </Link>
          <a className="cta secondary" href="/contact">
            Contact us
          </a>
        </div>
      </PageShell>
    </>
  );
}
