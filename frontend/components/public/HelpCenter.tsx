"use client";

import Link from "next/link";
import { ChevronDown, Mail, Search } from "lucide-react";
import { useMemo, useState } from "react";

const FAQS = [
  ["File Sharing", "How does file sharing work?", "Choose files or folders and ZipDrop creates a four-character code. Shares up to 1 GB use temporary encrypted server storage and expire after 15 minutes. Larger shares use a direct browser-to-browser transfer while the sender remains connected."],
  ["File Sharing", "Can I share more than one file?", "Yes. Add multiple files, folders or a mixture of both. ZipDrop keeps folder paths and calculates the combined size before choosing the transfer method."],
  ["Direct Transfers", "What should I do during a direct transfer?", "Keep the sender page open and connected to the internet until the receiver finishes. If the connection is interrupted, the transfer can show a disconnected state and may need to be started again."],
  ["PDF and Document Tools", "Do I need an account to use a tool?", "No account is required. Upload a supported file, choose the available settings and download the generated result when processing completes."],
  ["Image Tools", "Can I edit images in the browser?", "Yes. Image tools such as crop, resize, filters and background removal are available from the Image Tools category."],
  ["Compression", "How long are uploaded files kept?", "Server-side tool processing and stored shares are temporary. A server-stored share expires after 15 minutes, while temporary processing files are cleaned up after the operation."],
  ["Privacy", "Is ZipDrop end-to-end encrypted?", "No. HTTPS protects connections and server-stored shares use server-managed AES-256-GCM encryption. The service processes server-stored files to provide the requested download or tool result."],
  ["Troubleshooting", "What if a file will not upload or process?", "Check the file format and size, refresh the page and try again in a current browser. If the problem continues, contact support with the tool name and steps that led to the issue."],
];

export default function HelpCenter() {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<number | null>(null);
  const filtered = useMemo(() => FAQS.filter(([, question, answer]) => `${question} ${answer}`.toLowerCase().includes(query.toLowerCase())), [query]);

  return (
    <>
      <section className="zd-public-card">
        <div className="zd-help-search"><Search size={18} aria-hidden="true" /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search help topics" aria-label="Search help topics" /></div>
        <div className="zd-faq-list">
          {filtered.length ? filtered.map(([category, question, answer]) => {
            const index = FAQS.findIndex((item) => item[1] === question);
            const expanded = open === index;
            return <article className="zd-faq-item" key={question}><button className="zd-faq-question" type="button" onClick={() => setOpen(expanded ? null : index)} aria-expanded={expanded}><span><small style={{ display: "block", marginBottom: 3, color: "var(--primary-teal)", fontSize: 11, letterSpacing: ".06em", textTransform: "uppercase" }}>{category}</small>{question}</span><ChevronDown size={18} style={{ transform: expanded ? "rotate(180deg)" : undefined, flex: "0 0 auto" }} aria-hidden="true" /></button>{expanded ? <p className="zd-faq-answer">{answer}</p> : null}</article>;
          }) : <p className="zd-form-hint">No help topics matched that search.</p>}
        </div>
      </section>
      <div className="zd-public-cta"><Link href="/contact" className="zd-public-button"><Mail size={17} aria-hidden="true" /> Contact support</Link><Link href="/feedback" className="zd-public-button secondary">Send feedback</Link></div>
    </>
  );
}
