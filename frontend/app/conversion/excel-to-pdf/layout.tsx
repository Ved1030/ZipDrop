import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

const TITLE = "Excel to PDF Converter – Free Online XLSX to PDF";
const DESCRIPTION =
  "Convert Excel spreadsheets to PDF online for free with ZipDrop. High-fidelity conversion preserving sheets and formatting. No account required.";

export const metadata: Metadata = toolMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/conversion/excel-to-pdf",
  keywords: [
  "excel to pdf converter",
  "xlsx to pdf online free",
  "spreadsheet to pdf",
  "zipdrop excel to pdf"
],
});

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Excel to PDF Converter",
  url: "https://www.getzipdrop.com/conversion/excel-to-pdf",
  applicationCategory: "FileConverter",
  operatingSystem: "Web",
  description: "Free online Excel to PDF converter. Convert XLSX/XLS to PDF with sheet fidelity. No account required.",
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
      { "@type": "ListItem", position: 3, name: "Excel to PDF", item: "https://www.getzipdrop.com/conversion/excel-to-pdf" },
    ],
  },
};

export default function ExceltoPDFConverterLayout({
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
