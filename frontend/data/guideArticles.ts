import { IMAGE_EDITOR_GUIDES } from "./imageEditorGuides";
import type { BlogMeta } from "@/components/BlogArticleShared";
import { BLOG_POSTS } from "@/data/blogPosts";

export type GuideArticle = BlogMeta & {
  intro: string;
  related: { href: string; label: string }[];
};

const date = "2026-12-11";
const expansionDate = "2026-12-14";

export const GUIDE_ARTICLES: GuideArticle[] = [
  ...IMAGE_EDITOR_GUIDES,
  {
    slug: "transfer-files-between-any-device",
    title: "Transfer Files Between Any Device | ZipDrop",
    description: "A practical guide to sharing photos, documents and folders between phones, laptops and other devices with ZipDrop.",
    published: date,
    modified: date,
    category: "File Sharing",
    icon: "share",
    readingTime: 6,
    keywords: ["transfer files between devices", "share files online", "phone to laptop transfer"],
    cta: { href: "/#share-receive", label: "Open ZipDrop sharing" },
    intro: "ZipDrop lets you move files between devices without creating an account. Pick the right transfer method for the size of your selection, then share the four-character code with the receiver.",
    sections: ["Choose the right transfer method", "Send files from the Share card", "Receive files on another device", "Keep the transfer reliable"],
    faqs: [
      { q: "Do I need an account to share files?", a: "No. ZipDrop sharing is designed for one-time transfers without an account." },
      { q: "How long are server-stored files available?", a: "Selections up to 1 GB use temporary encrypted storage and expire after 15 minutes." },
      { q: "What happens with a larger selection?", a: "Selections above 1 GB use a direct browser-to-browser transfer while the sender keeps the page open." },
    ],
    related: [
      { href: "/blog/share-files-without-email", label: "How to Share Files Without Email" },
      { href: "/blog/send-large-files-online", label: "How to Send Large Files Without Registration" },
      { href: "/blog/phone-to-pc-file-transfer", label: "How to Transfer Files From Phone to PC" },
    ],
  },
  {
    slug: "convert-files-without-installing-software",
    title: "Convert Files Without Installing Software | ZipDrop",
    description: "Learn how to choose the right ZipDrop converter for PDFs, Word documents and common image formats.",
    published: date,
    modified: date,
    category: "File Conversion",
    icon: "convert",
    readingTime: 6,
    keywords: ["convert files online", "pdf converter", "word converter", "image converter"],
    cta: { href: "/conversion", label: "Explore conversion tools" },
    intro: "Browser-based conversion is useful when you need a quick format change on a computer or phone. This guide explains how to select a ZipDrop converter, check the result and download it safely.",
    sections: ["Pick a converter", "Upload and review your source", "Check the converted result", "Choose a suitable output format"],
    faqs: [
      { q: "Which files should I convert first?", a: "Start with the dedicated tool that matches your source and desired output, then follow its on-screen settings." },
      { q: "Can I use the converters on a phone?", a: "Yes. ZipDrop tool pages are responsive and can be used from a modern mobile browser." },
      { q: "Should I keep the original file?", a: "Yes. Keep the original until you have opened the converted file and confirmed that its layout and content are correct." },
    ],
    related: [
      { href: "/blog/convert-heic-to-jpg-online", label: "How to Convert HEIC to JPG Online" },
      { href: "/blog/merge-multiple-pdf-files", label: "How to Merge Multiple PDF Files Into One" },
      { href: "/conversion", label: "Browse all Conversion Tools" },
    ],
  },
  {
    slug: "reduce-file-size-easily",
    title: "Reduce File Size Easily | ZipDrop",
    description: "Use browser-based PDF and image compression to reduce file size while checking quality before downloading.",
    published: date,
    modified: date,
    category: "Compression",
    icon: "compress",
    readingTime: 5,
    keywords: ["reduce file size", "compress pdf", "compress image online"],
    cta: { href: "/compression", label: "Open compression tools" },
    intro: "Smaller files upload faster, use less storage and are easier to send. ZipDrop provides compression tools for common documents and images, with a preview or result step so you can check the trade-off.",
    sections: ["Decide how much reduction you need", "Compress a document", "Compress an image", "Check quality and file size"],
    faqs: [
      { q: "Does compression always reduce quality?", a: "Not always. Lossless options preserve content, while image and PDF settings may trade a little detail for a smaller file." },
      { q: "What should I do after compression?", a: "Open the generated file, check important pages or images, and keep the original if you may need maximum quality later." },
      { q: "Can I compress a folder?", a: "Create ZIP is useful for packaging several files together; compression settings apply to the archive rather than changing each source file." },
    ],
    related: [
      { href: "/blog/compress-pdf-without-losing-quality", label: "How to Compress a PDF Without Losing Quality" },
      { href: "/blog/create-and-extract-zip-files", label: "Create and Extract ZIP Files" },
      { href: "/compression", label: "Browse all Compression Tools" },
    ],
  },
  {
    slug: "manage-and-edit-pdf-documents",
    title: "Manage and Edit PDF Documents | ZipDrop",
    description: "A practical workflow for merging, splitting, rotating, numbering, watermarking and organizing PDF pages online.",
    published: date,
    modified: date,
    category: "PDF Tools",
    icon: "pdf",
    readingTime: 7,
    keywords: ["manage pdf online", "merge pdf", "split pdf", "rotate pdf"],
    cta: { href: "/pdf-tools", label: "Explore PDF tools" },
    intro: "PDF tasks are easier when you work from a copy, preview the page order and verify the generated document. Use ZipDrop’s focused PDF tools for page-level changes without installing desktop software.",
    sections: ["Start with a working copy", "Organize pages", "Add page details", "Review and download the PDF"],
    faqs: [
      { q: "Can I reorder pages before downloading?", a: "Use the PDF page-management tool that matches the task, then review the page thumbnails and output before downloading." },
      { q: "When should I add a watermark?", a: "Add a watermark when a document needs visible ownership or status text; preview the placement before creating the final PDF." },
      { q: "Should I verify the final PDF?", a: "Yes. Open the downloaded file and check page count, orientation, text and any annotations that matter to your workflow." },
    ],
    related: [
      { href: "/blog/merge-multiple-pdf-files", label: "How to Merge Multiple PDF Files Into One" },
      { href: "/pdf-tools", label: "Browse all PDF Tools" },
      { href: "/conversion/pdf-tools/page-numbers", label: "Add page numbers to a PDF" },
    ],
  },
  {
    slug: "edit-images-like-a-pro",
    title: "Edit Images Like a Pro | ZipDrop",
    description: "Learn a simple browser-based image workflow for cropping, resizing, enhancing and removing backgrounds.",
    published: date,
    modified: date,
    category: "Image Tools",
    icon: "image",
    readingTime: 6,
    keywords: ["edit images online", "crop image", "resize image", "remove background"],
    cta: { href: "/image-tools/editor", label: "Open Image Editor" },
    intro: "Good image editing starts with the crop and ends with an export that fits its destination. ZipDrop keeps the workflow in your browser, with dedicated crop, resize and editor pages for common tasks.",
    sections: ["Choose the right image tool", "Crop and compose", "Resize for the destination", "Enhance and export"],
    faqs: [
      { q: "Should I crop before resizing?", a: "Usually yes. Cropping first removes unwanted composition, so the final resize uses pixels on the subject you want to keep." },
      { q: "Which format should I export?", a: "JPEG is useful for photographs, PNG preserves transparency, and WebP can be a compact choice when the destination supports it." },
      { q: "Can I remove an image background?", a: "Use the Background Remover tool when you need server processing, then review the result before downloading." },
    ],
    related: [
      { href: "/image-tools/crop", label: "Crop an image online" },
      { href: "/image-tools/resize", label: "Resize an image online" },
      { href: "/image-tools/background-remover", label: "Remove an image background" },
    ],
  },
  {
    slug: "create-and-extract-zip-files",
    title: "Create and Extract ZIP Files | ZipDrop",
    description: "Package files and folders into a ZIP archive or extract an archive while preserving its folder structure.",
    published: date,
    modified: date,
    category: "Compression",
    icon: "zip",
    readingTime: 6,
    keywords: ["create zip online", "extract zip online", "zip folders"],
    cta: { href: "/compression/create-zip", label: "Create a ZIP archive" },
    intro: "ZIP archives make a group of files easier to move and download. ZipDrop’s browser-based tools let you choose files or folders, review the archive contents and extract only what you need.",
    sections: ["Create an archive", "Keep folders organized", "Extract selected files", "Check the archive safely"],
    faqs: [
      { q: "Will folders keep their structure?", a: "Yes. When folder entries are selected, their relative paths are used so the archive can recreate the same hierarchy." },
      { q: "Can I extract only some files?", a: "Use Extract ZIP to review the archive and select individual files or folders before downloading the result." },
      { q: "What if an archive is corrupted or protected?", a: "The tool reports unsupported or unreadable archives clearly; password-protected archives require a compatible password-aware tool." },
    ],
    related: [
      { href: "/compression/extract-zip", label: "Extract a ZIP archive" },
      { href: "/compression", label: "Browse all Compression Tools" },
      { href: "/blog/reduce-file-size-easily", label: "Reduce File Size Easily" },
    ],
  },
  {
    slug: "convert-excel-to-pdf-keep-formatting",
    title: "Convert Excel to PDF Without Losing Formatting",
    description: "Learn how to turn XLS and XLSX spreadsheets into PDFs, review page breaks and keep charts, tables and formulas clear before you download.",
    published: expansionDate,
    modified: expansionDate,
    category: "File Conversion",
    icon: "convert",
    readingTime: 6,
    keywords: ["excel to pdf", "xlsx to pdf", "xls to pdf"],
    cta: { href: "/conversion/excel-to-pdf", label: "Convert Excel to PDF" },
    intro: "An Excel workbook can look different when it is printed or shared as a PDF. A short review before conversion helps you catch clipped columns, unexpected page breaks and sheets that were not meant to be included.",
    sections: ["Prepare the workbook", "Convert and review each sheet", "Fix layout differences", "Download the final PDF"],
    faqs: [
      { q: "Can I convert both XLS and XLSX files?", a: "The Excel to PDF tool accepts the spreadsheet formats shown in its upload control, including XLS and XLSX." },
      { q: "Will formulas remain editable in the PDF?", a: "A PDF contains the rendered result of the workbook. Check calculated values before downloading if the formulas matter to your reader." },
      { q: "Why are columns moving to another page?", a: "Wide sheets may need different print areas, page breaks or orientation settings in the source workbook before conversion." },
      { q: "Should I keep the workbook after conversion?", a: "Yes. Keep the original workbook so you can adjust a sheet and create another PDF when the layout needs a change." },
    ],
    related: [
      { href: "/blog/convert-files-without-installing-software", label: "Convert Files Without Installing Software" },
      { href: "/blog/manage-and-edit-pdf-documents", label: "Manage and Edit PDF Documents" },
    ],
  },
  {
    slug: "jpg-to-pdf-free-online",
    title: "How to Convert JPG to PDF Free Online",
    description: "Convert JPG images into a PDF online, choose the page layout that fits your files, and check orientation, margins and image order before download.",
    published: expansionDate,
    modified: expansionDate,
    category: "File Conversion",
    icon: "convert",
    readingTime: 6,
    keywords: ["jpg to pdf", "jpg to pdf free online", "convert jpg images"],
    cta: { href: "/conversion/jpg-to-pdf", label: "Convert JPG to PDF" },
    intro: "A PDF is useful when several JPG images need to travel as one document. ZipDrop's JPG converter lets you review the source image, choose the available page options and download a PDF after processing.",
    sections: ["Choose the images", "Set the page options", "Review the preview", "Download and check the PDF"],
    faqs: [
      { q: "Can I combine more than one JPG?", a: "Use the upload control on the converter and follow the page order shown by the tool before creating the PDF." },
      { q: "Can I change the PDF page size?", a: "The converter exposes page size, orientation and margin controls when they apply to the selected images." },
      { q: "Will the original JPG files change?", a: "No. Conversion creates a separate PDF download and leaves the source images on your device unchanged." },
      { q: "Why does the PDF look rotated?", a: "Check the image orientation and the converter's orientation option, then create a new copy after correcting the setting." },
    ],
    related: [
      { href: "/blog/convert-files-without-installing-software", label: "Convert Files Without Installing Software" },
      { href: "/blog/reduce-file-size-easily", label: "Reduce File Size Easily" },
    ],
  },
  {
    slug: "compress-image-without-losing-quality",
    title: "Compress an Image Without Losing Quality",
    description: "Reduce an image file with ZipDrop, choose an output format and quality, then compare dimensions and detail before saving the result.",
    published: expansionDate,
    modified: expansionDate,
    category: "Compression",
    icon: "compress",
    readingTime: 6,
    keywords: ["compress image", "image compression", "reduce image size"],
    cta: { href: "/compression/compress-image", label: "Compress an Image" },
    intro: "Image compression works best when the output is chosen for its destination. A photo for a web form can use different dimensions from a print image, while a logo may need a format that keeps transparent edges.",
    sections: ["Inspect the source image", "Choose a useful output", "Compare detail and dimensions", "Save a repeatable result"],
    faqs: [
      { q: "Does compression always remove visible detail?", a: "The result depends on the format, quality and dimensions you choose. Inspect text, edges and gradients before using the output." },
      { q: "Which format should I choose?", a: "JPEG suits many photographs, PNG is useful for transparency and WebP can be useful when the destination supports it." },
      { q: "Should I resize as well as compress?", a: "If the image is much larger than its display area, resizing first can reduce the amount of data that must be encoded." },
      { q: "Can I keep the original image?", a: "Yes. Download the result as a separate file and retain the source when you may need another quality setting later." },
    ],
    related: [
      { href: "/blog/edit-images-like-a-pro", label: "Edit Images Like a Pro" },
      { href: "/blog/reduce-file-size-easily", label: "Reduce File Size Easily" },
    ],
  },
  {
    slug: "edit-word-document-online-without-login",
    title: "Edit a Word Document Online Without Logging In",
    description: "Edit a Word document in your browser without an account: upload a DOCX, make changes, review the pages and download the edited file.",
    published: expansionDate,
    modified: expansionDate,
    category: "Document Tools",
    icon: "convert",
    readingTime: 6,
    keywords: ["edit word document online", "edit docx online", "word editor online"],
    cta: { href: "/editor", label: "Edit a Word Document" },
    intro: "When a desktop editor is not available, a browser editor can handle a quick wording change, a heading update or a table correction. ZipDrop's editor opens a DOCX in the workspace and keeps the original available while you review the result.",
    sections: ["Open the document", "Make focused edits", "Review pages and formatting", "Download the edited copy"],
    faqs: [
      { q: "Do I need an account to edit a DOCX?", a: "The editor opens from the browser and does not ask you to create an account before you start editing." },
      { q: "Can I edit tables and images?", a: "The editor supports common text, table and image operations; review complex layouts after editing because advanced Word features can vary." },
      { q: "What happens to the original file?", a: "Keep the original upload as your reference and download the edited document as a separate copy." },
      { q: "Can I return to the editor later?", a: "Use the editor's local recovery features when available, and keep a downloaded copy for work that must continue on another device." },
    ],
    related: [
      { href: "/blog/open-docx-without-microsoft-word", label: "Open and Edit a DOCX File Without Word" },
      { href: "/blog/convert-files-without-installing-software", label: "Convert Files Without Installing Software" },
    ],
  },
  {
    slug: "open-docx-without-microsoft-word",
    title: "Open and Edit a DOCX File Without Word",
    description: "Open a DOCX file in a browser when Microsoft Word is unavailable, then edit, review formatting and export a copy for your next step.",
    published: expansionDate,
    modified: expansionDate,
    category: "Document Tools",
    icon: "convert",
    readingTime: 6,
    keywords: ["open docx without word", "edit docx file", "docx viewer online"],
    cta: { href: "/editor", label: "Open a DOCX File" },
    intro: "A DOCX attachment does not require a desktop Word installation just to inspect a paragraph, correct a date or copy a table. The ZipDrop editor provides a browser workspace for those focused tasks.",
    sections: ["Choose the DOCX", "Check the imported layout", "Edit and recheck content", "Export a usable copy"],
    faqs: [
      { q: "Can I read a DOCX on a phone?", a: "A modern mobile browser can open the editor, although a larger screen is more comfortable for tables and page-level layout work." },
      { q: "Will every Word feature look identical?", a: "Common text, images and tables are supported, while unusual fields or application-specific features should be checked after import and export." },
      { q: "Can I create a new document?", a: "Open the editor and start with its blank document option when you need a new file rather than an existing DOCX." },
      { q: "How do I keep a copy of my edits?", a: "Download the exported DOCX and open it in the application used by your recipient to confirm the final layout." },
    ],
    related: [
      { href: "/blog/edit-word-document-online-without-login", label: "Edit a Word Document Online Without Logging In" },
      { href: "/blog/convert-files-without-installing-software", label: "Convert Files Without Installing Software" },
    ],
  },
  {
    slug: "reduce-pdf-size-for-application-upload",
    title: "Reduce a PDF Size for Online Application Uploads",
    description: "Learn how to reduce a PDF for job, visa, university or tax portals while checking readability and the size limit set by the portal.",
    published: expansionDate,
    modified: expansionDate,
    category: "Compression",
    icon: "pdf",
    readingTime: 6,
    keywords: ["reduce pdf size", "compress pdf for upload", "pdf application upload"],
    cta: { href: "/compression/pdf", label: "Compress a PDF" },
    intro: "Many application portals set size limits; check yours before choosing a compression level. A readable PDF is more useful than a tiny file that hides a date, signature or table entry.",
    sections: ["Check the portal requirement", "Choose a starting PDF setting", "Inspect the output", "Prepare the upload copy"],
    faqs: [
      { q: "Which applications may need a smaller PDF?", a: "Job, visa, university and tax portals commonly publish their own upload rules. Read the current instructions for your application." },
      { q: "Should I compress a scanned form?", a: "Yes, but inspect small labels, signatures and checkboxes after processing. Keep the original in case a different setting is needed." },
      { q: "What if the PDF is still above the portal limit?", a: "Try a stronger available setting, remove pages that the application does not request and check whether the portal accepts a different format." },
      { q: "Can I use the same setting for every PDF?", a: "No. Text-heavy, scanned and image-rich PDFs respond differently, so review the output rather than relying on a fixed preset." },
    ],
    related: [
      { href: "/blog/compress-pdf-without-losing-quality", label: "How to Compress a PDF Without Losing Quality" },
      { href: "/blog/manage-and-edit-pdf-documents", label: "Manage and Edit PDF Documents" },
    ],
  },
  {
    slug: "view-file-metadata-online",
    title: "How to See a File's Metadata Online",
    description: "Inspect a file's metadata in your browser, review visible fields and export the report when you need a quick record of file details.",
    published: expansionDate,
    modified: expansionDate,
    category: "Document Tools",
    icon: "zip",
    readingTime: 5,
    keywords: ["view file metadata", "file metadata online", "inspect file details"],
    cta: { href: "/utility-tools/metadata", label: "View File Metadata" },
    intro: "Metadata can explain why two files with similar names behave differently. A quick inspection may show a format, dimensions, timestamps or other fields that help you choose the next tool.",
    sections: ["Choose the metadata tool", "Inspect the visible fields", "Interpret the result", "Export a record when needed"],
    faqs: [
      { q: "What kind of metadata can I see?", a: "The tool reports the fields supported by the selected file type and browser parser. Some formats expose more details than others." },
      { q: "Can I inspect an image and a PDF?", a: "Choose a supported file and review the fields displayed after processing; the available results depend on the format." },
      { q: "Can I download the metadata report?", a: "Use the tool's report action when it is available to save the visible results for your records." },
      { q: "Why is a field missing?", a: "The source file may not contain that field, or the format may keep it in a structure the browser parser does not expose." },
    ],
    related: [
      { href: "/blog/convert-files-without-installing-software", label: "Convert Files Without Installing Software" },
      { href: "/blog/reduce-file-size-easily", label: "Reduce File Size Easily" },
    ],
  },
];

const legacyIcon = (category: string): NonNullable<GuideArticle["icon"]> =>
  category === "PDF Tools" ? "pdf" : category === "Image Tools" ? "image" : category === "Compression" ? "compress" : category === "File Conversion" || category === "Document Tools" ? "convert" : "share";

function legacyDetails(slug: string, title: string, category: string) {
  const name = title.replace(/\s*\|\s*ZipDrop\s*$/i, "");
  if (slug.includes("clipboard")) return {
    intro: `${name} is about moving short text between devices without turning a note into an email thread. Compare the browser workflow with the limits of a system clipboard and choose the method that fits the content.`,
    sections: ["Choose text sharing or a clipboard workflow", "Send the text", "Check what the receiver can copy", "What to do if the text does not arrive"],
    cta: { href: "/#share-receive", label: "Share text with ZipDrop" },
    related: [{ href: "/blog/share-text-files-between-devices", label: "Share Text Between Devices" }, { href: "/text-tools/formatter", label: "Format Text" }],
  };
  if (slug.includes("airdrop")) return {
    intro: `${name} compares device-transfer choices when AirDrop is unavailable or the devices do not share the same ecosystem. Match the method to the operating systems, network and file size instead of assuming one workflow fits every transfer.`,
    sections: ["Check the devices involved", "Choose a browser or local-network method", "Send and receive the file", "What to do if devices cannot connect"],
    cta: { href: "/#share-receive", label: "Open ZipDrop sharing" },
    related: [{ href: "/blog/transfer-files-between-any-device", label: "Transfer Files Between Any Device" }, { href: "/blog/web-file-transfer", label: "Share Files Without Installing an App" }],
  };
  if (slug.includes("android") || slug.includes("iphone") || slug.includes("phone") || slug.includes("mobile")) return {
    intro: `${name} explains a practical phone-to-computer transfer workflow. Start with the browser or connection already available, keep the sender and receiver identifiable, and verify the downloaded file before deleting the source.`,
    sections: ["Prepare the phone and computer", "Choose a transfer method", "Receive the download", "What to do if the transfer stalls"],
    cta: { href: "/#share-receive", label: "Transfer a file with ZipDrop" },
    related: [{ href: "/blog/transfer-files-between-any-device", label: "Transfer Files Between Any Device" }, { href: "/blog/share-files-without-email", label: "Share Files Without Email" }],
  };
  if (slug.includes("large") || slug.includes("send-files") || slug.includes("upload")) return {
    intro: `${name} focuses on selecting a transfer method for larger files. Check the combined size, the receiver's available space and whether the sender must remain connected before you start.`,
    sections: ["Check size and connection requirements", "Start the share", "Keep the right device available", "What to do if the transfer is too large"],
    cta: { href: "/#share-receive", label: "Share files with ZipDrop" },
    related: [{ href: "/blog/transfer-files-between-any-device", label: "Transfer Files Between Any Device" }, { href: "/blog/send-files-via-link", label: "Send Files via Link vs a 4-Character Code" }],
  };
  if (category === "PDF Tools") return {
    intro: `${name} explains a focused PDF workflow. Keep the original, use the dedicated PDF tool for the page or editing task, and inspect the downloaded document before sharing or submitting it.`,
    sections: ["Choose the right PDF workflow", "Process a copy", "Check pages and text", "What to do if the PDF changes"],
    cta: { href: "/pdf-tools", label: "Explore PDF tools" },
    related: [{ href: "/pdf-tools", label: "Browse PDF Tools" }, { href: "/pdf-editor", label: "Open the Native PDF Editor" }],
  };
  if (category === "Compression") return {
    intro: `${name} explains how to reduce or package files while keeping the original available. Choose a setting that matches the destination and inspect the generated file rather than relying on a promised percentage reduction.`,
    sections: ["Choose a compression or archive workflow", "Process the source copy", "Inspect size and quality", "What to do if the result is not suitable"],
    cta: { href: "/compression", label: "Explore compression tools" },
    related: [{ href: "/compression", label: "Browse Compression Tools" }, { href: "/blog/compress-pdf-without-losing-quality", label: "Compress a PDF Without Losing Quality" }],
  };
  if (category === "Image Tools") return {
    intro: `${name} covers an image task that is easiest to verify with a preview. Keep the source image, choose the output format for its use case and check dimensions, transparency and edges before downloading.`,
    sections: ["Choose the image tool", "Adjust the image", "Preview the export", "What to do if the result needs correction"],
    cta: { href: "/image-tools", label: "Explore image tools" },
    related: [{ href: "/image-tools/editor", label: "Open Image Editor" }, { href: "/image-tools/resize", label: "Resize an Image" }],
  };
  if (category === "File Conversion" || category === "Document Tools") return {
    intro: `${name} explains how to choose a source and output format, review the converted result and keep the original when layout or feature fidelity matters.`,
    sections: ["Choose the source and output", "Upload the original", "Review the converted file", "What to do if formatting changes"],
    cta: { href: "/conversion", label: "Explore conversion tools" },
    related: [{ href: "/conversion", label: "Browse Conversion Tools" }, { href: "/editor", label: "Open the Word Editor" }],
  };
  return {
    intro: `${name} provides practical guidance for completing this file task with ZipDrop. Start with the matching tool, review the output and keep the source until the result is accepted.`,
    sections: ["Choose the right tool", "Complete the task", "Review the result", "What to do if something is missing"],
    cta: { href: "/", label: "Open ZipDrop" }, related: [{ href: "/", label: "Explore ZipDrop" }],
  };
}

const existingGuideSlugs = new Set(GUIDE_ARTICLES.map((article) => article.slug));
const LEGACY_GUIDE_ARTICLES: GuideArticle[] = BLOG_POSTS.filter((post) => !existingGuideSlugs.has(post.slug)).map((post) => {
  const detail = legacyDetails(post.slug, post.title, post.category);
  const title = post.title.replace(/\s*\|\s*ZipDrop\s*$/i, "");
  const published = post.published;
  const modified = post.modified;
  return {
    slug: post.slug, title, description: post.description, published, modified, category: post.category,
    icon: legacyIcon(post.category), readingTime: post.readingTime, keywords: [post.title.toLowerCase()],
    cta: detail.cta, intro: detail.intro, sections: detail.sections,
    faqs: [
      { q: `What is the main point of ${title}?`, a: detail.intro },
      { q: "Which ZipDrop workflow is relevant?", a: `Start with the ${post.category.toLowerCase()} workflow described in this guide, then review the tool's current controls before processing a file.` },
      { q: "Should I keep the original file?", a: "Yes. Keep the source until you have opened the result and confirmed that its content, layout and format meet your needs." },
      { q: "What if the result is different?", a: "Review the tool's limitations, try the source again with a suitable option and use the linked related workflow when the task needs another format or editor." },
    ],
    related: detail.related,
  };
});

export const ALL_GUIDE_ARTICLES: GuideArticle[] = [...GUIDE_ARTICLES, ...LEGACY_GUIDE_ARTICLES];

export function getGuideArticle(slug: string) {
  return ALL_GUIDE_ARTICLES.find((article) => article.slug === slug);
}
