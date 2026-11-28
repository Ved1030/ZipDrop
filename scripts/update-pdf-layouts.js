const fs = require('fs');
const path = require('path');

const pdfDir = 'D:\\Projects\\ZipDrop\\frontend\\app\\pdf';

const pdfTools = {
  'merge': {
    title: 'Merge PDF – Combine Multiple PDF Files Online Free',
    description: 'Merge multiple PDF files into one document online for free with ZipDrop. Reorder files before merging, then download the combined PDF. No account required.',
    keywords: ['merge pdf online free', 'combine pdf files', 'merge multiple pdfs', 'zipdrop merge pdf'],
    appCategory: 'FileConverter',
    structuredName: 'Merge PDF',
    structuredDesc: 'Free online PDF merge tool. Combine multiple PDF files into one document. Reorder pages before merging. No account required.',
  },
  'split': {
    title: 'Split PDF – Split PDF Files by Page Range Online Free',
    description: 'Split a PDF into multiple documents online for free with ZipDrop. Split by page ranges, every N pages, or one PDF per page, then download. No account required.',
    keywords: ['split pdf online free', 'split pdf by page range', 'split pdf into multiple files', 'zipdrop split pdf'],
    appCategory: 'FileConverter',
    structuredName: 'Split PDF',
    structuredDesc: 'Free online PDF split tool. Split a PDF into multiple documents by page ranges. No account required.',
  },
  'organize': {
    title: 'Organize PDF Pages – Reorder, Rotate and Delete Pages Online Free',
    description: 'Organize PDF pages online for free with ZipDrop. Reorder pages visually, rotate pages, delete unwanted pages, and download the organized PDF. No account required.',
    keywords: ['organize pdf pages', 'reorder pdf pages online', 'rotate delete pdf pages', 'zipdrop organize pdf'],
    appCategory: 'FileConverter',
    structuredName: 'Organize PDF',
    structuredDesc: 'Free online PDF organize tool. Reorder, rotate, and delete PDF pages visually. No account required.',
  },
};

function generateLayoutContent(toolName, config) {
  const toolPath = `/pdf/${toolName}`;
  const breadcrumbName = config.structuredName;
  
  return `import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

const TITLE = "${config.title}";
const DESCRIPTION =
  "${config.description}";

export const metadata: Metadata = toolMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "${toolPath}",
  keywords: ${JSON.stringify(config.keywords, null, 2)},
});

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "${config.structuredName}",
  url: "https://www.getzipdrop.com${toolPath}",
  applicationCategory: "${config.appCategory}",
  operatingSystem: "Web",
  description: "${config.structuredDesc}",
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
      { "@type": "ListItem", position: 3, name: "${breadcrumbName}", item: "https://www.getzipdrop.com${toolPath}" },
    ],
  },
};

export default function ${config.structuredName.replace(/\s+/g, '')}Layout({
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
`;
}

for (const [toolName, config] of Object.entries(pdfTools)) {
  const layoutPath = path.join(pdfDir, toolName, 'layout.tsx');
  if (fs.existsSync(layoutPath)) {
    const content = generateLayoutContent(toolName, config);
    fs.writeFileSync(layoutPath, content);
    console.log(`Updated: pdf/${toolName}/layout.tsx`);
  } else {
    console.log(`Not found: pdf/${toolName}/layout.tsx`);
  }
}

console.log('Done updating PDF tool layouts.');