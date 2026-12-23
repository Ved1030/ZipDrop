type WorkspaceContent = {
  faqs: [string, string][];
  feature: string;
  meta?: string;
};

// These routes accept the corresponding downloaded or exported file formats.
const nativeImports: Record<string, { app: string; format: string; meta?: string }> = {
  "/conversion/word-to-pdf": { app: "Google Docs", format: "DOCX", meta: "Convert Word documents to PDF online. Import a Google Docs file from Drive as DOCX or choose a local Word file, then download the PDF." },
  "/conversion/excel-to-pdf": { app: "Google Sheets", format: "XLSX", meta: "Convert Excel spreadsheets to PDF online. Import a Google Sheets file from Drive as XLSX or choose a local spreadsheet to convert." },
  "/conversion/excel-to-csv": { app: "Google Sheets", format: "XLSX", meta: "Convert Excel spreadsheets to CSV online. Import a Google Sheets file from Drive as XLSX or choose a local Excel file for conversion." },
  "/conversion/ppt-to-pdf": { app: "Google Slides", format: "PPTX", meta: "Convert PowerPoint presentations to PDF online. Import a Google Slides file from Drive as PPTX or choose a local presentation to convert." },
  "/conversion/word-to-txt": { app: "Google Docs", format: "DOCX" },
  "/conversion/word-to-html": { app: "Google Docs", format: "DOCX" },
};

const imageInputs = new Set([
  "/compression/jpg", "/compression/png", "/compression/webp", "/compression/compress-image", "/image-tools/background-remover",
]);

const pdfInputs = new Set([
  "/pdf/merge", "/pdf/split", "/pdf/protect", "/pdf/unlock",
  "/pdf-tools/delete-pages", "/pdf-tools/extract", "/pdf-tools/rotate", "/pdf-tools/page-numbers",
  "/pdf-tools/watermark", "/pdf-tools/edit", "/compression/pdf", "/conversion/pdf-to-word",
  "/conversion/pdf-to-excel", "/conversion/pdf-to-ppt", "/conversion/pdf-to-jpg",
  "/conversion/pdf-to-png", "/conversion/pdf-to-html", "/conversion/pdf-to-txt", "/conversion/pdf-to-pdfa",
]);

export function getGoogleWorkspaceContent(path: string): WorkspaceContent | undefined {
  const native = nativeImports[path];
  if (native) return {
    feature: `Google Drive import for ${native.app} files`,
    meta: native.meta,
    faqs: [[`Can I import a ${native.app} file from Google Drive?`, `Yes. Choose Google Drive, authorize access and select the file. ZipDrop exports it as ${native.format} before conversion. The exported file must meet this tool's limits.`]],
  };
  if (pdfInputs.has(path)) return {
    feature: "Google Drive import for PDF files",
    faqs: [["Can I import a PDF from Google Drive?", "Yes. Choose Google Drive, authorize access and select your PDF. The imported file must meet this tool's file type and size limits."]],
  };
  if (imageInputs.has(path)) return {
    feature: "Google Drive import for supported images",
    faqs: [["Can I import an image from Google Drive?", "Yes. Choose Google Drive, authorize access and select a supported image. The tool's image format and size limits still apply."]],
  };
  return undefined;
}
