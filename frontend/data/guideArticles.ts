import type { BlogMeta } from "@/components/BlogArticleShared";

export type GuideArticle = BlogMeta & {
  intro: string;
  related: { href: string; label: string }[];
};

const date = "2026-12-11";

export const GUIDE_ARTICLES: GuideArticle[] = [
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
];

export function getGuideArticle(slug: string) {
  return GUIDE_ARTICLES.find((article) => article.slug === slug);
}
