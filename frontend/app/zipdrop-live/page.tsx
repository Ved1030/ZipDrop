import type { Metadata } from "next";
import Link from "next/link";
import { Users, Zap, KeyRound, ShieldCheck, Clock, Download, ArrowRight } from "lucide-react";
import Navbar from "@/components/Navbar";
import { toolMetadata, softwareApplicationJsonLd, webPageJsonLd, breadcrumbJsonLd } from "@/lib/seo";
import { collaborationEnabled } from "@/lib/collaboration/client";
import styles from "./zipdrop-live.module.css";

const TITLE = "ZipDrop Live – Real-Time Collaborative Word Editor";
const DESCRIPTION =
  "Edit Word documents together online in real time. ZipDrop Live uses a six-digit code with host approval — no account, email or sign-up required.";
const PATH = "/zipdrop-live";

export const metadata: Metadata = toolMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: PATH,
  keywords: [
    "online collaborative word editor",
    "real-time document editing",
    "collaborative editing without sign-up",
    "edit word documents together online",
    "six-digit code collaboration",
    "online document collaboration",
    "ZipDrop Live",
  ],
});

const BENEFITS = [
  { icon: Users, title: "No account or email", text: "Start or join a session with no sign-up, account or email address." },
  { icon: Zap, title: "Real-time editing", text: "Everyone's changes sync live as you type, so you always see the latest document." },
  { icon: KeyRound, title: "Six-digit codes", text: "Invite collaborators by sharing a simple six-digit collaboration code." },
  { icon: ShieldCheck, title: "Host approval", text: "The host approves each person before they can enter the shared workspace." },
  { icon: Clock, title: "Temporary workspaces", text: "Shared workspaces are temporary and kept for up to 24 hours." },
  { icon: Download, title: "Download your copy", text: "Download the edited document at any time; your private draft stays independent." },
];

const STEPS = [
  { n: 1, title: "Open the editor", text: "Open a Word document in the ZipDrop editor and choose Collaborate to create a workspace." },
  { n: 2, title: "Share the code", text: "Send the six-digit collaboration code to the people you want to edit with." },
  { n: 3, title: "Approve collaborators", text: "As the host, approve each person who enters the code before they can join." },
  { n: 4, title: "Edit and download", text: "Edit the document together in real time, then download or keep a private copy." },
];

const FAQS = [
  { q: "Do I need an account to collaborate?", a: "No. ZipDrop Live needs no account, email address or sign-up. You start a session from the editor and share a six-digit code." },
  { q: "How do people join a collaboration?", a: "They open ZipDrop Live, enter the six-digit collaboration code, and wait for the host to approve their request to join the workspace." },
  { q: "Is the editing really in real time?", a: "Yes. Everyone connected to the workspace sees each other's changes live as the document is edited." },
  { q: "How long does a shared workspace last?", a: "Shared workspaces are temporary and are kept for up to 24 hours, after which the shared copy is no longer available." },
  { q: "Can I keep a copy of the document?", a: "Yes. You can download the edited document at any time, and your own private draft stays independent of the shared session." },
  { q: "Is ZipDrop Live free?", a: "Yes. Like the rest of ZipDrop, collaborative editing is free to use with no sign-up." },
];

export default function Page() {
  const software = softwareApplicationJsonLd({
    name: "ZipDrop Live",
    path: PATH,
    description: DESCRIPTION,
    applicationCategory: "BusinessApplication",
    featureList: [
      "Real-time collaborative Word editing",
      "Six-digit join codes",
      "Host approval for every collaborator",
      "Temporary workspaces up to 24 hours",
      "No account or email required",
      "Download the edited document",
    ],
  });
  const webPage = webPageJsonLd({ name: "ZipDrop Live", description: DESCRIPTION, path: PATH });
  const breadcrumb = breadcrumbJsonLd(PATH, ["ZipDrop Live"]);

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(software) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(webPage) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumb) }} />
      <Navbar />
      <main className={styles.page}>
        <div className={styles.main}>
          <section className={styles.hero}>
            <span className={styles.eyebrow}><Users size={15} aria-hidden="true" /> ZipDrop Live</span>
            <h1>Edit Word documents together, online and in real time</h1>
            <p className={styles.lead}>
              ZipDrop Live is a free online collaborative Word editor. Start a shared workspace, hand out a
              six-digit code, and edit the same document together in real time — with no account, email
              address or sign-up required.
            </p>
            <div className={styles.ctaRow}>
              <Link href="/editor" className={styles.btnPrimary}>Open the editor <ArrowRight size={17} aria-hidden="true" /></Link>
              {collaborationEnabled && (
                <Link href="/collaboration" className={styles.btnSecondary}>Join with a code</Link>
              )}
            </div>
          </section>

          <section className={styles.section} aria-labelledby="benefits-title">
            <div className={styles.sectionHead}>
              <h2 id="benefits-title">Collaborative editing, without the overhead</h2>
              <p>Everything you need to edit a document together, and nothing you don&apos;t.</p>
            </div>
            <div className={styles.grid}>
              {BENEFITS.map(({ icon: Icon, title, text }) => (
                <div key={title} className={styles.card}>
                  <span className={styles.cardIcon}><Icon size={22} aria-hidden="true" /></span>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              ))}
            </div>
          </section>

          <section className={styles.section} aria-labelledby="how-title">
            <div className={styles.sectionHead}>
              <h2 id="how-title">How real-time document collaboration works</h2>
              <p>Four steps from a private draft to editing together.</p>
            </div>
            <div className={styles.steps}>
              {STEPS.map(({ n, title, text }) => (
                <div key={n} className={styles.step}>
                  <span className={styles.stepNum}>{n}</span>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              ))}
            </div>
          </section>

          <section className={styles.section} aria-labelledby="about-title">
            <div className={styles.sectionHead}>
              <h2 id="about-title">An online collaborative Word editor with no sign-up</h2>
            </div>
            <div className={styles.prose}>
              <p>
                Most collaborative document tools ask everyone to create an account first. ZipDrop Live takes a
                different approach to online document collaboration: the host opens a Word document in
                ZipDrop&apos;s <Link href="/word-editor">online Word editor</Link>, starts a shared workspace, and
                shares a six-digit collaboration code. Anyone with the code can request to join, and the host
                approves each person, so collaborative editing stays invitation-only without any sign-up.
              </p>
              <p>
                Once collaborators are in, edits sync in real time so the whole group always works on the same,
                current version. Shared workspaces are temporary and kept for up to 24 hours, which keeps
                collaboration lightweight and session-based rather than tied to long-lived accounts. When
                you&apos;re done you can download the finished document, and your private draft remains
                independent of the shared session.
              </p>
              <p>
                ZipDrop Live sits alongside ZipDrop&apos;s other browser tools: the{" "}
                <Link href="/editor">online editor</Link>, the <Link href="/pdf-editor">PDF editor</Link>,{" "}
                <Link href="/document-tools">document tools</Link> and quick{" "}
                <Link href="/">file sharing with a four-character code</Link>. You can also read our{" "}
                <Link href="/blog">guides</Link> for more ways to work with documents online.
              </p>
            </div>
          </section>

          <section className={styles.section} aria-labelledby="faq-title">
            <div className={styles.sectionHead}>
              <h2 id="faq-title">Frequently asked questions</h2>
            </div>
            <div className={styles.faq}>
              {FAQS.map(({ q, a }) => (
                <details key={q}>
                  <summary>{q}</summary>
                  <p>{a}</p>
                </details>
              ))}
            </div>
          </section>

          <section className={styles.section} aria-label="Related tools">
            <div className={styles.related}>
              <Link href="/word-editor" className={styles.relatedLink}>Online Word Editor</Link>
              <Link href="/pdf-editor" className={styles.relatedLink}>PDF Editor</Link>
              <Link href="/document-tools" className={styles.relatedLink}>Document Tools</Link>
              <Link href="/editor" className={styles.relatedLink}>Online Editor</Link>
              <Link href="/" className={styles.relatedLink}>File Sharing</Link>
              <Link href="/blog" className={styles.relatedLink}>Guides</Link>
            </div>
          </section>
        </div>
      </main>
    </>
  );
}
