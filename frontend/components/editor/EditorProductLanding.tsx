import Link from "next/link";
import { ArrowRight, FileText } from "lucide-react";
import Navbar from "@/components/Navbar";
import { FAQAccordion } from "@/components/FAQ";
import { EDITOR_PRODUCTS } from "@/data/editorContent";
import { SITE_URL } from "@/lib/site";
import styles from "./EditorLanding.module.css";

export default function EditorProductLanding({ kind }: { kind: "pdf" | "word" }) {
  const content = EDITOR_PRODUCTS[kind];
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [{
      "@type": "SoftwareApplication", "@id": SITE_URL + content.path + "#application",
      name: "ZipDrop " + content.name, url: SITE_URL + content.path,
      description: content.description, applicationCategory: "DocumentEditor", operatingSystem: "Web",
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      featureList: content.features.map(([title]) => title),
    }, {
      "@type": "BreadcrumbList", itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL + "/" },
        { "@type": "ListItem", position: 2, name: "Online Editors", item: SITE_URL + "/editor" },
        { "@type": "ListItem", position: 3, name: content.name, item: SITE_URL + content.path },
      ],
    }, {
      "@type": "FAQPage", "@id": SITE_URL + content.path + "#faq",
      mainEntity: content.faqs.map(([question, answer]) => ({
        "@type": "Question", name: question, acceptedAnswer: { "@type": "Answer", text: answer },
      })),
    }],
  };
  return <div className={styles.page}>
    <Navbar />
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }} />
    <main className={styles.main}>
      <div className={styles.badge}><FileText size={22} aria-hidden="true" />{content.name}</div>
      <h1>{content.h1}</h1>
      <p className={styles.intro}>{content.description}</p>
      <div style={{ display: "flex", justifyContent: "center", marginTop: 24 }}>
        <Link href={content.launch} prefetch={false} className={styles.button}>{content.cta}<ArrowRight size={20} aria-hidden="true" /></Link>
      </div>
      <section className={styles.infoSection} aria-labelledby={kind + "-features"}>
        <div className={styles.sectionHeading}><h2 id={kind + "-features"}>What you can do with the {content.name}</h2></div>
        <div className={styles.infoPanel}><p>{content.intro}</p></div>
        <div className={styles.stepGrid} style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", marginTop: 20 }}>
          {content.features.map(([title, description]) => <article key={title} className={styles.stepCard}><h3>{title}</h3><p>{description}</p></article>)}
        </div>
      </section>
      <section className={styles.infoSection} aria-labelledby={kind + "-steps"}>
        <div className={styles.sectionHeading}><h2 id={kind + "-steps"}>How to {kind === "pdf" ? "edit a PDF" : "edit a Word document"} online</h2></div>
        <div className={styles.stepGrid}>
          {content.steps.map(([title, description], index) => <article key={title} className={styles.stepCard}><div className={styles.stepTop}><span className={styles.stepNumber}>0{index + 1}</span></div><h3>{title}</h3><p>{description}</p></article>)}
        </div>
        <p className={styles.formatNote}><strong>Features and limitations:</strong> {content.limitations}</p>
        <p className={styles.formatNote}><strong>Processing and recovery:</strong> {content.privacy} <Link href="/privacy-policy" style={{ color: "var(--primary-teal)" }}>Read the Privacy Policy.</Link></p>
      </section>
      <section className={styles.faqSection} aria-labelledby={kind + "-faq-heading"}>
        <div className={styles.sectionHeading}><h2 id={kind + "-faq-heading"}>Frequently asked questions</h2></div>
        <FAQAccordion idPrefix={kind + "-editor-public"} items={content.faqs.map(([question, answer]) => ({ question, answer }))} />
      </section>
      <section className={styles.infoSection} aria-labelledby={kind + "-related"}>
        <div className={styles.sectionHeading}><h2 id={kind + "-related"}>Related tools and guides</h2></div>
        <nav className={styles.infoPanel} aria-label="Related tools and guides" style={{ display: "flex", flexWrap: "wrap", gap: "16px 24px" }}>
          {content.links.map(([label, href]) => <Link href={href} key={href} style={{ color: "var(--primary-teal)", fontWeight: 600 }}>{label}</Link>)}
          <Link href={kind === "pdf" ? "/word-editor" : "/pdf-editor"} style={{ color: "var(--primary-teal)", fontWeight: 600 }}>{kind === "pdf" ? "Word Editor features" : "PDF Editor features"}</Link>
        </nav>
      </section>
    </main>
  </div>;
}
