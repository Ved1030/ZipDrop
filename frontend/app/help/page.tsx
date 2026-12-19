import type { Metadata } from "next";
import PublicPage from "@/components/public/PublicPage";
import HelpCenter from "@/components/public/HelpCenter";
import { SITE_URL } from "@/lib/site";
import { HELP_FAQS, helpAnswerText } from "@/data/helpFaqs";

const TITLE = "File Sharing and Online Tool Help | ZipDrop";
const DESCRIPTION = "Find answers about sharing files, editing documents, converting formats, compressing images and using ZipDrop's online tools.";

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: `${SITE_URL}/help` },
  openGraph: { title: TITLE, description: DESCRIPTION, url: `${SITE_URL}/help`, siteName: "ZipDrop", type: "website", images: ["/og-image.png"] },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: ["/og-image.png"] },
};

export default function HelpPage() {
  const structuredData = { "@context": "https://schema.org", "@type": "FAQPage", name: "ZipDrop Help Center", url: `${SITE_URL}/help`, mainEntity: HELP_FAQS.map((item) => ({ "@type": "Question", name: item[1], acceptedAnswer: { "@type": "Answer", text: helpAnswerText(item) } })) };
  return <><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} /><PublicPage eyebrow="Help Center" title="ZipDrop Help Center" description={DESCRIPTION} icon="help"><HelpCenter /></PublicPage></>;
}
