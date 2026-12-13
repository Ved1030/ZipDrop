import type { Metadata } from "next";
import PublicPage from "@/components/public/PublicPage";
import HelpCenter from "@/components/public/HelpCenter";
import { SITE_URL } from "@/lib/site";
import { HELP_FAQS } from "@/data/helpFaqs";

export const metadata: Metadata = {
  title: "Help Center – ZipDrop",
  description: "Find answers about ZipDrop file sharing, direct transfers, PDF and document tools, image tools, privacy and troubleshooting.",
  alternates: { canonical: `${SITE_URL}/help` },
  openGraph: { title: "ZipDrop Help Center", description: "Answers for sharing files and using ZipDrop tools.", url: `${SITE_URL}/help`, siteName: "ZipDrop", type: "website", images: ["/og-image.png"] },
};

export default function HelpPage() {
  const structuredData = { "@context": "https://schema.org", "@type": "FAQPage", name: "ZipDrop Help Center", url: `${SITE_URL}/help`, mainEntity: HELP_FAQS.map(([, name, text]) => ({ "@type": "Question", name, acceptedAnswer: { "@type": "Answer", text } })) };
  return <><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} /><PublicPage eyebrow="Help Center" title="How can we help you?" description="Search practical answers about file sharing, direct transfers and ZipDrop’s browser tools." icon="help"><HelpCenter /></PublicPage></>;
}
