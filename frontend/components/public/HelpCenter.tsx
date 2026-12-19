"use client";

import Link from "next/link";
import { ChevronDown, Mail, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { HELP_FAQS } from "@/data/helpFaqs";

export default function HelpCenter() {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<number | null>(null);
  const filtered = useMemo(() => HELP_FAQS.filter(([, question, answer]) => `${question} ${answer}`.toLowerCase().includes(query.toLowerCase())), [query]);

  return (
    <>
      <section className="zd-public-card">
        <div className="zd-help-search"><Search size={18} aria-hidden="true" /><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search help topics" aria-label="Search help topics" /></div>
        <div className="zd-faq-list">
          {filtered.length ? filtered.map(([category, question, answer, link]) => {
            const index = HELP_FAQS.findIndex((item) => item[1] === question);
            const expanded = open === index;
            return <article className="zd-faq-item" key={question}><button className="zd-faq-question" id={`help-question-${index}`} aria-controls={`help-answer-${index}`} type="button" onClick={() => setOpen(expanded ? null : index)} aria-expanded={expanded}><span><small style={{ display: "block", marginBottom: 3, color: "var(--primary-teal)", fontSize: 11, letterSpacing: ".06em", textTransform: "uppercase" }}>{category}</small>{question}</span><ChevronDown size={18} style={{ transform: expanded ? "rotate(180deg)" : undefined, flex: "0 0 auto" }} aria-hidden="true" /></button><p id={`help-answer-${index}`} className="zd-faq-answer" hidden={!expanded}>{answer}{" "}<Link href={link.href} style={{ color: "var(--primary-teal)" }}>{link.text}</Link></p></article>;
          }) : <p className="zd-form-hint">No help topics matched that search.</p>}
        </div>
      </section>
      <div className="zd-public-cta"><Link href="/contact" className="zd-public-button"><Mail size={17} aria-hidden="true" /> Contact support</Link><Link href="/feedback" className="zd-public-button secondary">Send feedback</Link></div>
    </>
  );
}
