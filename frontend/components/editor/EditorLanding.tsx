import Link from 'next/link';
import {ArrowRight,Check,FileText,PenLine} from 'lucide-react';
import Navbar from '@/components/Navbar';
import styles from './EditorLanding.module.css';

export default function EditorLanding(){
 return <div className={styles.page}><Navbar/><main className={styles.main}>
  <div className={styles.badge}><PenLine size={22} aria-hidden="true"/>ZipDrop Editor</div>
  <h1>Choose Your Editor</h1>
  <p className={styles.intro}>Work with documents the way you need — edit Word files or PDF files online<br className={styles.desktopBreak}/> with a powerful and easy editor.</p>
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
 </main></div>;
}
