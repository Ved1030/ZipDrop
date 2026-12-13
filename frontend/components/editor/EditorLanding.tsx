import Link from 'next/link';
import {ArrowRight,Check,FileText,PenLine} from 'lucide-react';
import Navbar from '@/components/Navbar';
import styles from './EditorLanding.module.css';
import ToolSeoSection from '@/components/ToolSeoSection';

export default function EditorLanding(){
 return <div className={styles.page}><Navbar/><main className={styles.main}>
  <div className={styles.badge}><PenLine size={22} aria-hidden="true"/>ZipDrop Editor</div>
  <h1>Online Word Editor — Edit DOCX Online</h1>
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
  <ToolSeoSection
   title="Edit Word files online in your browser"
   intro="ZipDrop is a free online document editor for updating supported Word files without installing a desktop application. Open a DOCX or DOC file, edit its text and formatting, insert supported document elements, then export a copy when you are ready. The editor also accepts TXT, Markdown and HTML workflows, while PDF editing starts by converting the PDF into an editable DOCX. Use the editor for a quick wording update, a formatted handout or a document that needs a final review before sharing."
   steps={["Choose Open Word Editor and select a supported document.", "Edit text, formatting, tables and supported inserted elements in the workspace.", "Review the document and use the export controls when the changes are complete.", "Download a DOCX, PDF, TXT or HTML copy when that format is available for the document."]}
   limits="Supported direct inputs include DOCX, DOC, TXT, Markdown and HTML; PDF files use the PDF-to-DOCX workflow and complex layouts may need review after conversion."
   links={[{label:"Edit PDF online",href:"/pdf-tools/edit"},{label:"Word to PDF",href:"/conversion/word-to-pdf"},{label:"PDF to Word",href:"/conversion/pdf-to-word"},{label:"Edit PDF documents guide",href:"/blog/edit-pdf-documents-online"}]}
   faqs={[{question:"Can I edit a Word file online without an account?",answer:"Yes. The editor opens supported Word files in the browser without a login."},{question:"What can I export after editing?",answer:"The editor supports DOCX export and can provide PDF, TXT or HTML copies for supported document workflows."},{question:"Can I edit a PDF directly?",answer:"PDF files are converted to an editable DOCX first, then opened in the Word Editor for changes."}]}
  />
 </main></div>;
}
