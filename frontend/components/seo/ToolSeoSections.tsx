import Link from "next/link";
import type { ReactNode } from "react";
import {
  Archive,
  ArrowLeftRight,
  ArrowRight,
  BookOpen,
  CircleHelp,
  Download,
  CircleCheck,
  ClipboardList,
  FileInput,
  FileOutput,
  FileText,
  FileUp,
  GripVertical,
  Image as ImageIcon,
  Lightbulb,
  ListChecks,
  Settings2,
  SlidersHorizontal,
  ShieldCheck,
  Type,
  Wrench,
} from "lucide-react";
import { FAQAccordion } from "@/components/FAQ";
import type { ToolFaq, ToolLink } from "@/data/toolSeoContent";
import styles from "./ToolSeoSections.module.css";

type Pair = readonly [string, string];

export interface ToolSeoSectionsProps {
  slug: string;
  howTitle: string;
  steps: readonly string[];
  usecase: string;
  detailsTitle: string;
  input?: string;
  output?: string;
  settings?: string;
  limitations: string;
  processing?: ReactNode;
  detailsContent?: ReactNode;
  intro?: string;
  faqs: readonly Pair[] | readonly ToolFaq[];
  links: readonly Pair[] | readonly ToolLink[];
  relatedTitle: string;
  faqIdPrefix: string;
}

function isToolLink(link: Pair | ToolLink): link is ToolLink {
  return !Array.isArray(link);
}

function getLink(link: Pair | ToolLink) {
  return isToolLink(link) ? link : { label: link[0], href: link[1] };
}

function getFaq(faq: Pair | ToolFaq) {
  return "question" in faq ? faq : { question: faq[0], answer: faq[1] };
}

function linkDescription(label: string, href: string) {
  if (href.startsWith("/blog/")) return "Read a practical ZipDrop guide.";
  if (href.includes("/conversion/")) return `Convert files with ${label}.`;
  if (href.includes("/compression/")) return `Reduce file size with ${label}.`;
  if (href.includes("/pdf")) return `Work with PDF pages using ${label}.`;
  if (href.includes("/image")) return `Edit images with ${label}.`;
  if (href.includes("/text")) return `Work with text using ${label}.`;
  if (href.includes("/utility")) return `Use ${label} directly in your browser.`;
  if (href === "/#share-receive") return "Share files across devices with ZipDrop.";
  return `Open ${label} in ZipDrop.`;
}

function linkIcon(href: string) {
  if (href.startsWith("/blog/")) return BookOpen;
  if (href.includes("/conversion/")) return ArrowLeftRight;
  if (href.includes("/compression/")) return Archive;
  if (href.includes("/pdf")) return FileText;
  if (href.includes("/image")) return ImageIcon;
  if (href.includes("/text")) return Type;
  if (href.includes("/utility")) return Wrench;
  return FileText;
}

function stepPresentation(step: string) {
  const text = step.trim();
  const subject = text.match(/\b(PDF|DOCX|Word|Excel|PNG|JPG|WEBP|SVG|CSV|ZIP|QR|text|files?)\b/i)?.[0];
  if (/^(drag|reorder|arrange)\b/i.test(text)) {
    return /file|row|order|page/i.test(text)
      ? { title: "Arrange Files", Icon: GripVertical }
      : { title: "Adjust Controls", Icon: SlidersHorizontal };
  }
  const action = text.match(/^(?:choose|click|press|select)\s+(?:the\s+)?(merge|convert|compress|split|extract|generate|download)\b/i)?.[1];
  if (action) {
    const title = action[0].toUpperCase() + action.slice(1).toLowerCase();
    return { title: /download/i.test(text) && action.toLowerCase() !== "download" ? `${title} & Download` : title, Icon: CircleCheck };
  }
  if (/^(upload|add|open|paste|enter|type|select a file|choose a file)\b/i.test(text)) {
    const input = subject ? (subject.toLowerCase() === "text" ? "Text" : subject) : "Input";
    return { title: /^(paste|enter|type)/i.test(text) ? `Enter ${input}` : `${/^upload/i.test(text) ? "Upload" : "Add"} ${input}`, Icon: FileUp };
  }
  if (/^(download|save|export)\b/i.test(text)) return { title: "Download Result", Icon: Download };
  if (/^(convert|compress|merge|split|extract|rotate|delete|protect|unlock|generate|create|process|run)\b/i.test(text)) {
    const verb = text.match(/^\w+/)?.[0] ?? "Process";
    return { title: `${verb[0].toUpperCase()}${verb.slice(1).toLowerCase()} & ${/download/i.test(text) ? "Download" : "Review"}`, Icon: CircleCheck };
  }
  if (/^(choose|select|set|adjust|configure|enable|use|specify)\b/i.test(text)) {
    return { title: "Configure Settings", Icon: SlidersHorizontal };
  }
  if (/^(review|check|inspect|preview|verify|copy)\b/i.test(text)) {
    return { title: "Review Result", Icon: ClipboardList };
  }
  return { title: text.split(/[.!?;,]/)[0].split(/\s+/).slice(0, 4).join(" "), Icon: Settings2 };
}

// Keep every instruction visible while presenting the workflow in three stages.
function instructionGroups(steps: readonly string[]) {
  if (steps.length <= 3) return steps.map(step => [step]);
  return [[steps[0]], steps.slice(1, -1), [steps[steps.length - 1]]];
}

export default function ToolSeoSections({
  slug,
  howTitle,
  steps,
  usecase,
  detailsTitle,
  input,
  output,
  settings,
  limitations,
  processing,
  detailsContent,
  intro,
  faqs,
  links,
  relatedTitle,
  faqIdPrefix,
}: ToolSeoSectionsProps) {
  const faqItems = faqs.map(getFaq);
  const relatedLinks = links.map(getLink);
  const featuredRelatedLinks = relatedLinks.slice(0, 3);
  const additionalRelatedLinks = relatedLinks.slice(3);
  const groups = instructionGroups(steps);

  return (
    <div className={styles.section}>
      <section className={styles.panel} aria-labelledby={`${slug}-how`}>
        <h2 id={`${slug}-how`} className={styles.heading}>
          <span className={styles.headingIcon} aria-hidden="true"><ListChecks size={19} /></span>
          {howTitle}
        </h2>
        {intro ? <p className={styles.stepText} style={{ margin: "0 0 14px" }}>{intro}</p> : null}
        <ol
          className={styles.steps}
          data-tool-steps
        >
          {groups.map((group, index) => {
            const { title, Icon } = stepPresentation(group[0]);
            return (
              <li key={group[0]} className={styles.step} data-tone={index}>
                <div className={styles.stepTop}>
                  <span className={styles.stepIcon}><Icon size={25} strokeWidth={1.8} aria-hidden="true" /></span>
                  <span className={styles.stepNumber}>Step {String(index + 1).padStart(2, "0")}</span>
                </div>
                <h3 className={styles.stepTitle}>{title}</h3>
                {group.map((step, part) => <p key={part} className={styles.stepText}>{step}</p>)}
              </li>
            );
          })}
        </ol>
        <p className={styles.useful}>
          <Lightbulb className={styles.usefulIcon} size={19} aria-hidden="true" />
          <span><strong>Useful for:</strong> {usecase}</span>
        </p>
      </section>

      <section className={styles.panel} aria-labelledby={`${slug}-details`}>
        <h2 id={`${slug}-details`} className={styles.heading}>
          <span className={styles.headingIcon} aria-hidden="true"><ShieldCheck size={19} /></span>
          {detailsTitle}
        </h2>
        {detailsContent ? (
          <div className={styles.detailContent}>{detailsContent}</div>
        ) : (
          <>
            <div className={styles.formatGrid}>
              <div className={styles.formatCard}>
                <div className={styles.formatCardHeader}><FileInput size={17} aria-hidden="true" /> Input:</div>
                <p>{input}.</p>
              </div>
              <div className={styles.formatCard}>
                <div className={styles.formatCardHeader}><FileOutput size={17} aria-hidden="true" /> Output:</div>
                <p>{output}.</p>
              </div>
            </div>
            <div className={styles.detailContent}>
              <p><strong>Available controls:</strong> {settings}</p>
              <p>{limitations}</p>
              {processing ? <p>{processing}</p> : null}
            </div>
          </>
        )}
      </section>

      <section className={styles.panel} aria-labelledby={`${slug}-faq-heading`}>
        <h2 id={`${slug}-faq-heading`} className={styles.heading}>
          <span className={styles.headingIcon} aria-hidden="true"><CircleHelp size={19} /></span>
          Frequently asked questions
        </h2>
        <FAQAccordion idPrefix={faqIdPrefix} items={faqItems} />
      </section>

      <section className={styles.panel} aria-labelledby={`${slug}-related`}>
        <h2 id={`${slug}-related`} className={styles.heading}>
          <span className={styles.headingIcon} aria-hidden="true"><BookOpen size={19} /></span>
          {relatedTitle}
        </h2>
        <nav className={styles.relatedGrid} aria-label={`${howTitle} related resources`}>
          {featuredRelatedLinks.map(({ label, href }) => {
            const Icon = linkIcon(href);
            return (
              <Link href={href} key={`${label}-${href}`} className={styles.relatedCard}>
                <span className={styles.relatedIcon} aria-hidden="true"><Icon size={18} /></span>
                <span className={styles.relatedCopy}>
                  <span className={styles.relatedTitle}>{label}</span>
                  <span className={styles.relatedDescription}>{linkDescription(label, href)}</span>
                </span>
                <ArrowRight className={styles.relatedArrow} size={18} aria-hidden="true" />
              </Link>
            );
          })}
        </nav>
        {additionalRelatedLinks.length > 0 ? (
          <nav className={styles.secondaryLinks} aria-label={`${howTitle} additional resources`}>
            {additionalRelatedLinks.map(({ label, href }) => (
              <Link href={href} key={`${label}-${href}`} className={styles.secondaryLink}>{label}</Link>
            ))}
          </nav>
        ) : null}
      </section>
    </div>
  );
}
