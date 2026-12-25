import Link from 'next/link';
import {ArrowRight,BookOpen,Check,CheckCircle2,Download,FileText,ImageIcon,PenLine,WandSparkles} from 'lucide-react';
import Navbar from '@/components/Navbar';
import styles from './EditorLanding.module.css';
import RecommendedTools from '@/components/recommendations/RecommendedTools';
import { FAQAccordion } from '@/components/FAQ';
import SiteFooter from '@/components/SiteFooter';
import { EDITOR_DIRECTORY, EDITOR_DIRECTORY_FAQS } from '@/data/editorContent';
import { SITE_URL } from '@/lib/site';
import { collaborationEnabled } from '@/lib/collaboration/client';
import LiveLandingBanner from '@/components/collaboration/LiveLandingBanner';

const STEPS = [
  {
    title: 'Open Your File',
    body: 'Choose the PDF, Word or Image Editor, then open a supported file or start a Word draft.',
    icon: BookOpen,
  },
  {
    title: 'Edit & Format',
    body: "Use the selected editor's text, image, annotation or document-formatting controls.",
    icon: WandSparkles,
  },
  {
    title: 'Review Your Changes',
    body: 'Review the document and use the export controls when the changes are complete.',
    icon: CheckCircle2,
  },
  {
    title: 'Export & Download',
    body: "Download the PDF or use the Word Editor's available document export formats.",
    icon: Download,
  },
] as const;

const FAQS = EDITOR_DIRECTORY_FAQS;
const FAQ_JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [{
    "@type": "SoftwareApplication", name: "ZipDrop PDF, Word and Image Editors", url: SITE_URL + "/editor",
    description: EDITOR_DIRECTORY.description, applicationCategory: "DocumentEditor", operatingSystem: "Web",
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    featureList: ["Native editing of supported PDF text", "PDF annotations and page organization", "Word document editing", "Supported images and tables", "Document download and export"],
  }, {
    "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL + "/" },
      { "@type": "ListItem", position: 2, name: "Online Editors", item: SITE_URL + "/editor" },
    ],
  }, {
    "@type": "FAQPage", mainEntity: FAQS.map(faq => ({
      "@type": "Question", name: faq.question, acceptedAnswer: { "@type": "Answer", text: faq.answer },
    })),
  }],
};

const RECOMMENDED_TOOL_IDS = [
  'pdf-to-word',
  'word-to-pdf',
  'compress-pdf',
  'merge-pdf',
  'split-pdf',
  'protect-pdf',
  'image-editor',
  'pdf-to-jpg',
] as const;

export default function EditorLanding(){
 return <div className={styles.page}><Navbar/><main className={styles.main}>
  <div className={styles.badge}><PenLine size={22} aria-hidden="true"/>ZipDrop Editor</div>
  <h1>{EDITOR_DIRECTORY.h1}</h1>
  <p className={styles.intro}>{EDITOR_DIRECTORY.description}</p>
  {collaborationEnabled && <LiveLandingBanner/>}
  <div className={styles.cards}>
   <section className={`${styles.card} ${styles.word}`} aria-labelledby="word-editor-title">
    <div className={styles.fileIcon} aria-hidden="true"><FileText size={100} strokeWidth={1.3}/><span>W</span></div>
    <h2 id="word-editor-title">Word Editor</h2>
    <p>Create and format Word documents with supported text, images and tables.</p>
    <Link href="/editor?type=word" prefetch={false} className={styles.button}>Open Word Editor<ArrowRight size={20}/></Link>
    <ul className={styles.features}>{['Edit & Format','Insert Elements','Export & Share'].map(text=><li key={text}><Check size={18} aria-hidden="true"/>{text}</li>)}</ul>
    <Link href="/word-editor" style={{ color: 'var(--primary-teal)', fontSize: 13, marginTop: 12 }}>Word Editor features and limitations</Link>
   </section>
   <section className={`${styles.card} ${styles.pdf}`} aria-labelledby="pdf-editor-title">
    <div className={styles.fileIcon} aria-hidden="true"><FileText size={100} strokeWidth={1.3}/><span>PDF</span></div>
    <h2 id="pdf-editor-title">PDF Editor</h2>
    <p>Edit supported PDF text directly, add images, highlight and annotate.</p>
    <Link href="/editor?type=pdf" prefetch={false} className={styles.button}>Open PDF Editor<ArrowRight size={20}/></Link>
    <ul className={styles.features}>{['Edit PDF','Annotate','Export & Share'].map(text=><li key={text}><Check size={18} aria-hidden="true"/>{text}</li>)}</ul>
    <Link href="/pdf-editor" style={{ color: 'var(--primary-teal)', fontSize: 13, marginTop: 12 }}>PDF Editor features and limitations</Link>
   </section>
   <section className={`${styles.card} ${styles.image}`} aria-labelledby="image-editor-title">
    <div className={styles.fileIcon} aria-hidden="true"><ImageIcon size={100} strokeWidth={1.3}/></div>
    <h2 id="image-editor-title">Image Editor</h2>
    <p>Edit and enhance images with crop, resize, rotate, filters, annotations and more.</p>
    <Link href="/image-tools/editor" prefetch={false} className={styles.button}>Open Image Editor<ArrowRight size={20}/></Link>
    <ul className={styles.features}>{['Crop & Resize','Adjust & Filter','Annotate & Export'].map(text=><li key={text}><Check size={18} aria-hidden="true"/>{text}</li>)}</ul>
    <Link href="/image-tools/editor#image-editor-information" style={{ color: 'var(--primary-teal)', fontSize: 13, marginTop: 12 }}>Image Editor features and limitations</Link>
   </section>
  </div>
  <section className={styles.infoSection} aria-labelledby="editor-about-heading">
   <div className={styles.sectionHeading}>
    <p className={styles.eyebrow}>ABOUT THE ONLINE EDITOR</p>
    <h2 id="editor-about-heading">Choose native PDF editing or Word document editing</h2>
   </div>
   <div className={styles.infoPanel}>
    <p>Use the native PDF Editor to change supported PDF text, add annotations, insert images and manage pages without converting the document to Word. Use the Word Editor to create or format supported Word documents, tables and images. If you specifically need a DOCX from a PDF, choose the separate <Link href="/pdf-tools/edit" style={{ color: "var(--primary-teal)" }}>Edit a PDF in Word workflow</Link>. Review changed pages, export warnings and compatibility limitations before sharing.</p>
   </div>
  </section>

  <section className={styles.infoSection} aria-labelledby="editor-steps-heading">
   <div className={styles.sectionHeading}>
    <p className={styles.eyebrow}>A SIMPLE WORKFLOW</p>
    <h2 id="editor-steps-heading">How to Use It</h2>
   </div>
   <div className={styles.stepGrid}>
    {STEPS.map(({title, body, icon: Icon}, index) => (
     <article className={styles.stepCard} key={title}>
      <div className={styles.stepTop}>
       <span className={styles.stepIcon}><Icon size={21} strokeWidth={1.9} aria-hidden="true"/></span>
       <span className={styles.stepNumber}>0{index + 1}</span>
      </div>
      <h3>{title}</h3>
      <p>{body}</p>
     </article>
    ))}
   </div>
   <p className={styles.formatNote}><strong>Supported formats:</strong> The native PDF Editor opens PDFs directly. Word Editor supports DOCX and other available imports, some requiring server conversion. Scanned text, complex fonts and advanced document layouts can have limitations.</p>
  </section>

  <RecommendedTools toolId="word-editor" limit={8} toolIds={RECOMMENDED_TOOL_IDS}/>

  <section className={styles.faqSection} aria-labelledby="editor-faq-heading">
   <script type="application/ld+json" dangerouslySetInnerHTML={{__html: JSON.stringify(FAQ_JSON_LD)}}/>
   <div className={styles.sectionHeading}>
    <p className={styles.eyebrow}>QUESTIONS &amp; ANSWERS</p>
    <h2 id="editor-faq-heading">Frequently Asked Questions</h2>
   </div>
   <FAQAccordion items={FAQS} idPrefix="editor-faq"/>
  </section>
 </main><SiteFooter showOnEditorLanding /></div>;
}
