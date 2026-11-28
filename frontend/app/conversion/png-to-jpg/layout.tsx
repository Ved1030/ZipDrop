import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

const TITLE = "PNG to JPG Converter – Free Online, Adjustable Quality";
const DESCRIPTION =
  "Convert PNG images to compressed JPG online for free with ZipDrop. Adjustable quality settings, no account and no software to install.";

export const metadata: Metadata = toolMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/conversion/png-to-jpg",
  keywords: [
    "png to jpg converter",
    "png to jpg online free",
    "convert png to jpg quality",
    "zipdrop png to jpg",
  ],
});

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "PNG to JPG Converter",
  url: "https://www.getzipdrop.com/conversion/png-to-jpg",
  applicationCategory: "ImageConverter",
  operatingSystem: "Web",
  description: "Free online PNG to JPG converter. Convert PNG to compressed JPG with adjustable quality. No account required.",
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
      { "@type": "ListItem", position: 3, name: "PNG to JPG", item: "https://www.getzipdrop.com/conversion/png-to-jpg" },
    ],
  },
};

export default function PngToJpgLayout({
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
