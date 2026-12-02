import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

const TITLE = "Online Word Editor – Edit DOCX Documents Free | ZipDrop";
const DESCRIPTION =
  "Edit Word (DOCX) documents online for free. Open a file, make changes in your browser and download it—no account required.";

export const metadata: Metadata = toolMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/editor",
  keywords: [
    "online word editor",
    "edit docx online free",
    "edit word document online without signing up",
    "free online docx editor",
    "zipdrop document editor",
  ],
});

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "ZipDrop Online Word Editor",
  url: "https://www.getzipdrop.com/editor",
  applicationCategory: "DocumentEditor",
  operatingSystem: "Web",
  description:
    "Free online Word (DOCX) document editor. Open a file, make changes in your browser and download it—no account required. Also opens TXT, Markdown, HTML, and converts PDF to editable DOCX.",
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
    "Open TXT, Markdown, HTML",
    "Convert and edit PDF (to DOCX)",
    "Full formatting, images, tables",
    "Track changes",
    "Export to DOCX/PDF",
    "No account required",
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
      <h1 style={{ display: "none" }}>Online Word Editor</h1>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      {children}
    </>
  );
}