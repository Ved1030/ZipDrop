export type ToolGuide = { href: string; label: string };

const SHARING_GUIDES: ToolGuide[] = [
  { href: "/blog/share-files-without-email", label: "How to share files without email" },
  { href: "/blog/web-file-transfer", label: "File sharing without installing an app" },
  { href: "/blog/send-large-files-online", label: "How to send large files without registration" },
  { href: "/blog/share-text-files-between-devices", label: "How to share text between devices" },
];

const PDF_GUIDES: ToolGuide[] = [
  { href: "/blog/compress-pdf-without-losing-quality", label: "Compress a PDF without losing quality" },
  { href: "/blog/merge-multiple-pdf-files", label: "Merge multiple PDF files into one" },
  { href: "/blog/edit-pdf-documents-online", label: "Edit a PDF document online" },
];

export const TOOL_GUIDES: Record<string, ToolGuide[]> = {
  "share-file": SHARING_GUIDES,
  "compress-pdf": PDF_GUIDES,
  "compress-pdf-under-100kb": PDF_GUIDES,
  "merge-pdf": PDF_GUIDES,
  "unlock-pdf": PDF_GUIDES,
  "protect-pdf": PDF_GUIDES,
  "split-pdf": PDF_GUIDES,
  "organize-pdf": PDF_GUIDES,
  "pdf-to-word": [
    { href: "/blog/edit-pdf-documents-online", label: "Edit a PDF document online" },
    { href: "/blog/compress-pdf-without-losing-quality", label: "Compress a PDF without losing quality" },
  ],
  "word-editor": [
    { href: "/blog/edit-pdf-documents-online", label: "Edit a PDF document online" },
    { href: "/blog/merge-multiple-pdf-files", label: "Merge multiple PDF files into one" },
  ],
  "remove-background": [
    { href: "/blog/remove-image-background-free", label: "Remove an image background for free" },
    { href: "/blog/convert-heic-to-jpg-online", label: "Convert HEIC to JPG online" },
  ],
  "png-to-jpg": [
    { href: "/blog/convert-heic-to-jpg-online", label: "Convert HEIC to JPG online" },
    { href: "/blog/remove-image-background-free", label: "Remove an image background for free" },
  ],
  "jpg-to-png": [
    { href: "/blog/remove-image-background-free", label: "Remove an image background for free" },
    { href: "/blog/convert-heic-to-jpg-online", label: "Convert HEIC to JPG online" },
  ],
  "compress-image": [
    { href: "/blog/convert-heic-to-jpg-online", label: "Convert HEIC to JPG online" },
    { href: "/blog/remove-image-background-free", label: "Remove an image background for free" },
  ],
};
