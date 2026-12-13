import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";
import PdfSeoSection from "@/components/pdf/PdfSeoSection";

const TITLE = "Merge PDF Files Online";
const DESCRIPTION =
  "Merge PDF files online with ZipDrop. Reorder up to 10 PDFs, combine them into one document and download the result in your browser.";

export const metadata: Metadata = toolMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/pdf/merge",
  keywords: [
  "merge pdf online free",
  "combine pdf files",
  "merge multiple pdfs",
  "zipdrop merge pdf"
],
});

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Merge PDF",
  url: "https://www.getzipdrop.com/pdf/merge",
  applicationCategory: "FileConverter",
  operatingSystem: "Web",
  description: "Free online PDF merge tool. Combine multiple PDF files into one document. Reorder pages before merging. No account required.",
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
      { "@type": "ListItem", position: 3, name: "Merge PDF", item: "https://www.getzipdrop.com/pdf/merge" },
    ],
  },
};

export default function MergePDFLayout({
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
      <PdfSeoSection kind="merge" />
    </>
  );
}
