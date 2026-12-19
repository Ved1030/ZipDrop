export interface CategoryContent {
  path: string;
  title: string;
  h1: string;
  description: string;
  meta: string;
  heading: string;
  paragraphs: string[];
  faqs: [string, string][];
  links: [string, string][];
}

// Presentation copy for category pages only. Do not change the global tool registry.
export const CATEGORY_CONTENT: Record<string, CategoryContent> = {
  "conversion-tools": {
    "path": "/conversion",
    "title": "Free Online File Converter – PDF, Word & Images",
    "h1": "Free Online File Converter",
    "description": "Convert PDFs, Word documents, Excel spreadsheets, PowerPoint presentations and images between supported formats online. Choose a converter and download your converted file without installing software.",
    "meta": "Convert PDF, Word, Excel, PowerPoint and image files online. Choose a supported format, review the result and download without installing software.",
    "heading": "Choose the output your task needs",
    "paragraphs": [
      "Turn a report into a PDF for sharing, extract selectable PDF text, or convert a photo into a compatible image format. Choose a converter that matches your source and output formats.",
      "PDF-to-Word conversion creates a DOCX; it is different from native PDF editing. Complex layouts, fonts, spreadsheet print areas and presentation elements can change during conversion. Some document conversions use server processing."
    ],
    "faqs": [
      [
        "Which file formats can I convert?",
        "Available converters cover PDF, DOC/DOCX, XLS/XLSX, PPT/PPTX, CSV, RTF, TXT, HTML and supported JPG, PNG, WebP and SVG workflows. Each converter accepts specific input formats; renaming a file extension does not convert it."
      ],
      [
        "Will conversion preserve every detail?",
        "Not necessarily. Tables, fonts, merged cells and complex layouts can change. Compare the downloaded file with your original before sending it or submitting it elsewhere."
      ],
      [
        "Can I edit a PDF without making a Word file?",
        "Yes. Open the native PDF Editor to edit supported existing PDF text and add annotations. PDF to Word instead creates a separate DOCX for document editing."
      ],
      [
        "Are conversions processed on my device?",
        "Do not assume conversion stays on your device. The listed Office, PDF and image conversion workflows can upload files for server processing. Check the selected tool before adding sensitive content."
      ]
    ],
    "links": [
      [
        "Edit a PDF directly",
        "/editor?type=pdf"
      ],
      [
        "Convert files without installing software",
        "/blog/convert-files-without-installing-software"
      ],
      [
        "Explore document tools",
        "/document-tools"
      ],
      ["PDF Editor capabilities", "/pdf-editor"]
    ]
  },
  "pdf-tools": {
    "path": "/pdf-tools",
    "title": "Free Online PDF Tools – Edit, Merge, Split & Compress",
    "h1": "Free Online PDF Tools",
    "description": "Edit, merge, split, organize and compress PDF files online. Extract pages, rotate documents, add watermarks, protect PDFs and convert them into other formats.",
    "meta": "Edit, merge, split, rotate and compress PDFs online. Organize pages, add watermarks, protect documents or choose a supported PDF conversion.",
    "heading": "Prepare PDFs for reading, sharing and submission",
    "paragraphs": [
      "Combine related documents, extract a page range, rotate a scan or add page numbers before sharing. Native PDF editing changes supported PDF content directly; PDF-to-Word is a separate conversion.",
      "Keep your original until you have checked page order, formatting and output size. Password-protected, signed or complex PDFs may need different handling. Smaller compression targets can require visible quality loss and explicit rasterization consent."
    ],
    "faqs": [
      [
        "Does Edit PDF convert my document to Word?",
        "No. Edit PDF opens the native PDF Editor. It can replace supported existing text and add content or annotations without creating a DOCX. Use PDF to Word when you want a converted Word document."
      ],
      [
        "Can I rearrange or extract selected pages?",
        "Yes. Organize PDF Pages supports page management, while Split PDF and Extract PDF Pages let you work with selected pages or ranges. Check the resulting page order before downloading."
      ],
      [
        "Can these tools recognize text in a scanned PDF?",
        "The native editor does not provide OCR. A scanned page can be an image rather than editable text, and some font or content structures cannot be edited reliably."
      ],
      [
        "What should I know about PDF protection and compression?",
        "Use a known authorized password for unlocking. Signed documents may be rejected to avoid invalidating signatures. Compression cannot guarantee an exact size; check actual output bytes and readability."
      ]
    ],
    "links": [
      [
        "Open the native PDF Editor",
        "/editor?type=pdf"
      ],
      [
        "Manage and edit PDF documents",
        "/blog/manage-and-edit-pdf-documents"
      ],
      [
        "Reduce PDF size",
        "/compression/pdf"
      ],
      ["PDF Editor features", "/pdf-editor"]
    ]
  },
  "document-tools": {
    "path": "/document-tools",
    "title": "Free Word, Excel and PowerPoint Tools Online",
    "h1": "Online Document Tools",
    "description": "Create and edit Word documents, convert spreadsheets, prepare presentations for sharing and transform supported documents into PDF and other formats.",
    "meta": "Create and edit Word documents, convert Excel or CSV files and turn supported Office documents into PDF. Review formatting before sharing.",
    "heading": "Work with Word documents and Office file conversions",
    "paragraphs": [
      "Create a Word document, turn a spreadsheet into a PDF, exchange CSV data or make a presentation easier to distribute. These are focused editing and conversion tools, not a full Excel or PowerPoint editing suite.",
      "The Word Editor supports text, tables and images with DOCX download. Office conversions can use server processing, and complex styles, spreadsheet layout and presentation formatting may differ in the output."
    ],
    "faqs": [
      [
        "Can I edit Word, Excel and PowerPoint files here?",
        "You can create and edit supported Word documents in the Word Editor. Spreadsheet and presentation tools provide format conversion; they do not offer full Excel workbook or PowerPoint slide editing."
      ],
      [
        "How do I share a Word document as a PDF?",
        "Choose Word to PDF, add a supported DOC or DOCX file, wait for conversion and check the downloaded PDF. Keep the original Word document for further editing."
      ],
      [
        "What changes when I convert a spreadsheet to CSV?",
        "CSV stores tabular text rather than workbook formatting, formulas, charts or multiple sheets in one workbook. Check the selected sheet and resulting values in the chosen converter."
      ],
      [
        "Will my imported Word document look identical?",
        "Not always. Complex layouts and unsupported Word features can render differently. Review page layout and formatting after editing or converting, especially for invoices and forms."
      ]
    ],
    "links": [
      [
        "Create or edit a Word document",
        "/editor?type=word"
      ],
      [
        "Convert Word to PDF",
        "/conversion/word-to-pdf"
      ],
      [
        "Convert files without installing software",
        "/blog/convert-files-without-installing-software"
      ],
      ["Word Editor features", "/word-editor"]
    ]
  },
  "image-tools": {
    "path": "/image-tools",
    "title": "Free Image Tools – Crop, Resize, Edit & Compress",
    "h1": "Free Online Image Tools",
    "description": "Crop, resize, edit, compress and convert images online. Remove backgrounds, adjust photos and prepare images for websites, applications and everyday sharing.",
    "meta": "Crop, resize, adjust, compress and convert images online. Remove backgrounds with server processing and review the result before downloading.",
    "heading": "Prepare photos for websites, forms and everyday sharing",
    "paragraphs": [
      "Crop a subject, resize a photo, adjust its appearance or export a more suitable format. Use background removal separately when you need a transparent PNG.",
      "Supported formats vary by tool. Browser editing and server-based background removal are different processing paths. JPG has no transparency; converting to PNG does not restore detail already lost. Animation preservation is not guaranteed for WebP workflows."
    ],
    "faqs": [
      [
        "Should I crop, resize or compress my image?",
        "Crop removes unwanted edges, resize changes pixel dimensions and compression aims to reduce file bytes. For a form or website, check both dimension and file-size requirements before exporting."
      ],
      [
        "Does background removal stay in my browser?",
        "No. Background removal uploads supported JPG, PNG or WebP images for server processing and returns a result you can review before saving as a transparent PNG."
      ],
      [
        "Can I keep a transparent background?",
        "Choose an output format that supports transparency, such as PNG or a supported WebP workflow. JPG cannot store transparency, and results depend on the selected converter."
      ],
      [
        "Can I rely on animated WebP being preserved?",
        "No. These image workflows do not guarantee animation preservation. Keep the original animated file and check whether your downloaded output contains the frames you need."
      ]
    ],
    "links": [
      [
        "Crop an image",
        "/image-tools/crop"
      ],
      [
        "Compress images toward a target",
        "/compression/compress-image"
      ],
      [
        "Edit images like a pro",
        "/blog/edit-images-like-a-pro"
      ]
    ]
  },
  "compression-tools": {
    "path": "/compression",
    "title": "Compress Files Online – PDF, Images & ZIP Tools",
    "h1": "Free Online File Compression Tools",
    "description": "Reduce PDF and image file sizes, compress images toward a target size, create ZIP archives and extract files online.",
    "meta": "Reduce PDF and image file sizes with quality or target options. Create and extract ZIP archives, then check actual bytes and output quality.",
    "heading": "Choose smaller files without assuming a guaranteed result",
    "paragraphs": [
      "Use PDF or image compression for an upload ceiling, or put related files into a ZIP archive for easier distribution. A ZIP packages files; it may not reduce already-compressed photos, PDFs or archives much.",
      "Exact size targets and fixed percentage reductions are not guaranteed. PDF targets use a preferred window up to 20 KB below the requested ceiling. Further target-priority raster compression requires consent and can reduce readability or selectable text."
    ],
    "faqs": [
      [
        "Can I guarantee a PDF or image will fit my target?",
        "No. Target options aim for the requested ceiling, but content and quality constraints can prevent reaching it. Check actual output bytes and the reported target status before uploading the file elsewhere."
      ],
      [
        "How do PDF compression levels differ from Target Priority?",
        "Compression levels use quality profiles. Target Priority is a separate option that requires explicit rasterization consent and can cause severe blur or loss of selectable text. Keep the better-quality result if that trade-off is unsuitable."
      ],
      [
        "Why does creating a ZIP barely reduce the size?",
        "JPG, WebP, compressed PDFs and existing archives may already use compact encoding. ZIP remains useful for packaging files and folders even when it saves few bytes."
      ],
      [
        "Can I compress a batch of images or Office documents here?",
        "Public bulk image compression and dedicated Word, Excel or PowerPoint compression are not currently available. Use the listed individual PDF/image tools or create a ZIP to package supported files."
      ]
    ],
    "links": [
      [
        "Compress a PDF",
        "/compression/pdf"
      ],
      [
        "Reduce file size easily",
        "/blog/reduce-file-size-easily"
      ],
      [
        "Create and extract ZIP files",
        "/blog/create-and-extract-zip-files"
      ]
    ]
  },
  "text-tools": {
    "path": "/text-tools",
    "title": "Free Online Text Tools – Count, Format & Compare",
    "h1": "Free Online Text Tools",
    "description": "Count words, characters and sentences, convert text case, remove duplicate lines, clean formatting, sort lists and compare text directly in your browser.",
    "meta": "Count words and characters, format or sort lists, change case and compare drafts. Process entered text in your browser without an account.",
    "heading": "Check drafts, clean lists and compare revisions",
    "paragraphs": [
      "Count a draft before submitting it, normalize copied text, sort a list or inspect changes between two versions. Choose the focused workspace below rather than changing your original file.",
      "Text tools work with entered text or supported TXT input in your browser. Counts can differ from other editors because sentence, word and character rules vary. Large inputs may require the workspace's manual processing action."
    ],
    "faqs": [
      [
        "Is the text I paste uploaded for processing?",
        "The text workspaces process entered text in your browser. This does not mean every other feature on the website is local; file sharing and some document or image tools use server processing."
      ],
      [
        "Why do character or word counts differ from another editor?",
        "Tools may count spaces, punctuation, Unicode characters and word boundaries differently. Review the displayed count type and use the measure required by your submission."
      ],
      [
        "Can I split and join text with different separators?",
        "Yes. Text Sorter has separate input delimiters and output separators, including literal custom values. Text Formatter provides splitting and joining controls for supported workflows."
      ],
      [
        "Can I compare drafts without changing either one?",
        "Yes. Text Compare shows differences between the entered versions. Review insertions and removals, then copy or export the result while retaining your originals."
      ]
    ],
    "links": [
      [
        "Count words and characters",
        "/text-tools/word-counter"
      ],
      [
        "Compare two drafts",
        "/text-tools/compare"
      ],
      [
        "Explore text and file utilities",
        "/utility-tools"
      ]
    ]
  },
  "utility-tools": {
    "path": "/utility-tools",
    "title": "Free Online Utility Tools – QR Codes, Files & Text",
    "h1": "Free Online Utility Tools",
    "description": "Generate QR codes and passwords, inspect file metadata, identify file types, calculate checksums and encode or decode Base64 and URLs.",
    "meta": "Generate QR codes and passwords, inspect file metadata and types, calculate checksums or encode and decode Base64 and URLs in focused tools.",
    "heading": "Inspect files and prepare reusable text or QR codes",
    "paragraphs": [
      "Check a file's available metadata and detected type, compare a checksum with a trusted value, generate a password or encode text for a URL. Each utility has its own input and output options.",
      "Text and URL QR generation runs in your browser, while generating a QR for an uploaded file uses sharing storage and creates an expiring download URL. Base64 is encoding, not encryption, and metadata availability depends on the file."
    ],
    "faqs": [
      [
        "Do file QR codes store the document inside the QR?",
        "No. Requesting generation uploads the selected file and encodes a sharing download URL. Anyone with the QR or URL can access the file while the share is active. Check the displayed expiry."
      ],
      [
        "Does Base64 protect confidential text?",
        "No. Base64 is a reversible representation of data, not encryption or password protection. Use it only when an application requires that format."
      ],
      [
        "Does a matching checksum prove a file is trustworthy?",
        "A matching checksum helps compare file bytes with a trusted expected value. It does not establish who supplied the file or prove the file is free of harmful content."
      ],
      [
        "Can the metadata viewer remove every hidden detail?",
        "No. The viewer inspects available metadata in supported files; inspection is not a guarantee of complete removal or anonymity. Review the actual fields and the sharing implications before sending a file."
      ]
    ],
    "links": [
      [
        "Generate a QR code",
        "/utility-tools/qr-generator"
      ],
      [
        "Inspect file metadata",
        "/utility-tools/metadata"
      ],
      [
        "Read file-handling guidance",
        "/privacy-policy"
      ]
    ]
  }
};

export const CATEGORY_TOOL_DESCRIPTIONS: Record<string, string> = {
  "/conversion/pdf-to-word": "Create a DOCX using the available editable or visual-fidelity mode.",
  "/conversion/pdf-to-excel": "Extract supported PDF table content into an XLSX spreadsheet.",
  "/conversion/pdf-to-ppt": "Create PPTX slides from PDF pages using available conversion modes.",
  "/conversion/pdf-to-jpg": "Render selected PDF pages as JPG images.",
  "/conversion/pdf-to-png": "Render PDF pages as PNG images.",
  "/conversion/pdf-to-txt": "Extract selectable PDF text into a TXT file.",
  "/conversion/pdf-to-html": "Convert supported PDF content into an HTML document.",
  "/conversion/pdf-to-pdfa": "Convert a supported PDF for archival use; check output compatibility.",
  "/conversion/word-to-pdf": "Convert supported DOC and DOCX documents into a shareable PDF.",
  "/conversion/excel-to-pdf": "Turn supported XLS or XLSX sheets into PDF pages.",
  "/conversion/ppt-to-pdf": "Convert supported PowerPoint presentations into PDF pages.",
  "/conversion/word-to-txt": "Save supported Word document text as a TXT file.",
  "/conversion/word-to-html": "Export supported Word content in HTML format.",
  "/conversion/excel-to-csv": "Export supported spreadsheet rows and values as CSV.",
  "/conversion/jpg-to-png": "Convert JPG to PNG without recovering previously lost detail.",
  "/conversion/png-to-jpg": "Create JPG output from PNG; JPG does not retain transparency.",
  "/conversion/webp-to-jpg": "Convert a supported WebP image into JPG output.",
  "/conversion/jpg-to-webp": "Create WebP output from a JPG photo.",
  "/conversion/png-to-webp": "Convert supported PNG images into WebP output.",
  "/conversion/svg-to-png": "Render supported SVG artwork into a PNG image.",
  "/conversion/jpg-to-pdf": "Arrange JPG images into a PDF document.",
  "/conversion/png-to-pdf": "Create PDF pages from selected PNG images.",
  "/conversion/images-to-pdf": "Combine supported images into a PDF in your chosen order.",
  "/conversion/txt-to-pdf": "Create PDF pages from a plain-text file.",
  "/conversion/html-to-pdf": "Convert supported HTML content into a PDF document.",
  "/conversion/csv-to-excel": "Turn CSV rows and columns into an XLSX workbook.",
  "/conversion/rtf-to-word": "Convert supported RTF documents into DOCX format.",
  "/editor?type=pdf": "Edit supported PDF text and add content or annotations directly.",
  "/editor?type=word": "Create or edit supported Word documents and download a DOCX.",
  "/pdf/merge": "Combine PDFs in your selected document order.",
  "/pdf/split": "Separate a PDF by page ranges or the available split options.",
  "/pdf/organize": "Reorder, rotate or remove PDF pages before export.",
  "/pdf-tools/delete-pages": "Choose unwanted PDF pages and save the remaining pages.",
  "/pdf-tools/extract": "Save selected PDF pages in a separate document.",
  "/pdf-tools/rotate": "Rotate selected PDF pages and download the result.",
  "/pdf-tools/page-numbers": "Add page numbers using the available position and style options.",
  "/pdf-tools/watermark": "Add a visible watermark with the available text or image settings.",
  "/pdf/protect": "Add password protection and supported PDF permission settings.",
  "/pdf/unlock": "Remove PDF protection using a known authorized password.",
  "/compression/pdf": "Compare compression levels or try a target size; results vary.",
  "/compression/jpg": "Reduce JPG bytes with quality and progressive-output controls.",
  "/compression/png": "Choose available PNG optimization or lossless options.",
  "/compression/webp": "Use available lossy or lossless WebP compression settings.",
  "/compression/compress-image": "Try a target size for supported images and check actual output bytes.",
  "/compression/create-zip": "Package selected files and folders into a ZIP archive.",
  "/compression/extract-zip": "Choose ZIP contents to save while retaining folder paths.",
  "/image-tools/crop": "Crop a supported image to your selected area and proportions.",
  "/image-tools/resize": "Change image pixel dimensions while checking aspect ratio.",
  "/image-tools/editor": "Adjust, annotate and export supported images in your browser.",
  "/image-tools/background-remover": "Upload a supported image for server-based background removal.",
  "/text-tools/word-counter": "Count words, characters and reading-time estimates in a draft.",
  "/text-tools/character-counter": "Compare character counts with or without spaces and other measures.",
  "/text-tools/sentence-counter": "Count sentences and inspect sentence-length information.",
  "/text-tools/case-converter": "Switch text between uppercase, lowercase and other case styles.",
  "/text-tools/remove-spaces": "Clean extra spaces, tabs and blank lines using available options.",
  "/text-tools/remove-duplicates": "Remove repeated lines or review duplicates with comparison options.",
  "/text-tools/formatter": "Split, join, number and clean text with reusable formatting options.",
  "/text-tools/sorter": "Sort items with independent input delimiters and output separators.",
  "/text-tools/compare": "Inspect inserted, removed and changed text between two drafts.",
  "/text-tools/find-replace": "Find and replace literal text or supported regular-expression matches.",
  "/utility-tools/file-hash": "Calculate file checksums and compare a trusted expected value.",
  "/utility-tools/file-type": "Inspect binary signatures and compare the detected file type.",
  "/utility-tools/metadata": "Inspect available image, PDF and DOCX metadata fields.",
  "/utility-tools/password-generator": "Generate random passwords or passphrases with chosen options.",
  "/utility-tools/qr-generator": "Create QR codes; file uploads generate expiring sharing links.",
  "/utility-tools/base64-encode": "Represent text or supported file bytes as Base64 output.",
  "/utility-tools/base64-decode": "Decode Base64 text or data URIs into text or file bytes.",
  "/utility-tools/url-encode": "Percent-encode text, query values or a URL.",
  "/utility-tools/url-decode": "Read percent-encoded URLs and query values without opening them."
};
