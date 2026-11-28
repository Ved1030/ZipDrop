const fs = require('fs');
const path = require('path');

const conversionDir = 'D:\\Projects\\ZipDrop\\frontend\\app\\conversion';
const files = fs.readdirSync(conversionDir);

const toolConfigs = {
  'pdf-to-png': {
    title: 'PDF to PNG Converter – Free Online, Transparency Support',
    description: 'Convert PDF pages to PNG images with transparency support online for free with ZipDrop. High-quality rasterization. No account required.',
    keywords: ['pdf to png converter', 'pdf to png online free', 'pdf pages to png transparency', 'zipdrop pdf to png'],
    appCategory: 'FileConverter',
    structuredName: 'PDF to PNG Converter',
    structuredDesc: 'Free online PDF to PNG converter. Convert PDF pages to PNG with transparency support. No account required.',
  },
  'pdf-to-excel': {
    title: 'PDF to Excel Converter – Free Online XLSX Conversion',
    description: 'Convert PDF tables to Excel (XLSX) spreadsheets online for free with ZipDrop. Extract data from PDF to editable Excel format. No account required.',
    keywords: ['pdf to excel converter', 'pdf to xlsx online free', 'pdf tables to excel', 'zipdrop pdf to excel'],
    appCategory: 'FileConverter',
    structuredName: 'PDF to Excel Converter',
    structuredDesc: 'Free online PDF to Excel converter. Extract tables from PDF to XLSX spreadsheets. No account required.',
  },
  'pdf-to-ppt': {
    title: 'PDF to PowerPoint Converter – Free Online PPTX Conversion',
    description: 'Convert PDF pages to editable PowerPoint (PPTX) slides online for free with ZipDrop. Preserve layout and formatting. No account required.',
    keywords: ['pdf to powerpoint converter', 'pdf to pptx online free', 'pdf to editable slides', 'zipdrop pdf to ppt'],
    appCategory: 'FileConverter',
    structuredName: 'PDF to PowerPoint Converter',
    structuredDesc: 'Free online PDF to PowerPoint converter. Convert PDF pages to editable PPTX slides. No account required.',
  },
  'pdf-to-txt': {
    title: 'PDF to Text Converter – Extract Text from PDF Free Online',
    description: 'Extract plain text from PDF documents online for free with ZipDrop. Preserve text content and structure. No account required, max 50MB.',
    keywords: ['pdf to text converter', 'extract text from pdf', 'pdf to txt online free', 'zipdrop pdf to text'],
    appCategory: 'FileConverter',
    structuredName: 'PDF to Text Converter',
    structuredDesc: 'Free online PDF to Text converter. Extract plain text from PDF documents. No account required.',
  },
  'pdf-to-html': {
    title: 'PDF to HTML Converter – Free Online, Layout Preserved',
    description: 'Convert PDF to structured HTML with layout preservation online for free with ZipDrop. No account required.',
    keywords: ['pdf to html converter', 'pdf to html online free', 'pdf to structured html', 'zipdrop pdf to html'],
    appCategory: 'FileConverter',
    structuredName: 'PDF to HTML Converter',
    structuredDesc: 'Free online PDF to HTML converter. Convert PDF to structured HTML with layout preservation. No account required.',
  },
  'pdf-to-pdfa': {
    title: 'PDF to PDF/A Converter – Free Online Archival Format',
    description: 'Convert PDF to PDF/A archival standard online for free with ZipDrop. Ensure long-term document preservation. No account required.',
    keywords: ['pdf to pdfa converter', 'pdf to pdf/a online free', 'archival pdf format', 'zipdrop pdf to pdfa'],
    appCategory: 'FileConverter',
    structuredName: 'PDF to PDF/A Converter',
    structuredDesc: 'Free online PDF to PDF/A converter. Convert PDF to archival PDF/A standard. No account required.',
  },
  'word-to-txt': {
    title: 'Word to Text Converter – Free Online DOCX to TXT',
    description: 'Extract plain text from Word documents online for free with ZipDrop. Convert DOCX/DOC to TXT. No account required.',
    keywords: ['word to text converter', 'docx to txt online free', 'word to plain text', 'zipdrop word to txt'],
    appCategory: 'FileConverter',
    structuredName: 'Word to Text Converter',
    structuredDesc: 'Free online Word to Text converter. Extract plain text from Word documents. No account required.',
  },
  'word-to-html': {
    title: 'Word to HTML Converter – Free Online DOCX to Clean HTML',
    description: 'Convert Word documents to clean HTML online for free with ZipDrop. DOCX to HTML conversion. No account required.',
    keywords: ['word to html converter', 'docx to html online free', 'word document to html', 'zipdrop word to html'],
    appCategory: 'FileConverter',
    structuredName: 'Word to HTML Converter',
    structuredDesc: 'Free online Word to HTML converter. Convert DOCX to clean HTML. No account required.',
  },
  'excel-to-pdf': {
    title: 'Excel to PDF Converter – Free Online XLSX to PDF',
    description: 'Convert Excel spreadsheets to PDF online for free with ZipDrop. High-fidelity conversion preserving sheets and formatting. No account required.',
    keywords: ['excel to pdf converter', 'xlsx to pdf online free', 'spreadsheet to pdf', 'zipdrop excel to pdf'],
    appCategory: 'FileConverter',
    structuredName: 'Excel to PDF Converter',
    structuredDesc: 'Free online Excel to PDF converter. Convert XLSX/XLS to PDF with sheet fidelity. No account required.',
  },
  'excel-to-csv': {
    title: 'Excel to CSV Converter – Free Online XLSX to CSV',
    description: 'Convert Excel spreadsheets to CSV format online for free with ZipDrop. XLSX/XLS to CSV conversion. No account required.',
    keywords: ['excel to csv converter', 'xlsx to csv online free', 'spreadsheet to csv', 'zipdrop excel to csv'],
    appCategory: 'FileConverter',
    structuredName: 'Excel to CSV Converter',
    structuredDesc: 'Free online Excel to CSV converter. Convert spreadsheets to CSV format. No account required.',
  },
  'ppt-to-pdf': {
    title: 'PowerPoint to PDF Converter – Free Online PPTX to PDF',
    description: 'Convert PowerPoint presentations to PDF online for free with ZipDrop. Preserve slides and formatting. No account required.',
    keywords: ['powerpoint to pdf converter', 'pptx to pdf online free', 'ppt to pdf converter', 'zipdrop ppt to pdf'],
    appCategory: 'FileConverter',
    structuredName: 'PowerPoint to PDF Converter',
    structuredDesc: 'Free online PowerPoint to PDF converter. Convert PPTX/PPT to PDF preserving slides. No account required.',
  },
  'csv-to-excel': {
    title: 'CSV to Excel Converter – Free Online CSV to XLSX',
    description: 'Convert CSV data to Excel spreadsheets online for free with ZipDrop. CSV to XLSX conversion. No account required.',
    keywords: ['csv to excel converter', 'csv to xlsx online free', 'csv to spreadsheet', 'zipdrop csv to excel'],
    appCategory: 'FileConverter',
    structuredName: 'CSV to Excel Converter',
    structuredDesc: 'Free online CSV to Excel converter. Convert CSV data to XLSX spreadsheets. No account required.',
  },
  'images-to-pdf': {
    title: 'Images to PDF Converter – Free Online, Combine Multiple Images',
    description: 'Combine multiple images into a single PDF document online for free with ZipDrop. JPG, PNG, WEBP to PDF. No account required.',
    keywords: ['images to pdf converter', 'combine images to pdf', 'jpg png to pdf online', 'zipdrop images to pdf'],
    appCategory: 'FileConverter',
    structuredName: 'Images to PDF Converter',
    structuredDesc: 'Free online Images to PDF converter. Combine multiple images into a single PDF. No account required.',
  },
  'jpg-to-pdf': {
    title: 'JPG to PDF Converter – Free Online Image to PDF',
    description: 'Convert JPG images to PDF documents online for free with ZipDrop. High-quality image to PDF conversion. No account required.',
    keywords: ['jpg to pdf converter', 'jpg to pdf online free', 'image to pdf converter', 'zipdrop jpg to pdf'],
    appCategory: 'FileConverter',
    structuredName: 'JPG to PDF Converter',
    structuredDesc: 'Free online JPG to PDF converter. Convert JPG images to PDF documents. No account required.',
  },
  'png-to-pdf': {
    title: 'PNG to PDF Converter – Free Online Image to PDF',
    description: 'Convert PNG images to PDF documents online for free with ZipDrop. High-quality image to PDF conversion with transparency. No account required.',
    keywords: ['png to pdf converter', 'png to pdf online free', 'image to pdf converter', 'zipdrop png to pdf'],
    appCategory: 'FileConverter',
    structuredName: 'PNG to PDF Converter',
    structuredDesc: 'Free online PNG to PDF converter. Convert PNG images to PDF documents with transparency. No account required.',
  },
  'txt-to-pdf': {
    title: 'Text to PDF Converter – Free Online TXT to PDF',
    description: 'Convert plain text files to PDF documents online for free with ZipDrop. TXT to PDF conversion. No account required.',
    keywords: ['text to pdf converter', 'txt to pdf online free', 'plain text to pdf', 'zipdrop txt to pdf'],
    appCategory: 'FileConverter',
    structuredName: 'Text to PDF Converter',
    structuredDesc: 'Free online Text to PDF converter. Convert plain text files to PDF documents. No account required.',
  },
  'html-to-pdf': {
    title: 'HTML to PDF Converter – Free Online Web Page to PDF',
    description: 'Convert HTML pages to PDF documents online for free with ZipDrop. Web page to PDF conversion. No account required.',
    keywords: ['html to pdf converter', 'html to pdf online free', 'web page to pdf', 'zipdrop html to pdf'],
    appCategory: 'FileConverter',
    structuredName: 'HTML to PDF Converter',
    structuredDesc: 'Free online HTML to PDF converter. Convert HTML pages to PDF documents. No account required.',
  },
  'rtf-to-word': {
    title: 'RTF to Word Converter – Free Online RTF to DOCX',
    description: 'Convert Rich Text Format files to Word documents online for free with ZipDrop. RTF to DOCX conversion. No account required.',
    keywords: ['rtf to word converter', 'rtf to docx online free', 'rich text to word', 'zipdrop rtf to word'],
    appCategory: 'FileConverter',
    structuredName: 'RTF to Word Converter',
    structuredDesc: 'Free online RTF to Word converter. Convert RTF to DOCX format. No account required.',
  },
  'svg-to-png': {
    title: 'SVG to PNG Converter – Free Online Vector to Raster',
    description: 'Rasterize vector SVG to PNG images online for free with ZipDrop. SVG to PNG conversion preserving quality. No account required.',
    keywords: ['svg to png converter', 'svg to png online free', 'vector to raster', 'zipdrop svg to png'],
    appCategory: 'ImageConverter',
    structuredName: 'SVG to PNG Converter',
    structuredDesc: 'Free online SVG to PNG converter. Rasterize vector SVG to PNG. No account required.',
  },
  'png-to-webp': {
    title: 'PNG to WEBP Converter – Free Online, Transparency Preserved',
    description: 'Convert PNG images to modern WEBP format online for free with ZipDrop. Transparency preserved. No account required.',
    keywords: ['png to webp converter', 'png to webp online free', 'png to webp transparency', 'zipdrop png to webp'],
    appCategory: 'ImageConverter',
    structuredName: 'PNG to WEBP Converter',
    structuredDesc: 'Free online PNG to WEBP converter. Convert PNG to WEBP with transparency. No account required.',
  },
  'webp-to-jpg': {
    title: 'WEBP to JPG Converter – Free Online, Wide Compatibility',
    description: 'Convert WEBP images to widely compatible JPG format online for free with ZipDrop. WEBP to JPG conversion. No account required.',
    keywords: ['webp to jpg converter', 'webp to jpg online free', 'convert webp to jpg', 'zipdrop webp to jpg'],
    appCategory: 'ImageConverter',
    structuredName: 'WEBP to JPG Converter',
    structuredDesc: 'Free online WEBP to JPG converter. Convert WEBP to widely compatible JPG. No account required.',
  },
  'jpg-to-webp': {
    title: 'JPG to WEBP Converter – Free Online, Modern Format',
    description: 'Convert JPG images to modern WEBP format online for free with ZipDrop. JPG to WEBP conversion for web optimization. No account required.',
    keywords: ['jpg to webp converter', 'jpg to webp online free', 'convert jpg to webp', 'zipdrop jpg to webp'],
    appCategory: 'ImageConverter',
    structuredName: 'JPG to WEBP Converter',
    structuredDesc: 'Free online JPG to WEBP converter. Convert JPG to modern WEBP format. No account required.',
  },
};

function generateLayoutContent(toolName, config) {
  const path = `/conversion/${toolName}`;
  const breadcrumbName = config.structuredName.replace(' Converter', '');
  // Generate valid function name by replacing non-alphanumeric characters
  const functionName = config.structuredName.replace(/[^a-zA-Z0-9]/g, '') + 'Layout';
  
  return `import type { Metadata } from "next";
import { toolMetadata } from "@/lib/seo";

const TITLE = "${config.title}";
const DESCRIPTION =
  "${config.description}";

export const metadata: Metadata = toolMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "${path}",
  keywords: ${JSON.stringify(config.keywords, null, 2)},
});

const structuredData = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "${config.structuredName}",
  url: "https://www.getzipdrop.com${path}",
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
      { "@type": "ListItem", position: 2, name: "Conversion Tools", item: "https://www.getzipdrop.com/conversion" },
      { "@type": "ListItem", position: 3, name: "${breadcrumbName}", item: "https://www.getzipdrop.com${path}" },
    ],
  },
};

export default function ${functionName}({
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

for (const [toolName, config] of Object.entries(toolConfigs)) {
  const layoutPath = path.join(conversionDir, toolName, 'layout.tsx');
  if (fs.existsSync(layoutPath)) {
    const content = generateLayoutContent(toolName, config);
    fs.writeFileSync(layoutPath, content);
    console.log(`Updated: ${toolName}/layout.tsx`);
  } else {
    console.log(`Not found: ${toolName}/layout.tsx`);
  }
}

console.log('Done updating conversion tool layouts.');