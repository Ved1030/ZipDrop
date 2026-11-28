import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

const TITLE = "CSV to Excel Converter – Free Online CSV to XLSX";
const DESCRIPTION =
  "Convert CSV data to Excel spreadsheets online for free with ZipDrop. CSV to XLSX conversion. No account required.";

export const metadata: Metadata = toolMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/conversion/csv-to-excel",
  keywords: [
  "csv to excel converter",
  "csv to xlsx online free",
  "csv to spreadsheet",
  "zipdrop csv to excel"
],
});

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "CSV to Excel Converter",
  url: "https://www.getzipdrop.com/conversion/csv-to-excel",
  applicationCategory: "FileConverter",
  operatingSystem: "Web",
  description: "Free online CSV to Excel converter. Convert CSV data to XLSX spreadsheets. No account required.",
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
      { "@type": "ListItem", position: 3, name: "CSV to Excel", item: "https://www.getzipdrop.com/conversion/csv-to-excel" },
    ],
  },
};

export default function CSVtoExcelConverterLayout({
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
