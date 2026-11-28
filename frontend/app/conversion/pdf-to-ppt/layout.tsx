import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

const TITLE = "PDF to PowerPoint Converter – Free Online PPTX Conversion";
const DESCRIPTION =
  "Convert PDF pages to editable PowerPoint (PPTX) slides online for free with ZipDrop. Preserve layout and formatting. No account required.";

export const metadata: Metadata = toolMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/conversion/pdf-to-ppt",
  keywords: [
  "pdf to powerpoint converter",
  "pdf to pptx online free",
  "pdf to editable slides",
  "zipdrop pdf to ppt"
],
});

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "PDF to PowerPoint Converter",
  url: "https://www.getzipdrop.com/conversion/pdf-to-ppt",
  applicationCategory: "FileConverter",
  operatingSystem: "Web",
  description: "Free online PDF to PowerPoint converter. Convert PDF pages to editable PPTX slides. No account required.",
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
      { "@type": "ListItem", position: 3, name: "PDF to PowerPoint", item: "https://www.getzipdrop.com/conversion/pdf-to-ppt" },
    ],
  },
};

export default function PDFtoPowerPointConverterLayout({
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
