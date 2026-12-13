import Link from 'next/link';
import {ArrowRight,BookOpen,Check,CheckCircle2,Download,FileText,PenLine,WandSparkles} from 'lucide-react';
import Navbar from '@/components/Navbar';
import styles from './EditorLanding.module.css';
import RecommendedTools from '@/components/recommendations/RecommendedTools';
import { FAQAccordion, type AccordionFaqItem } from '@/components/FAQ';
import SiteFooter from '@/components/SiteFooter';

const STEPS = [
  {
    title: 'Open Your Document',
    body: 'Choose Open Word Editor and select a supported document.',
    icon: BookOpen,
  },
  {
    title: 'Edit & Format',
    body: 'Edit text, formatting, tables and supported inserted elements in the workspace.',
    icon: WandSparkles,
  },
  {
    title: 'Review Your Changes',
    body: 'Review the document and use the export controls when the changes are complete.',
    icon: CheckCircle2,
  },
  {
    title: 'Export & Download',
    body: 'Download a DOCX, PDF, TXT or HTML copy when that format is available for the document.',
    icon: Download,
  },
] as const;

const FAQS: readonly AccordionFaqItem[] = [
  {
    question: 'Can I edit a Word file online without an account?',
    answer: 'Yes. The editor opens supported Word files in the browser without a login.',
  },
  {
    question: 'What can I export after editing?',
    answer: 'The editor supports DOCX export and can provide PDF, TXT or HTML copies for supported document workflows.',
  },
  {
    question: 'Can I edit a PDF directly?',
    answer: 'PDF files are converted to an editable DOCX first, then opened in the Word Editor for changes.',
  },
];

const FAQ_JSON_LD = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: FAQS.map((faq) => ({
    '@type': 'Question',
    name: faq.question,
    acceptedAnswer: { '@type': 'Answer', text: String(faq.answer) },
  })),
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
  <h1>Free Online Word &amp; PDF Editor</h1>
  <p className={styles.intro}>Edit Word documents in your browser with no login. Open a DOCX, make changes and export the result online.<br className={styles.desktopBreak}/> You can also open a PDF workflow from the PDF editor.</p>
  <div className={styles.cards}>
   <section className={`${styles.card} ${styles.word}`} aria-labelledby="word-editor-title">
    <div className={styles.fileIcon} aria-hidden="true"><FileText size={100} strokeWidth={1.3}/><span>W</span></div>
    <h2 id="word-editor-title">Word Editor</h2>
    <p>Create, edit and format Word documents<br className={styles.desktopBreak}/> (.docx, .doc, .txt) easily.</p>
    <Link href="/editor?type=word" className={styles.button}>Open Word Editor<ArrowRight size={20}/></Link>
    <ul className={styles.features}>{['Edit & Format','Insert Elements','Export & Share'].map(text=><li key={text}><Check size={18} aria-hidden="true"/>{text}</li>)}</ul>
   </section>
   <section className={`${styles.card} ${styles.pdf}`} aria-labelledby="pdf-editor-title">
    <div className={styles.fileIcon} aria-hidden="true"><FileText size={100} strokeWidth={1.3}/><span>PDF</span></div>
    <h2 id="pdf-editor-title">PDF Editor</h2>
    <p>View, edit and manage PDF files<br className={styles.desktopBreak}/> (annotate, highlight, add text and images).</p>
    <Link href="/editor?type=pdf" className={styles.button}>Open PDF Editor<ArrowRight size={20}/></Link>
    <ul className={styles.features}>{['Edit PDF','Annotate','Export & Share'].map(text=><li key={text}><Check size={18} aria-hidden="true"/>{text}</li>)}</ul>
   </section>
  </div>
  <section className={styles.infoSection} aria-labelledby="editor-about-heading">
   <div className={styles.sectionHeading}>
    <p className={styles.eyebrow}>ABOUT THE ONLINE EDITOR</p>
    <h2 id="editor-about-heading">Edit Word files online in your browser</h2>
   </div>
   <div className={styles.infoPanel}>
    <p>ZipDrop is a free online document editor for updating supported Word files without installing a desktop application. Open a DOCX or DOC file, edit its text and formatting, insert supported document elements, then export a copy when you are ready. The editor also accepts TXT, Markdown and HTML workflows, while PDF editing starts by converting the PDF into an editable DOCX. Use the editor for a quick wording update, a formatted handout or a document that needs a final review before sharing.</p>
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
   <p className={styles.formatNote}><strong>Supported formats:</strong> DOCX, DOC, TXT, Markdown and HTML are supported directly; PDF files use the PDF-to-DOCX workflow and complex layouts may need review after conversion.</p>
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
