import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

const TITLE = "HTML to PDF Converter – Free Online Web Page to PDF";
const DESCRIPTION =
  "Convert HTML pages to PDF documents online for free with ZipDrop. Web page to PDF conversion. No account required.";

export const metadata: Metadata = toolMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/conversion/html-to-pdf",
  keywords: [
  "html to pdf converter",
  "html to pdf online free",
  "web page to pdf",
  "zipdrop html to pdf"
],
});

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "HTML to PDF Converter",
  url: "https://www.getzipdrop.com/conversion/html-to-pdf",
  applicationCategory: "FileConverter",
  operatingSystem: "Web",
  description: "Free online HTML to PDF converter. Convert HTML pages to PDF documents. No account required.",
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
      { "@type": "ListItem", position: 3, name: "HTML to PDF", item: "https://www.getzipdrop.com/conversion/html-to-pdf" },
    ],
  },
};

export default function HTMLtoPDFConverterLayout({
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
