import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

const TITLE = "PowerPoint to PDF Converter – Free Online PPTX to PDF";
const DESCRIPTION =
  "Convert PowerPoint presentations to PDF online for free with ZipDrop. Preserve slides and formatting. No account required.";

export const metadata: Metadata = toolMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/conversion/ppt-to-pdf",
  keywords: [
  "powerpoint to pdf converter",
  "pptx to pdf online free",
  "ppt to pdf converter",
  "zipdrop ppt to pdf"
],
});

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "PowerPoint to PDF Converter",
  url: "https://www.getzipdrop.com/conversion/ppt-to-pdf",
  applicationCategory: "FileConverter",
  operatingSystem: "Web",
  description: "Free online PowerPoint to PDF converter. Convert PPTX/PPT to PDF preserving slides. No account required.",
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
      { "@type": "ListItem", position: 3, name: "PowerPoint to PDF", item: "https://www.getzipdrop.com/conversion/ppt-to-pdf" },
    ],
  },
};

export default function PowerPointtoPDFConverterLayout({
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
