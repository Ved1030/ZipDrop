import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";
import PdfSeoSection from "@/components/pdf/PdfSeoSection";

const TITLE = "Split PDF Files Online";
const DESCRIPTION =
  "Split PDF files online by page ranges, every N pages or one page per file, then download the generated documents in your browser.";

export const metadata: Metadata = toolMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/pdf/split",
  keywords: [
  "split pdf online free",
  "split pdf by page range",
  "split pdf into multiple files",
  "zipdrop split pdf"
],
});

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Split PDF",
  url: "https://www.getzipdrop.com/pdf/split",
  applicationCategory: "FileConverter",
  operatingSystem: "Web",
  description: "Free online PDF split tool. Split a PDF into multiple documents by page ranges. No account required.",
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD",
    availability: "https://schema.org/InStock",
  },
  creator: {
    "@type": "Organization",
    name: "ZipDrop",
    url: "https://www.getzipdrop.com",
  },
  breadcrumb: {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://www.getzipdrop.com" },
      { "@type": "ListItem", position: 2, name: "PDF Tools", item: "https://www.getzipdrop.com/conversion#pdf-conversions" },
      { "@type": "ListItem", position: 3, name: "Split PDF", item: "https://www.getzipdrop.com/pdf/split" },
    ],
  },
};

export default function SplitPDFLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      {children}
      <PdfSeoSection kind="split" />
    </>
  );
}
