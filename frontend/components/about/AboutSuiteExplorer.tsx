"use client";

import Link from "next/link";
import { useState } from "react";
import { Archive, ArrowRight, CloudUpload, FileImage, FileText, FileType, PenTool, RefreshCw, ShieldCheck, Type, Wrench } from "lucide-react";

type Suite = { name: string; description: string; Icon: typeof Archive; color: string; href: string; tools: string[]; badges: string[] };

const suites: Suite[] = [
  { name: "File Sharing", description: "Share files, folders and text across devices using a four-character code.", Icon: CloudUpload, color: "var(--primary-teal)", href: "/#share-receive", tools: ["File and folder sharing", "Text sharing", "Cross-device transfers"], badges: ["No account", "Temporary sharing"] },
  { name: "PDF Tools", description: "Merge, split, organize, compress, protect and convert PDF documents.", Icon: FileText, color: "#E45B55", href: "/pdf-tools", tools: ["Merge and split PDFs", "Organize and rotate pages", "Protect and convert PDFs"], badges: ["Browser-based", "No watermark"] },
  { name: "Document Tools", description: "Work with supported Word, Excel and PowerPoint documents.", Icon: FileType, color: "#3189D5", href: "/document-tools", tools: ["Word and PDF conversion", "Spreadsheet conversion", "Online document editing"], badges: ["Free tools", "Easy workflow"] },
  { name: "Image Tools", description: "Edit, crop, resize, convert and remove image backgrounds.", Icon: FileImage, color: "#9152D4", href: "/image-tools", tools: ["Image editor", "Crop and resize", "Background remover"], badges: ["Local previews", "Multiple formats"] },
  { name: "Compression Tools", description: "Compress supported PDFs and images, and create or extract ZIP archives.", Icon: Archive, color: "#E58A35", href: "/compression", tools: ["PDF and image compression", "Create ZIP archives", "Extract ZIP archives"], badges: ["Size controls", "Folder support"] },
  { name: "Conversion Tools", description: "Convert between popular document, spreadsheet and image formats.", Icon: RefreshCw, color: "var(--primary-teal)", href: "/conversion", tools: ["PDF conversions", "Document conversions", "Image conversions"], badges: ["Many formats", "Simple output"] },
  { name: "Text Tools", description: "Count, format, compare, sort and transform text.", Icon: Type, color: "#368BD2", href: "/text-tools", tools: ["Word and character counters", "Text comparison", "Formatting utilities"], badges: ["Fast", "No sign-up"] },
  { name: "Utility Tools", description: "Generate QR codes, passwords, file hashes and use encoding utilities.", Icon: Wrench, color: "#8054C8", href: "/utility-tools", tools: ["QR and password generators", "File hash generator", "Base64 and URL utilities"], badges: ["Practical", "Free to use"] },
  { name: "Online Editor", description: "Create and edit Word documents or edit supported PDF content directly, without PDF-to-Word conversion.", Icon: PenTool, color: "#22A765", href: "/editor", tools: ["Word document editing", "Native PDF editing and annotations", "Export supported files"], badges: ["Free editor", "No installation"] },
];

export default function AboutSuiteExplorer() {
  const [selected, setSelected] = useState(0);
  const suite = suites[selected];
  const Icon = suite.Icon;
  return <div className="zd-suite-explorer"><div className="zd-suite-nav" role="tablist" aria-label="ZipDrop tool suites">{suites.map((item, index) => { const NavIcon = item.Icon; return <button key={item.name} type="button" role="tab" aria-selected={selected === index} className={selected === index ? "active" : ""} onMouseEnter={() => setSelected(index)} onFocus={() => setSelected(index)} onClick={() => setSelected(index)}><NavIcon size={18} style={{ color: item.color }} aria-hidden="true" /><span>{item.name}</span><ArrowRight size={15} aria-hidden="true" /></button>; })}</div><div className="zd-suite-preview" role="tabpanel"><div className="zd-suite-preview-icon" style={{ color: suite.color }}><Icon size={30} strokeWidth={1.8} aria-hidden="true" /></div><p className="zd-about-kicker">Selected tool suite</p><h3>{suite.name}</h3><p className="zd-suite-description">{suite.description}</p><div className="zd-suite-tools">{suite.tools.map((tool) => <span key={tool}><ShieldCheck size={15} aria-hidden="true" />{tool}</span>)}</div><div className="zd-suite-badges">{suite.badges.map((badge) => <span key={badge}>{badge}</span>)}</div><Link href={suite.href} className="zd-public-button">Explore {suite.name} <ArrowRight size={17} aria-hidden="true" /></Link></div></div>;
}
