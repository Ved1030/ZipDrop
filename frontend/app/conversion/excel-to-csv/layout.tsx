import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

const TITLE = "Excel to CSV Converter – Free Online XLSX to CSV";
const DESCRIPTION =
  "Convert Excel spreadsheets to CSV format online for free with ZipDrop. XLSX/XLS to CSV conversion. No account required.";

export const metadata: Metadata = toolMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/conversion/excel-to-csv",
  keywords: [
  "excel to csv converter",
  "xlsx to csv online free",
  "spreadsheet to csv",
  "zipdrop excel to csv"
],
});

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Excel to CSV Converter",
  url: "https://www.getzipdrop.com/conversion/excel-to-csv",
  applicationCategory: "FileConverter",
  operatingSystem: "Web",
  description: "Free online Excel to CSV converter. Convert spreadsheets to CSV format. No account required.",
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
      { "@type": "ListItem", position: 3, name: "Excel to CSV", item: "https://www.getzipdrop.com/conversion/excel-to-csv" },
    ],
  },
};

export default function ExceltoCSVConverterLayout({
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
