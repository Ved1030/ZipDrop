import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import {
  Archive,
  ArrowLeftRight,
  ArrowRight,
  BookOpen,
  CircleHelp,
  Download,
  Eye,
  FileInput,
  FileOutput,
  FileText,
  Image as ImageIcon,
  Lightbulb,
  ListChecks,
  Settings2,
  ShieldCheck,
  Type,
  Upload,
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

function stepIcon(index: number) {
  return [Upload, Settings2, Eye, Download][index % 4];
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
  const stepColumns = Math.max(1, steps.length);
  const tabletStepColumns = Math.min(stepColumns, 2);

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
          style={{
            "--step-columns": stepColumns,
            "--step-columns-tablet": tabletStepColumns,
          } as CSSProperties}
        >
          {steps.map((step, index) => {
            const Icon = stepIcon(index);
            return (
              <li key={step} className={styles.step}>
                <div className={styles.stepTop}>
                  <span className={styles.stepNumber}>{index + 1}</span>
                  <Icon className={styles.stepIcon} size={18} aria-hidden="true" />
                </div>
                <p className={styles.stepText}>{step}</p>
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
