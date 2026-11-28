import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

const TITLE = "Online Document Editor – Edit Word, PDF & Text Files Free";
const DESCRIPTION =
  "Edit DOCX, PDF, TXT, Markdown and HTML documents in your browser with ZipDrop's free online editor. Full formatting, images, tables, and collaboration. No account required.";

export const metadata: Metadata = toolMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/editor",
  keywords: [
    "online document editor",
    "edit docx online free",
    "edit pdf online free",
    "markdown editor online",
    "zipdrop document editor",
  ],
});

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "ZipDrop Online Editor",
  url: "https://www.getzipdrop.com/editor",
  applicationCategory: "DocumentEditor",
  operatingSystem: "Web",
  description: "Free online document editor for Word (DOCX), PDF, TXT, Markdown, and HTML files. Edit with full formatting, images, tables, and share edited copies. No account required.",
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
  featureList: [
    "Edit DOCX documents",
    "Convert and edit PDF",
    "Plain text editing",
    "Markdown support",
    "HTML editing",
    "Tables and images",
    "Track changes",
    "Export to DOCX/PDF",
  ],
  breadcrumb: {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://www.getzipdrop.com" },
      { "@type": "ListItem", position: 2, name: "Online Editor", item: "https://www.getzipdrop.com/editor" },
    ],
  },
};

export default function EditorLayout({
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