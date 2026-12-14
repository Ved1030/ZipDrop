import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import {
  Baby,
  CheckCircle2,
  Clock3,
  CloudUpload,
  FileText,
  Info,
  Layers,
  LockKeyhole,
  Mail,
  Monitor,
  RefreshCw,
  Scale,
  ShieldCheck,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import Navbar from "@/components/Navbar";
import { CONTACT_EMAIL, SITE_URL } from "@/lib/site";
import TermsTableOfContents, { type TermsTocItem } from "./TermsTableOfContents";
import styles from "./TermsPage.module.css";

export const metadata: Metadata = {
  title: "Terms of Use – File Sharing & Tools",
  description:
    "The terms that apply when you use ZipDrop, including sharing methods, acceptable use, retention, privacy rights and service limits.",
  alternates: { canonical: `${SITE_URL}/terms` },
  openGraph: {
    title: "Terms of Use – ZipDrop File Sharing & Tools",
    description: "ZipDrop terms for file sharing, acceptable use, privacy rights, retention and service limits.",
    url: `${SITE_URL}/terms`,
    siteName: "ZipDrop",
    type: "website",
    images: ["/og-image.png"],
  },
  twitter: {
    card: "summary_large_image",
    title: "Terms of Use – ZipDrop",
    description: "ZipDrop terms for file sharing, acceptable use, privacy rights, retention and service limits.",
    images: ["/og-image.png"],
  },
};

const structuredData = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  name: "Terms of Use",
  description: "The terms that apply when you use ZipDrop, including file sharing, privacy rights, retention and service limits.",
  url: `${SITE_URL}/terms`,
  publisher: { "@type": "Organization", name: "ZipDrop", url: SITE_URL },
  breadcrumb: {
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Terms of Use", item: `${SITE_URL}/terms` },
    ],
  },
};

const DPDP_ACT_URL = "https://www.meity.gov.in/static/uploads/2024/02/Digital-Personal-Data-Protection-Act-2023.pdf";
const DPDP_RULES_URL = "https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf";
const DPDP_CORRIGENDUM_URL = "https://www.meity.gov.in/static/uploads/2025/12/3c7ebbae0e5456f493f486e6845df86b.pdf";

const TOC_ITEMS: readonly TermsTocItem[] = [
  { id: "acceptance-services", title: "Acceptance & Services" },
  { id: "file-sharing", title: "File Sharing" },
  { id: "acceptable-use", title: "Acceptable Use" },
  { id: "content-ownership", title: "Content Ownership" },
  { id: "service-availability", title: "Service Availability" },
  { id: "data-retention", title: "Data Retention & Deletion" },
  { id: "security-encryption", title: "Security & Encryption" },
  { id: "privacy-rights", title: "Privacy & Your Rights" },
  { id: "children-guardians", title: "Children & Guardians" },
  { id: "third-party", title: "Third-Party Services & Advertising" },
  { id: "grievance-contact", title: "Grievance Redressal & Contact" },
  { id: "disclaimer", title: "Disclaimer" },
  { id: "limitation", title: "Limitation of Liability" },
  { id: "changes-termination", title: "Changes & Termination" },
  { id: "governing-law", title: "Governing Law" },
];

export default function TermsPage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
      <Navbar />
      <main className={styles.page}>
        <div className={styles.container}>
          <Link href="/" className={styles.back}><span aria-hidden="true">←</span> Back to home</Link>

          <header className={styles.hero}>
            <div className={styles.heroIcon} aria-hidden="true"><FileText size={25} strokeWidth={1.8} /></div>
            <h1>Terms of Use</h1>
            <p className={styles.updated}>Last updated: 2 November 2026</p>
            <p className={styles.intro}>
              These terms apply when you use ZipDrop, a free, browser-based file utility and sharing platform.
              By using ZipDrop, you agree to these terms. If you do not agree, please do not use the service.
            </p>
          </header>

          <div className={styles.layout}>
            <TermsTableOfContents items={TOC_ITEMS} />
            <section className={styles.content} aria-label="Terms of Use sections">
              <TermsSection id="acceptance-services" number="1" title="Acceptance & Services" icon={CheckCircle2}>
                <p>By accessing ZipDrop, you agree to these Terms of Use and the <Link href="/privacy">Privacy Policy</Link>. ZipDrop is a free, browser-based file utility platform that provides file sharing, PDF and document tools, image tools, conversion, compression, text tools and utilities without requiring an account.</p>
                <p>You must use the service only for lawful purposes and in accordance with these terms. The Digital Personal Data Protection Act, 2023 and related rules may apply to personal-data processing where their provisions have commenced and are applicable.</p>
              </TermsSection>

              <TermsSection id="file-sharing" number="2" title="File Sharing" icon={CloudUpload}>
                <ul>
                  <li>There is no fixed file-count or overall file-size limit in the sharing flow, subject to browser, device and network capabilities.</li>
                  <li>Selections up to 1 GB combined use temporary server storage and a 15-minute share window. After upload, the sender can close the site.</li>
                  <li>Selections above 1 GB use direct browser-to-browser WebRTC transfer. The sender must keep the sharing page open until the transfer completes.</li>
                  <li>Both methods use a four-character sharing code. Anyone with an active code may be able to access that share, so do not share codes publicly.</li>
                </ul>
              </TermsSection>

              <TermsSection id="acceptable-use" number="3" title="Acceptable Use" icon={ShieldCheck}>
                <p>You must not use ZipDrop to upload, store or share content that is illegal, harmful, malicious, abusive, threatening or intended to harass; malware or phishing material; child sexual abuse material; non-consensual intimate imagery; content that infringes intellectual-property rights; or personal information that you have no right to disclose.</p>
                <p>You must not probe, disrupt, overload or bypass controls in the service, or use it to facilitate unlawful activity. We may restrict access or remove content when required by law or when we reasonably believe these rules have been broken.</p>
              </TermsSection>

              <TermsSection id="content-ownership" number="4" title="Content Ownership" icon={Layers}>
                <p>You retain ownership of content you upload or share. You give ZipDrop the limited permission needed to receive, process, store, transmit and display that content so the requested tool or transfer can work.</p>
                <p>You are responsible for having the rights and permissions needed to upload, process and share your content, and for keeping your own copy. ZipDrop is not a long-term storage service.</p>
              </TermsSection>

              <TermsSection id="service-availability" number="5" title="Service Availability" icon={Monitor}>
                <p>ZipDrop is provided on an “as available” basis. The service, tools and supported formats may change, be interrupted or be discontinued without notice. Transfers can fail because of browser, device, network, storage or third-party infrastructure conditions. Keep another copy of important files.</p>
              </TermsSection>

              <TermsSection id="data-retention" number="6" title="Data Retention & Deletion" icon={Clock3}>
                <ul>
                  <li>Server-stored file and text shares are available for 15 minutes from creation, after which access ends and scheduled cleanup removes the stored share data and associated transfer records.</li>
                  <li>The 15-minute sharing window is a product rule; it does not override a statutory retention or preservation duty that may apply to personal data, logs or records.</li>
                  <li>Feedback and contact submissions are retained only for support, security and service-improvement purposes described in the Privacy Policy, subject to applicable law.</li>
                  <li>Where the DPDP Rules require retention of particular personal data, associated traffic data or processing logs, those requirements may apply separately from file-share expiry.</li>
                </ul>
              </TermsSection>

              <TermsSection id="security-encryption" number="7" title="Security & Encryption" icon={LockKeyhole}>
                <p>ZipDrop uses HTTPS/TLS for browser-to-service traffic. Server-stored shared files use server-managed AES-256-GCM encryption at rest. Direct transfers use WebRTC’s encrypted transport between browsers.</p>
                <p>Server-stored shares are not represented as end-to-end encrypted: the service manages the server-side processing needed for the transfer. The four-character code is a convenience access control, not a substitute for protecting highly sensitive material.</p>
                <p className={styles.note}>ZipDrop applies security measures appropriate to the service, but no online service can guarantee that every transfer, device or network will be free from risk.</p>
              </TermsSection>

              <TermsSection id="privacy-rights" number="8" title="Privacy & Your Rights" icon={UserRound}>
                <p>ZipDrop’s <Link href="/privacy">Privacy Policy</Link> explains what information is processed, the purposes for processing, the role of service providers and how to contact us. Personal data is processed only for a lawful, specified purpose or another permitted basis under applicable law.</p>
                <p>Where the DPDP Act applies, Data Principals may have rights including access to information about processing, correction and updating, erasure subject to legal retention, withdrawal of consent where consent is the basis, grievance redressal and nomination. Requests can be sent to <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>; we may need information to identify the request and may retain records where law requires it.</p>
                <p className={styles.sources}><a href={DPDP_ACT_URL} target="_blank" rel="noreferrer">DPDP Act, 2023</a><a href={DPDP_RULES_URL} target="_blank" rel="noreferrer">DPDP Rules, 2025</a><a href={DPDP_CORRIGENDUM_URL} target="_blank" rel="noreferrer">December 2025 corrigendum</a></p>
              </TermsSection>

              <TermsSection id="children-guardians" number="9" title="Children & Guardians" icon={Baby}>
                <p>ZipDrop is not directed to children. Where processing of a child’s personal data is applicable, the DPDP Act and Rules require verifiable parental or lawful-guardian consent and due diligence in the circumstances covered by those provisions. ZipDrop does not currently provide an age or parental-consent verification workflow, so do not use the service for a child’s personal data where that verification is required.</p>
              </TermsSection>

              <TermsSection id="third-party" number="10" title="Third-Party Services & Advertising" icon={Layers}>
                <p>ZipDrop uses third-party infrastructure and processors configured for a deployment, which may include frontend hosting or CDN services, a managed database for share metadata, backend storage, Google Analytics, Vercel Analytics and Speed Insights when enabled, and Google Apps Script for feedback and contact submissions. These providers process information under their own terms and privacy notices.</p>
                <p>Google AdSense is loaded only when the relevant deployment configuration is enabled. Its availability, cookies and advertising choices are governed by Google’s policies; ZipDrop does not promise that advertising is active or that an application will be approved. See the <Link href="/privacy">Privacy Policy</Link> for cookie and analytics details.</p>
              </TermsSection>

              <TermsSection id="grievance-contact" number="11" title="Grievance Redressal & Contact" icon={Mail}>
                <p>For questions about these terms, privacy requests, security concerns or grievances, contact <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> or use the <Link href="/contact">Contact page</Link>. Please do not email files or passwords.</p>
                <p>Where the DPDP Act and Rules apply, a Data Principal should first use the available grievance channel before approaching the Data Protection Board. The Rules refer to a grievance response period not exceeding 90 days for the applicable grievance system; the operative obligations depend on commencement and applicability.</p>
              </TermsSection>

              <TermsSection id="disclaimer" number="12" title="Disclaimer" icon={Info}>
                <p>ZipDrop is provided “as is” and “as available”, without warranties of any kind, whether express or implied, including warranties of merchantability, fitness for a particular purpose and non-infringement. We do not warrant that the service will be uninterrupted, error-free, or that files will be stored, processed or delivered successfully.</p>
              </TermsSection>

              <TermsSection id="limitation" number="13" title="Limitation of Liability" icon={Scale}>
                <p>To the fullest extent permitted by law, ZipDrop is not liable for indirect, incidental, special, consequential or punitive damages, or for lost data, profits or opportunities arising from your use of the service. Because ZipDrop is free, our total liability for a claim is limited to the amount you paid to use it, which is zero. Nothing in these terms limits liability that cannot be limited under applicable law.</p>
              </TermsSection>

              <TermsSection id="changes-termination" number="14" title="Changes & Termination" icon={RefreshCw}>
                <p>We may change, suspend or discontinue any part of ZipDrop at any time. We may update these terms by publishing a new version and changing the date above. Continued use after an update means you accept the updated terms. We may restrict access when necessary to protect the service, users or legal rights.</p>
              </TermsSection>

              <TermsSection id="governing-law" number="15" title="Governing Law" icon={Scale}>
                <p>These terms are governed by the laws of India. Disputes are subject to the jurisdiction of the courts of Mumbai, Maharashtra, without affecting mandatory consumer, privacy or data-protection rights that apply where you live.</p>
              </TermsSection>
            </section>
          </div>
        </div>
      </main>
    </>
  );
}

function TermsSection({
  id,
  number,
  title,
  icon: Icon,
  children,
}: {
  id: string;
  number: string;
  title: string;
  icon: LucideIcon;
  children: ReactNode;
}) {
  return (
    <article id={id} className={styles.section}>
      <span className={styles.sectionIcon} aria-hidden="true"><Icon size={20} strokeWidth={1.8} /></span>
      <h2 className={styles.sectionTitle}>{number}. {title}</h2>
      <div className={styles.sectionBody}>{children}</div>
    </article>
  );
}
