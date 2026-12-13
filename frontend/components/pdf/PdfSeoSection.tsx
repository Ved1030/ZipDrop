import ToolSeoSection from "@/components/ToolSeoSection";

type PdfSeoEntry = {
  title: string;
  intro: string;
  steps: string[];
  limits: string;
  faqs: Array<{ question: string; answer: string }>;
  links: Array<{ label: string; href: string }>;
};

const commonLinks = [
  { label: "PDF Tools", href: "/pdf-tools" },
  { label: "Compress PDF", href: "/compression/pdf" },
  { label: "PDF to Word", href: "/conversion/pdf-to-word" },
];

export const PDF_SEO: Record<string, PdfSeoEntry> = {
  delete: {
    title: "Delete selected PDF pages",
    intro: "Delete PDF Pages lets you review thumbnails, mark pages or enter a range, and create a new document with the unwanted pages removed. It is useful for removing blank scans, duplicate pages or sections that should not be included in a final submission.",
    steps: ["Choose a PDF and wait for the page thumbnails.", "Click thumbnails or enter a range such as 2-4, 8.", "Use Select all or Clear selection to adjust the pages marked for deletion.", "Choose Delete Selected Pages and download the remaining PDF."],
    limits: "The source must be a non-empty PDF up to 50 MB and at least one page must remain in the result.",
    faqs: [
      { question: "Can I delete a range of pages?", answer: "Yes. Enter comma-separated page numbers and ranges in Custom page range." },
      { question: "Can I keep the original PDF?", answer: "Yes. The tool creates a separate output file, so the selected source file is left as it was." },
      { question: "What happens if I select every page?", answer: "The tool asks you to keep at least one page so the output remains a valid document." },
    ],
    links: [{ label: "Extract PDF Pages", href: "/pdf-tools/extract" }, { label: "Organize PDF pages", href: "/pdf/organize" }, ...commonLinks],
  },
  extract: {
    title: "Extract pages from a PDF",
    intro: "Extract PDF Pages creates a new document from the thumbnails or ranges you select. Choose a single PDF output or separate PDFs in a ZIP when you need individual pages for invoices, chapters, forms or other parts of a larger document.",
    steps: ["Upload a PDF and review its thumbnails.", "Click the pages to extract or enter a range such as 1-3, 7.", "Choose Single PDF or Separate PDFs (ZIP).", "Select Extract Pages and download the result."],
    limits: "The source must be a non-empty PDF up to 50 MB; selected ranges must refer to pages in the uploaded document.",
    faqs: [
      { question: "Can I extract non-consecutive pages?", answer: "Yes. Select thumbnails or enter comma-separated values such as 1, 4, 9-11." },
      { question: "When is a ZIP created?", answer: "Choose Separate PDFs (ZIP) to receive one PDF for each selected page." },
      { question: "Does extraction change the source?", answer: "No. Extraction generates a new PDF or ZIP for download." },
    ],
    links: [{ label: "Delete PDF Pages", href: "/pdf-tools/delete-pages" }, { label: "Split PDF", href: "/pdf/split" }, ...commonLinks],
  },
  merge: {
    title: "Merge PDF files online",
    intro: "Merge PDF combines selected documents into one PDF in the order you choose. It is useful for assembling reports, applications, invoices or scanned pages before sharing or submitting them. Files are handled in the browser workspace and the result keeps the source pages as PDF pages.",
    steps: ["Choose Add PDF files and select the documents to combine.", "Drag the file rows to set the final order.", "Select Merge PDF and wait for the processing result.", "Use Download in the result card to save the combined document."],
    limits: "Each input must be a non-empty PDF up to 50 MB; the tool accepts up to 10 input files.",
    faqs: [
      { question: "Can I change the order before merging?", answer: "Yes. Reorder the selected file rows before choosing Merge PDF." },
      { question: "Does merging convert the pages to images?", answer: "No. The tool copies PDF pages into a new PDF document." },
      { question: "Can I merge a Word file here?", answer: "No. Convert it to PDF first, then add the resulting PDF." },
    ],
    links: [...commonLinks, { label: "Split PDF", href: "/pdf/split" }],
  },
  split: {
    title: "Split PDF by pages or ranges",
    intro: "Split PDF creates separate documents from one source PDF. Choose page ranges, a repeating page count or one output per page, making it practical for separating chapters, invoices or individual forms. The page preview and range controls show exactly which pages will be included before you download the result.",
    steps: ["Drag a PDF into the upload area or choose a file.", "Select By Page Ranges, Every N Pages or Every Page.", "Enter ranges such as 1-5, 8, 10-12 when using ranges.", "Choose Split PDF and download the generated PDF or ZIP."],
    limits: "The source must be a non-empty PDF up to 50 MB; page ranges are limited to the pages present in the file.",
    faqs: [
      { question: "Can I split several ranges at once?", answer: "Yes. Separate ranges with commas, for example 1-3, 7, 10-12." },
      { question: "What does Every Page create?", answer: "It creates one PDF for each page and packages the outputs for download." },
      { question: "Will the original PDF be changed?", answer: "No. Splitting produces new output files and leaves your selected source unchanged." },
    ],
    links: [...commonLinks, { label: "Organize PDF pages", href: "/pdf/organize" }],
  },
  organize: {
    title: "Organize PDF pages online",
    intro: "Organize PDF Pages gives you a thumbnail view for reordering, rotating and removing pages. It helps prepare a clean submission, rearrange a document assembled from scans or remove pages that are no longer needed. Review the page order visually before saving the new PDF.",
    steps: ["Choose a PDF and wait for its page thumbnails to load.", "Drag pages into the order you need.", "Use each thumbnail's rotate or remove control as required.", "Select Download Organized PDF to create and save the result."],
    limits: "The source must be a non-empty PDF up to 50 MB; processing uses the pages contained in the uploaded document.",
    faqs: [
      { question: "Can I rotate only one page?", answer: "Yes. Select the rotate control on the page thumbnail you want to adjust." },
      { question: "Can I remove several pages?", answer: "Yes. Mark the pages to remove, while keeping at least one page in the output." },
      { question: "Does the page preview change the source file?", answer: "No. Changes are applied only when the new PDF is generated." },
    ],
    links: [...commonLinks, { label: "Delete PDF Pages", href: "/pdf-tools/delete-pages" }],
  },
  protect: {
    title: "Protect a PDF with a password",
    intro: "Protect PDF lets you add a password for opening a document or set permission controls for printing, copying and editing. It is useful when you need to distribute a PDF with a defined access or action policy. Choose the mode that matches how recipients should use the resulting file.",
    steps: ["Choose a PDF file up to the displayed limit.", "Select Password to open or Restrict actions only.", "Enter and confirm the password, then select the permissions when shown.", "Choose Protect PDF and download the generated document."],
    limits: "The source PDF must be non-empty and no larger than 50 MB; password length depends on the selected AES-128 or AES-256 mode.",
    faqs: [
      { question: "Can I protect a PDF without a password to open it?", answer: "Yes. Choose Restrict actions only and select the actions to block." },
      { question: "Which password is needed for permissions?", answer: "Use the owner password configured for the document when setting permission controls." },
      { question: "Can viewers ignore PDF permissions?", answer: "Some PDF viewers may not enforce every permission flag, so test the output in the viewer your recipients use." },
    ],
    links: [{ label: "Unlock PDF", href: "/pdf/unlock" }, ...commonLinks],
  },
  unlock: {
    title: "Unlock a PDF you own",
    intro: "Unlock PDF processes a document when you have the current password or the authority to change its permission settings. It can open a password-protected PDF with the supplied password or remove owner restrictions when the required owner password is provided. The original file is not changed.",
    steps: ["Choose Unlock with password or Remove restrictions.", "Add the PDF and enter the current or owner password.", "Select Unlock PDF and wait for the result card.", "Download the unlocked PDF and review it in your usual viewer."],
    limits: "Use a non-empty PDF up to 50 MB and the password required by the document; the tool does not guess or recover unknown passwords.",
    faqs: [
      { question: "Can ZipDrop remove a password I do not know?", answer: "No. You need the current password for a PDF you own or have permission to modify." },
      { question: "What does Remove restrictions do?", answer: "It removes permission limits when the document accepts the supplied owner password." },
      { question: "Will the source PDF be overwritten?", answer: "No. Unlock creates a separate PDF that you can download." },
    ],
    links: [{ label: "Protect PDF", href: "/pdf/protect" }, ...commonLinks],
  },
  numbers: {
    title: "Add page numbers to a PDF",
    intro: "Add Page Numbers places a numbered label on selected PDF pages. Choose one of six positions, a starting number, a display format, font size, colour and the pages to receive the labels. It is useful for reports, handouts and documents that need a clear reading order.",
    steps: ["Upload a PDF and choose All pages or Custom range.", "Select the position and numbering format.", "Set the starting number, font size, colour and margin controls.", "Choose Add Page Numbers, then download the generated PDF."],
    limits: "The source must be a non-empty PDF up to 50 MB; page ranges use the page numbers shown in the preview.",
    faqs: [
      { question: "Can numbering start at a number other than one?", answer: "Yes. Enter the starting number in the settings panel." },
      { question: "Can I number only selected pages?", answer: "Yes. Choose Custom range and enter values such as 2-4, 8." },
      { question: "Can I change the number format?", answer: "Yes. Choose Page n of total, Page n or a number-only format." },
    ],
    links: [{ label: "Rotate PDF", href: "/pdf-tools/rotate" }, { label: "Organize PDF pages", href: "/pdf/organize" }, ...commonLinks],
  },
  rotate: {
    title: "Rotate PDF pages online",
    intro: "Rotate PDF turns selected pages clockwise or anticlockwise while leaving the rest of the document in place. Use it for scanned pages captured sideways, mixed-orientation documents or pages that need a quick correction before printing or sharing.",
    steps: ["Upload a PDF and review its page thumbnails.", "Select pages to rotate, or leave the selection empty for all pages.", "Choose Clockwise 90° or Anticlockwise.", "Select Rotate PDF and download the corrected document."],
    limits: "The source must be a non-empty PDF up to 50 MB; rotations use 90-degree increments shown by the preview.",
    faqs: [
      { question: "Can I rotate one page only?", answer: "Yes. Select that thumbnail before using a rotation control." },
      { question: "What happens if I select no pages?", answer: "The rotation is applied to all pages in the document." },
      { question: "Can I undo a rotation before saving?", answer: "Use the page controls again or replace the source file before processing." },
    ],
    links: [{ label: "Organize PDF pages", href: "/pdf/organize" }, { label: "Delete PDF Pages", href: "/pdf-tools/delete-pages" }, ...commonLinks],
  },
  watermark: {
    title: "Add a text watermark to PDF",
    intro: "Add Watermark repeats text diagonally across the PDF pages you choose. Adjust the text, page range, angle, spacing, font size, colour and opacity to create a visible label for a draft, sample or internal review copy. The tool works with the page content already present in the PDF.",
    steps: ["Upload a PDF and enter the watermark text.", "Choose All pages or enter a Custom range.", "Adjust opacity, angle, spacing, font size and colour.", "Select Add Watermark to PDF and download the output."],
    limits: "The source must be a non-empty PDF up to 50 MB; this route adds text and does not remove existing page marks.",
    faqs: [
      { question: "Can I apply the text to only some pages?", answer: "Yes. Choose Custom range and enter the pages to label." },
      { question: "Can I change the angle and spacing?", answer: "Yes. Both controls update the preview before you process the PDF." },
      { question: "Does this route remove an existing watermark?", answer: "No. It adds the text you enter; the current implementation does not provide watermark removal." },
    ],
    links: [{ label: "Add Page Numbers", href: "/pdf-tools/page-numbers" }, { label: "Protect PDF", href: "/pdf/protect" }, ...commonLinks],
  },
  edit: {
    title: "Edit a PDF online with Word Editor",
    intro: "Edit PDF converts the uploaded PDF into a DOCX file and opens the generated document in ZipDrop's Word Editor. Use it for text-based documents that need wording, formatting or layout changes. Because conversion is involved, complex columns, forms and scanned pages may need review after opening.",
    steps: ["Choose a PDF up to the displayed 50 MB limit.", "Select Open in Editor to start PDF-to-DOCX conversion.", "Review and edit the generated document in the Word Editor.", "Use the editor's export controls to save the format you need."],
    limits: "PDF pages are converted to DOCX; scanned pages without a text layer are not automatically transcribed by this workflow.",
    faqs: [
      { question: "Does Edit PDF change the original file?", answer: "No. It creates a DOCX copy and opens that generated document for editing." },
      { question: "Will a complex PDF convert perfectly?", answer: "Not always. Columns, tables, custom fonts and fixed-position elements may need adjustments after conversion." },
      { question: "Where do I continue editing?", answer: "The generated DOCX opens in ZipDrop's existing Word Editor, where you can review and export it." },
    ],
    links: [{ label: "Online Word Editor", href: "/editor" }, { label: "PDF to Word", href: "/conversion/pdf-to-word" }, { label: "Compress PDF", href: "/compression/pdf" }, { label: "PDF Tools", href: "/pdf-tools" }],
  },
  compress: {
    title: "Compress PDF to a target size",
    intro: "Compress PDF reduces a PDF toward a target size or a preset such as Low, Recommended or High. It is useful when an upload portal, email system or form requires a smaller file. The result card reports the output size so you can compare it with the limit you need to meet.",
    steps: ["Upload a PDF in the compression workspace.", "Choose a preset or enter the target size available in the controls.", "Start compression and wait for the result summary.", "Download the output and check its size before submitting it."],
    limits: "The available target and source limits are shown in the compression panel; very image-heavy PDFs may need a lower target or more than one pass.",
    faqs: [
      { question: "Can I choose a target size?", answer: "Yes. The PDF compressor includes preset and custom target controls where supported." },
      { question: "Will every PDF reach the exact target?", answer: "Not always. The output depends on the document content and the target that can be reached without an unreadable result." },
      { question: "Can I compare the result size?", answer: "Yes. The result summary displays the generated file size before download." },
    ],
    links: [{ label: "Compress PDF under 100KB", href: "/compress-pdf-under-100kb" }, { label: "Merge PDF", href: "/pdf/merge" }, { label: "PDF to Word", href: "/conversion/pdf-to-word" }, { label: "PDF Tools", href: "/pdf-tools" }],
  },
};

export default function PdfSeoSection({ kind }: { kind: keyof typeof PDF_SEO }) {
  const entry = PDF_SEO[kind];
  return <ToolSeoSection {...entry} />;
}
