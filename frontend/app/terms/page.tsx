import type { Metadata } from "next";
import Link from "next/link";
import Navbar from "@/components/Navbar";
import { FileText } from "lucide-react";
import { CONTACT_EMAIL, SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Terms of Use – File Sharing & Tools",
  description:
    "The terms that apply when you use ZipDrop: sharing methods, acceptable use, retention and the limits of this free file utility platform.",
  alternates: {
    canonical: `${SITE_URL}/terms`,
  },
  openGraph: {
    title: "Terms of Use – ZipDrop File Sharing & Tools",
    description: "ZipDrop terms for file sharing, acceptable use, 15-minute share retention and the limits of the service.",
    url: `${SITE_URL}/terms`,
    siteName: "ZipDrop",
    type: "website",
    images: ["/og-image.png"],
  },
  twitter: {
    card: "summary_large_image",
    title: "Terms of Use – ZipDrop",
    description: "ZipDrop terms for file sharing, acceptable use, 15-minute share retention and the limits of the service.",
    images: ["/og-image.png"],
  },
};

const structuredData = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  name: "Terms of Use",
  description: "The terms that apply when you use ZipDrop: file sharing methods, acceptable use, storage and retention, and service limits.",
  url: `${SITE_URL}/terms`,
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
      { "@type": "ListItem", position: 2, name: "Terms of Use", item: `${SITE_URL}/terms` },
    ],
  },
};

export default function TermsPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      <Navbar />
      <main className="terms-page">
        <div className="terms-container">
          <Link href="/" className="terms-back"><span aria-hidden="true">←</span> Back to home</Link>
          <header className="terms-hero">
            <div className="terms-hero-icon" aria-hidden="true"><FileText size={25} strokeWidth={1.8} /></div>
            <h1>Terms of Use</h1>
            <p className="terms-updated">Last updated: 2 November 2026</p>
            <p className="terms-intro">
              These terms apply when you use ZipDrop, a free file and text sharing
              service operated by Ved Mehta and Virti Panchamia. By using the site, you
              agree to them. If you do not agree, do not use ZipDrop.
            </p>
          </header>

          <section className="terms-content" aria-label="Terms of Use sections">
            <TermsSection title="The service">
              <ul>
                <li>ZipDrop is free to use and requires no account.</li>
                <li>There is no fixed file-count or overall file-size limit for sharing, subject to browser, device and network capabilities.</li>
                <li>Selections up to 1 GB combined use temporary server storage and expire after 15 minutes; the sender can close the site after upload. Larger selections use direct browser-to-browser WebRTC while the sender remains connected.</li>
                <li>Each file share receives a four-character code. Anyone who enters an active code can open the transfer.</li>
                <li>Text can also be shared through the same code-based flow.</li>
              </ul>
            </TermsSection>

            <TermsSection title="Acceptable use">
              <p>You must not use ZipDrop to upload, store, or share:</p>
              <ul>
                <li>content that is illegal where you or the recipient are located;</li>
                <li>malware, phishing material, or files designed to harm devices or people;</li>
                <li>child sexual abuse material, or any sexual content involving minors;</li>
                <li>intimate images shared without the consent of the person shown, or other non-consensual content;</li>
                <li>material that infringes copyright, trademark, or other rights;</li>
                <li>private information about another person that you have no right to share;</li>
                <li>content that is abusive, threatening, or intended to harass, or that promotes violence or hatred.</li>
              </ul>
              <p>We may remove content and restrict access to the service if we believe these rules have been broken. We are not obliged to review uploads before they are stored.</p>
            </TermsSection>

            <TermsSection title="Your content and your responsibility">
              <p>You keep ownership of the content you upload. You give us permission to store it, process it, and serve it so that the transfer can work. You are responsible for having the right to share what you upload and for complying with the law.</p>
              <p>ZipDrop is not a private storage service. Files are kept in private server storage, and a 4-character code can be guessed. Do not upload confidential, financial, medical, identity, or otherwise sensitive material. You are responsible for deciding what is appropriate to share.</p>
            </TermsSection>

            <TermsSection title="No account, no guarantee of availability">
              <p>There are no accounts and no service-level agreement. ZipDrop runs on third-party infrastructure, and the site may be unavailable, slow, or changed without notice. Transfers may be lost. Keep your own copy of any file you upload.</p>
            </TermsSection>

            <TermsSection title="Retention">
              <p>File and text shares expire 15 minutes after creation. Access ends at expiry, and scheduled cleanup removes stored files and associated share records. See the <Link href="/privacy">Privacy Policy</Link> for cleanup details and how to request removal.</p>
            </TermsSection>

            <TermsSection title="Security">
              <p>Traffic between your browser and ZipDrop uses HTTPS. Retained shared files use server-managed AES-256-GCM encryption at rest. This is not end-to-end encryption: the service holds the keys and can read the content. Access is controlled by the 4-character code. This makes ZipDrop suitable for everyday, non-sensitive sharing, not for confidential material.</p>
            </TermsSection>

            <TermsSection title="Third-party services">
              <p>ZipDrop relies on Vercel for hosting and private server infrastructure for file storage. The site also loads Google Analytics and Google Fonts. These services have their own terms, which apply to their processing.</p>
            </TermsSection>

            <TermsSection title="Disclaimer">
              <p>ZipDrop is provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo;, without warranties of any kind, whether express or implied, including warranties of merchantability, fitness for a particular purpose, and non-infringement. We do not warrant that the service will be uninterrupted, error-free, or that files will be stored or delivered successfully.</p>
            </TermsSection>

            <TermsSection title="Limitation of liability">
              <p>To the fullest extent permitted by law, Ved Mehta, Virti Panchamia, and ZipDrop are not liable for indirect, incidental, special, consequential, or punitive damages, or for lost data, lost profits, or lost opportunities, arising from your use of the service. Because ZipDrop is free, our total liability for any claim is limited to the amount you paid to use it, which is zero. Nothing in these terms limits liability that cannot be limited under applicable law.</p>
            </TermsSection>

            <TermsSection title="Changes and termination">
              <p>We may change, suspend, or discontinue any part of ZipDrop at any time. We may update these terms; the date at the top shows the current version. Continued use after a change means you accept the updated terms.</p>
            </TermsSection>

            <TermsSection title="Governing law">
              <p>These terms are governed by the laws of India. Disputes are subject to the jurisdiction of the courts of Mumbai, Maharashtra, without affecting any mandatory consumer protections that apply where you live.</p>
            </TermsSection>

            <TermsSection title="Contact" last>
              <p>Questions about these terms can be sent to <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. To report misuse or request removal of a file, use the <Link href="/contact">Contact page</Link>.</p>
            </TermsSection>
          </section>
        </div>
      </main>
    </>
  );
}

function TermsSection({
  title,
  children,
  last = false,
}: {
  title: string;
  children: React.ReactNode;
  last?: boolean;
}) {
  return <article className={`terms-section${last ? " terms-section-last" : ""}`}><h2>{title}</h2><div className="terms-section-content">{children}</div></article>;
}
