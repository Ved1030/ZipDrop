import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

const TITLE = "PDF to Excel Converter – Free Online XLSX Conversion";
const DESCRIPTION =
  "Convert PDF tables to Excel (XLSX) spreadsheets online for free with ZipDrop. Extract data from PDF to editable Excel format. No account required.";

export const metadata: Metadata = toolMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/conversion/pdf-to-excel",
  keywords: [
  "pdf to excel converter",
  "pdf to xlsx online free",
  "pdf tables to excel",
  "zipdrop pdf to excel"
],
});

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "PDF to Excel Converter",
  url: "https://www.getzipdrop.com/conversion/pdf-to-excel",
  applicationCategory: "FileConverter",
  operatingSystem: "Web",
  description: "Free online PDF to Excel converter. Extract tables from PDF to XLSX spreadsheets. No account required.",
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
      { "@type": "ListItem", position: 3, name: "PDF to Excel", item: "https://www.getzipdrop.com/conversion/pdf-to-excel" },
    ],
  },
};

export default function PDFtoExcelConverterLayout({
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
