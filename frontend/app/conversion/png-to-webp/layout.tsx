import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

const TITLE = "PNG to WEBP Converter – Free Online, Transparency Preserved";
const DESCRIPTION =
  "Convert PNG images to modern WEBP format online for free with ZipDrop. Transparency preserved. No account required.";

export const metadata: Metadata = toolMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/conversion/png-to-webp",
  keywords: [
  "png to webp converter",
  "png to webp online free",
  "png to webp transparency",
  "zipdrop png to webp"
],
});

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "PNG to WEBP Converter",
  url: "https://www.getzipdrop.com/conversion/png-to-webp",
  applicationCategory: "ImageConverter",
  operatingSystem: "Web",
  description: "Free online PNG to WEBP converter. Convert PNG to WEBP with transparency. No account required.",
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
      { "@type": "ListItem", position: 3, name: "PNG to WEBP", item: "https://www.getzipdrop.com/conversion/png-to-webp" },
    ],
  },
};

export default function PNGtoWEBPConverterLayout({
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
