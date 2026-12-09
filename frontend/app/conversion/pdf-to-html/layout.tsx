import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

const TITLE = "PDF to HTML Converter Online";
const DESCRIPTION =
  "Convert PDF files to clean HTML online with ZipDrop. Download structured HTML from your document without installing software or creating an account.";

export const metadata: Metadata = toolMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/conversion/pdf-to-html",
  keywords: [
  "pdf to html converter",
  "pdf to html online free",
  "pdf to structured html",
  "zipdrop pdf to html"
],
});

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "PDF to HTML Converter",
  url: "https://www.getzipdrop.com/conversion/pdf-to-html",
  applicationCategory: "FileConverter",
  operatingSystem: "Web",
  description: DESCRIPTION,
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
      { "@type": "ListItem", position: 3, name: "PDF to HTML", item: "https://www.getzipdrop.com/conversion/pdf-to-html" },
    ],
  },
};

export default function PDFtoHTMLConverterLayout({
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
