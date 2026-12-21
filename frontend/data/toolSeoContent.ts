export interface ToolFaq {
  question: string;
  answer: string;
}

export interface ToolLink {
  label: string;
  href: string;
}

export interface ToolSeoContent {
  name: string;
  path: string;
  category: string;
  applicationCategory: string;
  intro: string;
  howTo: string[];
  features: string[];
  privacy: string;
  faqs: ToolFaq[];
  links: ToolLink[];
}

const SHARED_FAQS: ToolFaq[] = [
  {
    question: "Do I need to sign up or log in to use ZipDrop tools?",
    answer:
      "No. Every ZipDrop utility works in the browser without an account, so you can open the tool, process a file and download the result directly.",
  },
  {
    question: "How long are my files kept on ZipDrop?",
    answer:
      "Temporary server-file cleanup is attempted after processing. Standard stored-share access expires after 15 minutes; scheduled cleanup attempts removal and retries failures. Direct transfers depend on the sender staying connected.",
  },
  {
    question: "Can I use ZipDrop on a phone and send the result to my laptop?",
    answer:
      "Yes. Open the tool in your phone's browser, download or process the file, then use the 4-character code sharing flow to send the finished file to your laptop. The two devices do not need to be on the same Wi-Fi network.",
  },
  {
    question: "Will my file work with SSC, UPSC or college upload limits?",
    answer:
      "ZipDrop lets you reduce a file before uploading it to an exam portal or college site. Check the exact size and format limit on the portal first, then use the matching ZipDrop tool and confirm the final file size shown on the result screen before uploading.",
  },
  {
    question: "Which file formats does ZipDrop support?",
    answer:
      "ZipDrop supports PDF, Word (DOCX), Excel, PowerPoint, JPG, PNG, WEBP and SVG for most conversion and compression tools. Each tool page lists the exact formats it accepts.",
  },
  {
    question: "Is ZipDrop free to use?",
    answer:
      "Available tools are free and do not require an account. Processing location depends on the feature; standard server-stored shares are not end-to-end encrypted.",
  },
];

const RELATED_TOOLS: ToolLink[] = [
  { label: "Compress PDF under 100KB", href: "/compress-pdf-under-100kb" },
  { label: "Transfer files from phone to laptop", href: "/blog/how-to-transfer-files-phone-to-laptop" },
  { label: "Convert PDF to Word (DOCX)", href: "/conversion/pdf-to-word" },
  { label: "Remove image background to transparent PNG", href: "/image-tools/background-remover" },
  { label: "Compress JPG, PNG and WEBP images", href: "/compression/compress-image" },
  { label: "Share files with a 4-character code", href: "/#share-receive" },
  { label: "Convert Excel to PDF online", href: "/conversion/excel-to-pdf" },
  { label: "Convert PDF to HTML online", href: "/conversion/pdf-to-html" },
];

export const CORE_TOOL_SEO: Record<string, ToolSeoContent> = {
  "/": {
    name: "ZipDrop file sharing",
    path: "/",
    category: "File sharing",
    applicationCategory: "UtilitiesApplication",
    intro:
      "ZipDrop is a free all-in-one file utility platform for sharing files and text between a phone, tablet and PC using a 4-character code. No login, app install or same-Wi-Fi connection is required.",
    howTo: [
      "Upload files — Open ZipDrop on the sending device and add any number of files or folders. Selections up to 1 GB use temporary server storage; larger selections use direct browser-to-browser WebRTC.",
      "Get a four-character share code.",
      "Receive anywhere — Enter the code on the second device to download the files instantly.",
    ],
    features: [
      "Share any number of files or folders in one transfer, subject to browser, device and network capabilities",
      "Works across different networks, not just the same Wi-Fi",
      "No sign-up, no app install and no browser extension",
      "Built-in PDF, image and document utilities",
    ],
    privacy:
      "Uploads and downloads use HTTPS/TLS. Server-stored shares use server-managed AES-256-GCM encryption at rest and expire after 15 minutes; direct WebRTC transfers use the browser's encrypted transport while the sender remains connected.",
    faqs: [
      {
        question: "How do I share files between phone and PC with a 4-character code?",
        answer:
          "Open ZipDrop on your phone, upload the files and note the 4-character code. On your PC, open the same site, choose Receive, enter the code and download the files.",
      },
      {
        question: "Do the devices need to be on the same Wi-Fi network?",
        answer:
          "No. ZipDrop transfers files over the internet, so your phone can use mobile data while your laptop uses a different network.",
      },
      {
        question: "How many files can I send at once?",
        answer: "You can add any number of files or folders. The combined size determines whether ZipDrop uses temporary server storage (up to 1 GB) or direct browser-to-browser WebRTC; practical limits depend on your browser, device and network.",
      },
      {
        question: "Is ZipDrop really free and does it need an account?",
        answer:
          "Yes. The sharing flow and all available tools work without payment, sign-up or login.",
      },
      {
        question: "Are my shared files deleted automatically?",
        answer:
          "Server-stored share access expires after 15 minutes. Scheduled cleanup attempts to remove stored files and records, with retries for failures. Direct transfers do not create server-stored share files.",
      },
      {
        question: "Can I send an exam form or college assignment this way?",
        answer:
          "Yes. You can share a PDF or image with another device, or first compress it with ZipDrop's PDF and image tools to meet an SSC, UPSC or college upload limit.",
      },
    ],
    links: RELATED_TOOLS,
  },
  "/compression/pdf": {
    name: "Compress PDF",
    path: "/compression/pdf",
    category: "Compression Tools",
    applicationCategory: "FileCompression",
    intro:
      "Compress a PDF online for free. Choose a target size preset such as 100 KB, 200 KB or 500 KB, or pick Low, Recommended/Medium and High compression. Download the result without an account.",
    howTo: [
      "Choose a target — Pick 100 KB, 200 KB or 500 KB, or select Low, Recommended or High compression.",
      "Add your PDF — Drag and drop a PDF up to 100 MB or browse for one on your device.",
      "Download the result — Review the size reduction and download the compressed PDF.",
    ],
    features: [
      "One-click 100 KB, 200 KB and 500 KB target presets",
      "Low, Recommended and High compression levels",
      "Quality-preserving options and an optional raster workflow; review text, links and image quality",
      "Works for SSC, UPSC and college portal upload limits",
      "Maximum input size 100 MB, no account required",
    ],
    privacy:
      "This tool uploads selected files to ZipDrop for server processing. Temporary-file cleanup is attempted after the job. Sharing a result is optional and creates a separate expiring share.",
    faqs: [
      {
        question: "How do I compress a PDF to under 100 KB?",
        answer:
          "Open the ZipDrop PDF compressor, choose the 100 KB preset, upload your PDF and start. ZipDrop tries progressively smaller settings and downloads the smallest result it can produce; the result screen shows the exact final size.",
      },
      {
        question: "Can I compress a PDF to 200 KB or 500 KB?",
        answer:
          "Yes. Select the 200 KB or 500 KB preset before uploading. If the file cannot reach that target without destroying readability, ZipDrop returns the smallest usable version and tells you the final size.",
      },
      {
        question: "What is the difference between Low, Recommended and High compression?",
        answer:
          "Low makes conservative changes that preserve quality, Recommended balances size and readability, and High uses aggressive downsampling for the smallest file.",
      },
      {
        question: "Will the compressed PDF work on SSC, UPSC or college portals?",
        answer:
          "ZipDrop produces a standard PDF that portals accept. Check your portal's exact KB limit, then confirm the size shown on the result screen before uploading.",
      },
      {
        question: "Can I compress a PDF on my phone and send it to my laptop?",
        answer:
          "Yes. Compress the PDF in your phone's browser, then use the 4-character code button on the result screen to send the processed file to your laptop.",
      },
      {
        question: "Does PDF compression remove a password or watermark?",
        answer:
          "No. Password-protected PDFs cannot be compressed and ZipDrop does not add a watermark to processed files.",
      },
    ],
    links: [
      { label: "Compress PDF under 100KB", href: "/compress-pdf-under-100kb" },
      { label: "Convert PDF to Word (DOCX)", href: "/conversion/pdf-to-word" },
      { label: "Compress JPG, PNG and WEBP images", href: "/compression/compress-image" },
      { label: "Transfer files from phone to laptop", href: "/blog/how-to-transfer-files-phone-to-laptop" },
      { label: "Share files with a 4-character code", href: "/#share-receive" },
    ],
  },
  "/compress-pdf-under-100kb": {
    name: "Compress PDF under 100KB",
    path: "/compress-pdf-under-100kb",
    category: "Compression Tools",
    applicationCategory: "FileCompression",
    intro:
      "Try reducing a PDF toward 100 KB for application uploads. Choose the target, upload your PDF and inspect actual size and readability before downloading.",
    howTo: [
      "Open the 100 KB tool — The 100 KB target preset is selected for you.",
      "Upload your PDF — Choose a PDF up to 100 MiB from your phone or computer.",
      "Check and download — Confirm the final KB size on the result screen and download it.",
    ],
    features: [
      "100 KB target preset pre-selected",
      "200 KB and 500 KB presets available for softer limits",
      "No watermark and no account",
      "Standard PDF output accepted by upload portals",
    ],
    privacy:
      "This tool uploads selected files to ZipDrop for server processing. Temporary-file cleanup is attempted after the job. Sharing a result is optional and creates a separate expiring share.",
    faqs: [
      {
        question: "Can every PDF be compressed to under 100 KB?",
        answer:
          "Not always. Very long or image-heavy PDFs may not fit under 100 KB without making text unreadable. ZipDrop returns the smallest usable result and shows the exact size.",
      },
      {
        question: "Why do exam portals need a 100 KB PDF?",
        answer:
          "Many SSC, UPSC and university application portals cap file size to keep uploads fast. Compress first, then check the size shown on the result screen against the portal requirement.",
      },
      {
        question: "Can I try 200 KB instead of 100 KB?",
        answer:
          "Yes. A 200 KB ceiling allows more room for readable content, but the actual result depends on the PDF. Check your portal's requirement and the output size.",
      },
      {
        question: "Does the compressor add a watermark?",
        answer: "No. ZipDrop does not add watermarks to compressed PDFs.",
      },
      {
        question: "Can I compress on mobile and send the PDF to a laptop?",
        answer:
          "Yes. After compression, use the 4-character code button to send the finished PDF to another device.",
      },
      {
        question: "What PDF formats are supported?",
        answer: "Standard unencrypted PDF files up to 100 MiB are supported.",
      },
    ],
    links: [
      { label: "Compress PDF with custom levels", href: "/compression/pdf" },
      { label: "Convert PDF to Word (DOCX)", href: "/conversion/pdf-to-word" },
      { label: "Compress JPG, PNG and WEBP images", href: "/compression/compress-image" },
      { label: "Transfer files from phone to laptop", href: "/blog/how-to-transfer-files-phone-to-laptop" },
    ],
  },
  "/conversion/pdf-to-word": {
    name: "PDF to Word",
    path: "/conversion/pdf-to-word",
    category: "Conversion Tools",
    applicationCategory: "FileConverter",
    intro:
      "Convert PDF to Word (DOCX) online free. Choose Editable mode to revise text and tables or Visual Fidelity mode to preserve the original layout. No login, maximum PDF size 50 MB.",
    howTo: [
      "Pick a mode — Choose Editable for text you want to change, or Visual Fidelity for layout accuracy.",
      "Upload a PDF — Drag and drop a PDF up to 50 MB or browse from your device.",
      "Download the DOCX — Open the result in Word, Google Docs or any DOCX editor.",
    ],
    features: [
      "Editable DOCX output with text and tables",
      "Visual Fidelity mode for complex layouts",
      "Image handling and basic heading detection",
      "No watermark and no sign-up",
      "Maximum input size 50 MB",
    ],
    privacy:
      "This tool uploads selected files to ZipDrop for server processing. Temporary-file cleanup is attempted after the job. Sharing a result is optional and creates a separate expiring share.",
    faqs: [
      {
        question: "Is the converted Word file really editable?",
        answer:
          "Editable mode reconstructs text, tables and images as editable Word elements. Scanned PDFs need OCR elsewhere first; Visual Fidelity mode keeps the page appearance instead.",
      },
      {
        question: "Does ZipDrop preserve the original layout?",
        answer:
          "Visual Fidelity mode preserves page appearance using positioned elements, which is best for multi-column documents and forms.",
      },
      {
        question: "What is the maximum PDF size?",
        answer: "The PDF to Word converter accepts PDFs up to 50 MB.",
      },
      {
        question: "Can I convert a PDF on my phone and send the DOCX to my laptop?",
        answer:
          "Yes. Convert on your phone and use the 4-character code button on the result screen to send the DOCX to your laptop.",
      },
      {
        question: "Does it add a watermark or require payment?",
        answer: "No. The converter is free and does not add a watermark.",
      },
      {
        question: "Are password-protected PDFs supported?",
        answer:
          "No. Remove the password before uploading, then convert the unlocked PDF.",
      },
    ],
    links: [
      { label: "Compress PDF under 100KB", href: "/compress-pdf-under-100kb" },
      { label: "Merge PDF files online", href: "/pdf/merge" },
      { label: "Split PDF by page range", href: "/pdf/split" },
      { label: "Transfer files from phone to laptop", href: "/blog/how-to-transfer-files-phone-to-laptop" },
    ],
  },
  "/image-tools/background-remover": {
    name: "AI Background Remover",
    path: "/image-tools/background-remover",
    category: "Image Tools",
    applicationCategory: "ImageEditor",
    intro:
      "Remove image backgrounds online free with AI and download a transparent PNG. Supports JPG, PNG and WEBP up to 20 MB, with original dimensions preserved and no account required.",
    howTo: [
      "Upload an image — Add a JPG, PNG or WEBP file up to 20 MB.",
      "AI removes the background — Photos and graphics are detected automatically and processed with the best method.",
      "Download a transparent PNG — Preview on different backgrounds and save the PNG with its alpha channel.",
    ],
    features: [
      "AI detection for photos, products, logos and graphics",
      "Transparent PNG output with alpha channel",
      "Original pixel dimensions preserved",
      "Before/after comparison and background previews",
      "Maximum input size 20 MB, no login required",
    ],
    privacy:
      "This tool uploads selected files to ZipDrop for server processing. Temporary-file cleanup is attempted after the job. Sharing a result is optional and creates a separate expiring share.",
    faqs: [
      {
        question: "Which image formats are supported?",
        answer: "JPG, PNG and WEBP files up to 20 MB are accepted; output is always a transparent PNG.",
      },
      {
        question: "Can I remove a background for an exam photo or college ID?",
        answer:
          "Yes. Upload a clear photo, download the transparent PNG and place it on the required background colour. Check the portal's exact size and format rules before uploading.",
      },
      {
        question: "Will the image quality and dimensions change?",
        answer: "No. The output keeps the same pixel dimensions as the source image.",
      },
      {
        question: "Can I send the transparent PNG to another device?",
        answer:
          "Yes. Use the 4-character code button on the result screen to send the processed PNG to your phone or laptop.",
      },
      {
        question: "Does it work on logos and graphics?",
        answer:
          "Yes. The tool detects graphics and logos and uses edge-based colour removal to keep details such as holes inside letters.",
      },
      {
        question: "Is the background remover free?",
        answer: "Yes. It is free to use without registration or payment.",
      },
    ],
    links: [
      { label: "Compress JPG, PNG and WEBP images", href: "/compression/compress-image" },
      { label: "Convert PNG to JPG", href: "/conversion/png-to-jpg" },
      { label: "Convert JPG to PNG", href: "/conversion/jpg-to-png" },
      { label: "Transfer files from phone to laptop", href: "/blog/how-to-transfer-files-phone-to-laptop" },
    ],
  },
  "/compression/compress-image": {
    name: "Compress Image",
    path: "/compression/compress-image",
    category: "Compression Tools",
    applicationCategory: "FileCompression",
    intro:
      "Compress JPG, PNG and WEBP images to a target KB size online free. Choose quality presets or a target size, review the result and download without an account.",
    howTo: [
      "Set a target — Choose a preset such as 100 KB, 200 KB or 500 KB, or pick a quality level.",
      "Add an image — Upload a JPG, PNG or WEBP file from your phone or computer.",
      "Download the result — Confirm the final KB size and save the compressed image.",
    ],
    features: [
      "JPG, PNG and WEBP input",
      "Target KB presets for portal and form uploads",
      "Quality presets and progressive JPG option",
      "Lossless PNG optimisation",
      "No watermark, no sign-up",
    ],
    privacy:
      "This tool uploads selected files to ZipDrop for server processing. Temporary-file cleanup is attempted after the job. Sharing a result is optional and creates a separate expiring share.",
    faqs: [
      {
        question: "How do I compress an image to an exact KB size?",
        answer:
          "Choose a target preset, upload the image and start. ZipDrop tries a range of quality settings and returns the smallest usable image near your target, showing the final KB size on the result screen.",
      },
      {
        question: "Which image formats can I compress?",
        answer: "JPG, PNG and WEBP images are supported.",
      },
      {
        question: "Will the compressed image lose quality?",
        answer:
          "Some quality loss is normal at smaller sizes. ZipDrop selects the best result it can produce at or near your target.",
      },
      {
        question: "Can I compress a photo for SSC, UPSC or college uploads?",
        answer:
          "Yes. Check the portal's KB limit, use the closest target preset and verify the exact output size before uploading.",
      },
      {
        question: "Can I compress on mobile and send the image to my laptop?",
        answer:
          "Yes. After compression, use the 4-character code button on the result screen to send the image to another device.",
      },
      {
        question: "Does compression add a watermark?",
        answer: "No. ZipDrop never adds watermarks to compressed images.",
      },
    ],
    links: [
      { label: "Compress PDF under 100KB", href: "/compress-pdf-under-100kb" },
      { label: "Remove image background to transparent PNG", href: "/image-tools/background-remover" },
      { label: "Convert JPG to WEBP", href: "/conversion/jpg-to-webp" },
      { label: "Share files with a 4-character code", href: "/#share-receive" },
    ],
  },
  "/conversion/pdf-to-jpg": {
    name: "PDF to JPG",
    path: "/conversion/pdf-to-jpg",
    category: "Conversion Tools",
    applicationCategory: "FileConverter",
    intro:
      "Convert PDF pages to high-quality JPG images online free. Choose DPI, page range, quality and grayscale options. Multi-page PDFs download as a ZIP. No login, maximum PDF size 50 MB.",
    howTo: [
      "Upload a PDF — Drag and drop a PDF up to 50 MB or browse from your device.",
      "Set options — Choose DPI (72–300), page range, quality (10–100) and grayscale if needed.",
      "Download the result — Single page = JPG, multiple pages = ZIP of JPGs.",
    ],
    features: [
      "Adjustable DPI from 72 to 300",
      "Page range selection (all, specific pages, even/odd)",
      "Quality slider 10–100 for size vs quality balance",
      "Grayscale option for smaller files",
      "Multi-page PDFs delivered as ZIP",
      "Maximum input size 50 MB, no account required",
    ],
    privacy:
      "This tool uploads selected files to ZipDrop for server processing. Temporary-file cleanup is attempted after the job. Sharing a result is optional and creates a separate expiring share.",
    faqs: [
      {
        question: "Can I convert only specific pages of a PDF?",
        answer:
          "Yes. Choose the page range option and enter the pages you want, e.g., '1-3, 5' for pages 1 through 3 and page 5.",
      },
      {
        question: "What DPI should I choose?",
        answer:
          "72 DPI is screen quality, 150 DPI is good for documents, 300 DPI is print quality. Higher DPI = larger files.",
      },
      {
        question: "Will a multi-page PDF become one JPG or many?",
        answer:
          "Each PDF page becomes a separate JPG image. Multiple pages are delivered together as a ZIP file.",
      },
      {
        question: "Does the converter add a watermark?",
        answer: "No. ZipDrop does not add watermarks to converted images.",
      },
      {
        question: "Can I convert a PDF on my phone and send the JPGs to my laptop?",
        answer:
          "Yes. Convert on your phone and use the 4-character code button on the result screen to send the files to your laptop.",
      },
      {
        question: "Is there a file size limit?",
        answer: "The PDF to JPG converter accepts PDFs up to 50 MB.",
      },
    ],
    links: [
      { label: "PDF to PNG", href: "/conversion/pdf-to-png" },
      { label: "Compress PDF under 100KB", href: "/compress-pdf-under-100kb" },
      { label: "Merge PDF files online", href: "/pdf/merge" },
      { label: "Transfer files from phone to laptop", href: "/blog/how-to-transfer-files-phone-to-laptop" },
    ],
  },
  "/conversion/word-to-pdf": {
    name: "Word to PDF",
    path: "/conversion/word-to-pdf",
    category: "Conversion Tools",
    applicationCategory: "FileConverter",
    intro:
      "Convert Word documents (DOCX, DOC) to PDF online free. Review fonts and page layout after conversion. No login, maximum file size 50 MiB.",
    howTo: [
      "Upload a Word file — Drag and drop a DOCX or DOC file up to 50 MiB.",
      "Convert — ZipDrop processes the document preserving fonts and layout.",
      "Download the PDF — Open the result in any PDF viewer.",
    ],
    features: [
      "Preserves fonts, formatting, images and layout",
      "Supports both DOCX and legacy DOC formats",
      "Standard PDF output accepted everywhere",
      "No watermark and no sign-up",
      "Maximum input size 50 MiB",
    ],
    privacy:
      "This tool uploads selected files to ZipDrop for server processing. Temporary-file cleanup is attempted after the job. Sharing a result is optional and creates a separate expiring share.",
    faqs: [
      {
        question: "Will the PDF look exactly like the Word document?",
        answer:
          "ZipDrop preserves fonts, images, tables and layout. Complex documents with unusual fonts may have minor differences if the font is not available on the server.",
      },
      {
        question: "Can I convert DOC files (not just DOCX)?",
        answer: "Yes. Both .docx and .doc (legacy Word) files are supported.",
      },
      {
        question: "Does the converter add a watermark?",
        answer: "No. ZipDrop does not add watermarks to converted PDFs.",
      },
      {
        question: "Can I convert on my phone and send the PDF to my laptop?",
        answer:
          "Yes. Convert on your phone and use the 4-character code button on the result screen to send the PDF to your laptop.",
      },
      {
        question: "What is the maximum file size?",
        answer: "The Word to PDF converter accepts files up to 50 MiB.",
      },
      {
        question: "Are password-protected Word files supported?",
        answer: "No. Remove the password before uploading, then convert the unlocked document.",
      },
    ],
    links: [
      { label: "PDF to Word (DOCX)", href: "/conversion/pdf-to-word" },
      { label: "Merge PDF files online", href: "/pdf/merge" },
      { label: "Compress PDF under 100KB", href: "/compress-pdf-under-100kb" },
      { label: "Transfer files from phone to laptop", href: "/blog/how-to-transfer-files-phone-to-laptop" },
    ],
  },
  "/conversion/images-to-pdf": {
    name: "Images to PDF",
    path: "/conversion/images-to-pdf",
    category: "Conversion Tools",
    applicationCategory: "FileConverter",
    intro:
      "Combine multiple images (JPG, PNG, WEBP, SVG) into a single PDF online free. Choose page size (A4, Letter, fit-to-image), orientation and margin. No login, up to 20 images, 25 MB each.",
    howTo: [
      "Add images — Upload up to 20 JPG, PNG, WEBP or SVG files (25 MB each).",
      "Order and settings — Reorder images, pick page size (A4, Letter, fit-to-image), orientation and margin.",
      "Download the PDF — Single multi-page PDF ready to share or print.",
    ],
    features: [
      "Combine up to 20 images into one PDF",
      "Supports JPG, PNG, WEBP and SVG",
      "Page size: A4, Letter or fit-to-image",
      "Portrait or landscape orientation",
      "Adjustable page margin",
      "Drag-and-drop reordering",
      "No watermark and no sign-up",
    ],
    privacy:
      "This tool uploads selected files to ZipDrop for server processing. Temporary-file cleanup is attempted after the job. Sharing a result is optional and creates a separate expiring share.",
    faqs: [
      {
        question: "How many images can I combine at once?",
        answer: "You can add up to 20 images in a single PDF.",
      },
      {
        question: "Which image formats are supported?",
        answer: "JPG, PNG, WEBP and SVG are all supported. Each image becomes one page in the PDF.",
      },
      {
        question: "Can I reorder the images before creating the PDF?",
        answer: "Yes. Drag and drop the image thumbnails to change the page order.",
      },
      {
        question: "What page sizes are available?",
        answer: "A4, US Letter, or fit-to-image (page matches the image dimensions).",
      },
      {
        question: "Does the tool add a watermark?",
        answer: "No. ZipDrop does not add watermarks to created PDFs.",
      },
      {
        question: "Can I create a PDF on my phone and send it to my laptop?",
        answer:
          "Yes. Create the PDF on your phone and use the 4-character code button on the result screen to send it to your laptop.",
      },
    ],
    links: [
      { label: "PDF to JPG", href: "/conversion/pdf-to-jpg" },
      { label: "JPG to PDF", href: "/conversion/jpg-to-pdf" },
      { label: "Compress PDF under 100KB", href: "/compress-pdf-under-100kb" },
      { label: "Transfer files from phone to laptop", href: "/blog/how-to-transfer-files-phone-to-laptop" },
    ],
  },
  "/pdf/merge": {
    name: "Merge PDF",
    path: "/pdf/merge",
    category: "PDF Tools",
    applicationCategory: "UtilitiesApplication",
    intro:
      "Merge multiple PDF files into one online free. Reorder files by drag-and-drop before merging. No login, up to 10 PDFs, 50 MB each.",
    howTo: [
      "Add PDFs — Upload up to 10 PDF files (50 MB each).",
      "Reorder — Drag and drop to arrange the merge order.",
      "Download the merged PDF — Single combined PDF ready to use.",
    ],
    features: [
      "Merge up to 10 PDFs into one",
      "Drag-and-drop reordering",
      "Preserves all pages, bookmarks and content",
      "Standard PDF output",
      "No watermark and no sign-up",
      "Maximum 50 MB per file",
    ],
    privacy:
      "This tool uploads selected files to ZipDrop for server processing. Temporary-file cleanup is attempted after the job. Sharing a result is optional and creates a separate expiring share.",
    faqs: [
      {
        question: "How many PDFs can I merge at once?",
        answer: "You can merge up to 10 PDF files in a single operation.",
      },
      {
        question: "Can I change the order of the PDFs before merging?",
        answer: "Yes. Drag and drop the file list to set the exact merge order.",
      },
      {
        question: "Does merging preserve bookmarks and links?",
        answer: "The merged PDF includes all pages. Bookmark and link preservation depends on the original PDF structure.",
      },
      {
        question: "Does the tool add a watermark?",
        answer: "No. ZipDrop does not add watermarks to merged PDFs.",
      },
      {
        question: "Can I merge PDFs on my phone and send the result to my laptop?",
        answer:
          "Yes. Merge on your phone and use the 4-character code button on the result screen to send the merged PDF to your laptop.",
      },
      {
        question: "What is the maximum file size per PDF?",
        answer: "Each PDF can be up to 50 MB.",
      },
    ],
    links: [
      { label: "Split PDF by page range", href: "/pdf/split" },
      { label: "Organize PDF pages", href: "/pdf/organize" },
      { label: "Compress PDF under 100KB", href: "/compress-pdf-under-100kb" },
      { label: "Transfer files from phone to laptop", href: "/blog/how-to-transfer-files-phone-to-laptop" },
    ],
  },
  "/pdf/split": {
    name: "Split PDF",
    path: "/pdf/split",
    category: "PDF Tools",
    applicationCategory: "UtilitiesApplication",
    intro:
      "Split a PDF by page ranges, every N pages, or one page per file online free. Download individual PDFs or a ZIP of all parts. No login, maximum PDF size 50 MB.",
    howTo: [
      "Upload a PDF — Add a PDF up to 50 MB.",
      "Choose split mode — Page ranges (e.g., 1-5, 6-10), every N pages, or every page as a separate file.",
      "Download — Get individual PDFs or a ZIP containing all parts.",
    ],
    features: [
      "Split by custom page ranges",
      "Every N pages or every page as separate file",
      "Download individual PDFs or all in a ZIP",
      "Preserves original page content and quality",
      "No watermark and no sign-up",
      "Maximum input size 50 MB",
    ],
    privacy:
      "This tool uploads selected files to ZipDrop for server processing. Temporary-file cleanup is attempted after the job. Sharing a result is optional and creates a separate expiring share.",
    faqs: [
      {
        question: "Can I split a PDF into specific page ranges?",
        answer:
          "Yes. Use the 'By Page Ranges' mode and enter ranges like '1-5, 6-10, 11-15' to create separate PDFs for each range.",
      },
      {
        question: "What does 'Every N Pages' do?",
        answer:
          "Creates a new PDF every N pages. For example, 'Every 2 Pages' on a 10-page PDF creates 5 PDFs of 2 pages each.",
      },
      {
        question: "Can I download individual split PDFs?",
        answer: "Yes. Each split part can be downloaded separately, or you can download all parts as a single ZIP file.",
      },
      {
        question: "Does the tool add a watermark?",
        answer: "No. ZipDrop does not add watermarks to split PDFs.",
      },
      {
        question: "Can I split a PDF on my phone and send the parts to my laptop?",
        answer:
          "Yes. Split on your phone and use the 4-character code button on the result screen to send the files to your laptop.",
      },
      {
        question: "What is the maximum PDF size?",
        answer: "The Split PDF tool accepts PDFs up to 50 MB.",
      },
    ],
    links: [
      { label: "Merge PDF files online", href: "/pdf/merge" },
      { label: "Organize PDF pages", href: "/pdf/organize" },
      { label: "Compress PDF under 100KB", href: "/compress-pdf-under-100kb" },
      { label: "Transfer files from phone to laptop", href: "/blog/how-to-transfer-files-phone-to-laptop" },
    ],
  },
};

const CATEGORY_BY_PREFIX: Array<{ prefix: string; category: string; applicationCategory: string }> = [
  { prefix: "/compression/", category: "Compression Tools", applicationCategory: "FileCompression" },
  { prefix: "/conversion/", category: "Conversion Tools", applicationCategory: "FileConverter" },
  { prefix: "/pdf/", category: "PDF Tools", applicationCategory: "UtilitiesApplication" },
  { prefix: "/image-tools/", category: "Image Tools", applicationCategory: "ImageEditor" },
];

function titleFromSlug(slug: string): string {
  return slug
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export function isToolPath(pathname: string): boolean {
  const clean = pathname.replace(/\/$/, "") || "/";
  return clean === "/" || CATEGORY_BY_PREFIX.some(({ prefix }) => clean.startsWith(prefix));
}

export function getToolSeoContent(pathname: string): ToolSeoContent | null {
  const clean = pathname.replace(/\/$/, "") || "/";
  const core = CORE_TOOL_SEO[clean];
  if (core) return core;
  if (!isToolPath(clean)) return null;

  const slug = clean.split("/").pop() || "tool";
  const name = titleFromSlug(slug);
  const meta = CATEGORY_BY_PREFIX.find(({ prefix }) => clean.startsWith(prefix));

  return {
    name,
    path: clean,
    category: meta?.category ?? "File Tools",
    applicationCategory: meta?.applicationCategory ?? "UtilitiesApplication",
    intro: `Use ZipDrop's free ${name.toLowerCase()} tool in your browser. No sign-up, no software install, and no watermark. Process your file and download the result directly.`,
    howTo: [
      `Choose your file — Open the ${name.toLowerCase()} tool and add a supported file from your device.`,
      "Start processing — ZipDrop handles the work in the browser with server-side helpers where needed.",
      "Download or share — Save the finished file, or send it to another device with a 4-character code.",
    ],
    features: [
      "Free to use with no account",
      "Works in any modern browser on phone or desktop",
      "No watermark on processed files",
      "Optional 4-character code sharing for another device",
    ],
    privacy:
      "Processing may run in your browser or on the server, depending on the tool. Server cleanup is attempted after processing. Shared-file access expires separately, with scheduled removal and retries.",
    faqs: SHARED_FAQS,
    links: RELATED_TOOLS,
  };
}

export function getCoreToolSeoContent(pathname: string): ToolSeoContent | null {
  const clean = pathname.replace(/\/$/, "") || "/";
  return CORE_TOOL_SEO[clean] ?? null;
}

export const ALL_RELATED_TOOLS = RELATED_TOOLS;
