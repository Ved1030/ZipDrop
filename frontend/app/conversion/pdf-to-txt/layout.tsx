import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

const TITLE = "PDF to Text Converter – Extract Text from PDF Free Online";
const DESCRIPTION =
  "Extract plain text from PDF documents online for free with ZipDrop. Preserve text content and structure. No account required, max 50MB.";

export const metadata: Metadata = toolMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/conversion/pdf-to-txt",
  keywords: [
  "pdf to text converter",
  "extract text from pdf",
  "pdf to txt online free",
  "zipdrop pdf to text"
],
});

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "PDF to Text Converter",
  url: "https://www.getzipdrop.com/conversion/pdf-to-txt",
  applicationCategory: "FileConverter",
  operatingSystem: "Web",
  description: "Free online PDF to Text converter. Extract plain text from PDF documents. No account required.",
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
      { "@type": "ListItem", position: 2, name: "Conversion Tools", item: "https://www.getzipdrop.com/conversion" },
      { "@type": "ListItem", position: 3, name: "PDF to Text", item: "https://www.getzipdrop.com/conversion/pdf-to-txt" },
    ],
  },
};

export default function PDFtoTextConverterLayout({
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
    </>
  );
}
