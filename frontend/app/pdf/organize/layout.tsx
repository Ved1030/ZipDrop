import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";
import PdfSeoSection from "@/components/pdf/PdfSeoSection";

const TITLE = "Organize PDF Pages Online";
const DESCRIPTION =
  "Organize PDF pages online with thumbnails. Reorder, rotate or remove pages, then download a new PDF without changing the source file.";

export const metadata: Metadata = toolMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/pdf/organize",
  keywords: [
  "organize pdf pages",
  "reorder pdf pages online",
  "rotate delete pdf pages",
  "zipdrop organize pdf"
],
});

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Organize PDF",
  url: "https://www.getzipdrop.com/pdf/organize",
  applicationCategory: "FileConverter",
  operatingSystem: "Web",
  description: "Free online PDF organize tool. Reorder, rotate, and delete PDF pages visually. No account required.",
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
      { "@type": "ListItem", position: 2, name: "PDF Tools", item: "https://www.getzipdrop.com/conversion#pdf-conversions" },
      { "@type": "ListItem", position: 3, name: "Organize PDF", item: "https://www.getzipdrop.com/pdf/organize" },
    ],
  },
};

export default function OrganizePDFLayout({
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
      <PdfSeoSection kind="organize" />
    </>
  );
}
