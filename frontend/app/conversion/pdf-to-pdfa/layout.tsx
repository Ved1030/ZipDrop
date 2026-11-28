import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

const TITLE = "PDF to PDF/A Converter – Free Online Archival Format";
const DESCRIPTION =
  "Convert PDF to PDF/A archival standard online for free with ZipDrop. Ensure long-term document preservation. No account required.";

export const metadata: Metadata = toolMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/conversion/pdf-to-pdfa",
  keywords: [
  "pdf to pdfa converter",
  "pdf to pdf/a online free",
  "archival pdf format",
  "zipdrop pdf to pdfa"
],
});

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "PDF to PDF/A Converter",
  url: "https://www.getzipdrop.com/conversion/pdf-to-pdfa",
  applicationCategory: "FileConverter",
  operatingSystem: "Web",
  description: "Free online PDF to PDF/A converter. Convert PDF to archival PDF/A standard. No account required.",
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
      { "@type": "ListItem", position: 3, name: "PDF to PDF/A", item: "https://www.getzipdrop.com/conversion/pdf-to-pdfa" },
    ],
  },
};

export default function PDFtoPDFAConverterLayout({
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
