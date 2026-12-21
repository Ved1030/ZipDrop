export type TargetCompressionContent = {
  path: string;
  kind: "PDF" | "image";
  targetKb: number;
  title: string;
  h1: string;
  description: string;
  intro: string;
  steps: readonly string[];
  settings: string;
  usecase: string;
  limitations: string;
  faqs: readonly (readonly [string, string])[];
};

const pdf = (targetKb: number, title: string, h1: string, description: string, intro: string, steps: readonly string[], usecase: string, focus: string): TargetCompressionContent => ({
  path: `/compress-pdf-under-${targetKb}kb`, kind: "PDF", targetKb, title, h1, description, intro, steps, usecase,
  settings: `A target near ${targetKb} KB with the available PDF quality, DPI and consent controls.`,
  limitations: `${focus} Actual output depends on page count, embedded images, text, vectors and document structure. The compressor does not guarantee an exact byte count; if the requested ceiling is not reachable with a readable validated result, keep the original or choose a larger target.`,
  faqs: [
    [`Will every PDF reach ${targetKb} KB?`, `No. PDFs respond differently to compression, and the tool reports when a validated result cannot meet the requested ceiling.`],
    ["Will text stay selectable?", "Native and quality-preserving candidates retain selectable text where the source and selected workflow support it. Raster fallback can change that, so review the warning and output."],
    ["How should I check a small PDF?", "Open the downloaded file, inspect small text, tables, signatures and page count, and keep the original until the result is accepted."],
    ["Can I use a larger target instead?", "Yes. A larger ceiling generally leaves more room for readable images and small text; use the related target pages or the general PDF compressor."],
  ],
});
const image = (targetKb: number, title: string, h1: string, description: string, intro: string, steps: readonly string[], usecase: string, focus: string): TargetCompressionContent => ({
  path: `/compress-image-to-${targetKb}kb`, kind: "image", targetKb, title, h1, description, intro, steps, usecase,
  settings: `A target near ${targetKb} KB, supported image format controls and the quality or dimension options exposed by the compressor.`,
  limitations: `${focus} Actual output depends on dimensions, format, transparency and image detail. Exact bytes are not guaranteed; inspect the result and use a larger target when quality or transparency matters.`,
  faqs: [
    [`Will every image fit under ${targetKb} KB?`, "No. A target is a ceiling to work toward, not a promise. The result depends on the source format, dimensions and detail."],
    ["Does compression change quality?", "Lossy settings can reduce detail. Compare the output at its intended display size and keep the original source."],
    ["Is transparency preserved?", "Transparency depends on the selected output format; review the format and preview before downloading."],
    ["What if the result is too large or blurry?", "Try a larger target or a different format/quality setting rather than repeatedly reducing quality."],
  ],
});

export const TARGET_COMPRESSION_CONTENT: Record<string, TargetCompressionContent> = {
  "/compress-pdf-under-50kb": pdf(50, "Compress PDF Under 50 KB – Readability First", "Compress PDF to 50 KB", "Try compressing a PDF to 50 KB for a strict upload limit. Inspect small text and tables; larger or scanned documents may need a higher size target.", "A 50 KB ceiling is demanding for multi-page or scanned PDFs. Start with the original file, review the generated candidate and accept it only when the important content remains readable.", ["Upload the original PDF and confirm its page count.", "Choose the 50 KB target and the least aggressive available settings first.", "Inspect small text, tables, signatures and diagrams in the result.", "Download only after the validated output meets your workflow needs."], "very small application attachments where the portal publishes a strict limit", "Scanned pages and image-heavy documents may not reach this ceiling without visible quality loss."),
  "/compress-pdf-under-100kb": pdf(100, "Compress PDF Under 100 KB – Online Target", "Compress PDF to 100 KB", "Compress a PDF toward 100 KB for compact forms and attachments. Compare text, tables and image quality; the requested output size is not guaranteed.", "A 100 KB target can work for short or simple PDFs, but image-heavy pages may need a larger ceiling. Check the output rather than assuming the target or quality is guaranteed.", ["Upload the source PDF and choose the 100 KB target.", "Review the selected quality and resolution controls.", "Check every page at readable zoom, including tables and signatures.", "Download the result after confirming size and content."], "short forms, receipts and simple documents with a published upload ceiling", "Output size varies with page count and embedded content; a readable result above the preferred window may be the honest outcome."),
  "/compress-pdf-under-200kb": pdf(200, "Compress PDF Under 200 KB – Online Target", "Compress PDF to 200 KB", "Work toward a 200 KB PDF for application uploads or document sharing. Review page content and actual bytes before accepting compression trade-offs.", "The 200 KB target gives short documents more room than the smallest presets, but scanned pages and photographs can still require careful quality choices.", ["Select the original PDF and set a 200 KB ceiling.", "Begin with the quality-preserving candidate when available.", "Compare text, images, page dimensions and file size.", "Keep the original and download the checked result."], "job, university and tax attachments that need a compact but readable PDF", "There is no universal compression ratio; the tool may stop at the smallest validated result when the ceiling is not reachable."),
  "/compress-pdf-under-500kb": pdf(500, "Compress PDF Under 500 KB – Online Target", "Compress PDF to 500 KB", "Compress a PDF toward 500 KB for reports, forms and attachments. Review readable text and image detail; long scans may remain above the requested size.", "A 500 KB ceiling is often more practical for mixed documents, though long scans and high-resolution photos can remain larger. Verify the output before submitting it.", ["Upload the PDF and choose the 500 KB target.", "Review the available quality-preserving and target-oriented options.", "Inspect page count, text, color and important visual details.", "Download the candidate that fits your use case and keep the source."], "sharing forms, reports and application documents with moderate upload limits", "A larger ceiling is usually preferable when the document contains fine text, signatures or color diagrams."),
  "/compress-image-to-50kb": image(50, "Compress Image to 50 KB – Online Target", "Compress Image to 50 KB", "Compress an image toward 50 KB for small profile pictures or form attachments. Review dimensions, detail and transparency; exact bytes are not guaranteed.", "A 50 KB image is useful for strict form or avatar limits, but photographs may need reduced dimensions or visible quality trade-offs. Compare the preview before download.", ["Choose the source image and confirm its format and dimensions.", "Set the 50 KB target and review the proposed quality or size changes.", "Inspect edges, text, transparency and small details.", "Download the result only after checking the actual bytes."], "small profile images, form attachments and lightweight web placeholders", "Exact bytes are not guaranteed, and a very small target can make photographic detail or transparency unsuitable."),
  "/compress-image-to-100kb": image(100, "Compress Image to 100 KB – Online Target", "Compress Image to 100 KB", "Reduce an image toward 100 KB for web uploads and application forms. Compare the preview, dimensions and file size before downloading the result.", "The 100 KB ceiling suits many web and application images, but the right result depends on the source format, dimensions and subject detail.", ["Select the image you want to optimize.", "Set the 100 KB target and choose the available format or quality controls.", "Compare the preview at the intended display size.", "Download and verify the output bytes and file type."], "web uploads, profile images and forms with moderate image limits", "Transparent images need a format that supports alpha; lossy output can alter fine detail and color edges."),
  "/compress-image-to-200kb": image(200, "Compress Image to 200 KB – Online Target", "Compress Image to 200 KB", "Compress an image toward 200 KB for compact photographs or illustrations. Review fine detail, transparency and actual output size before using it.", "A 200 KB target leaves more room for photographs and illustrations than smaller presets, while still producing a convenient upload copy.", ["Choose the original image and set the 200 KB ceiling.", "Review dimensions, format and quality options.", "Inspect faces, text, edges and transparent areas in the preview.", "Download the checked output and retain the original source."], "documents, websites and applications that accept compact but legible images", "Actual size depends on image complexity; a larger target may be needed for high-resolution or transparent artwork."),
};
export function getTargetCompressionContent(path: string) { return TARGET_COMPRESSION_CONTENT[path]; }
export function isTargetCompressionToolPath(path: string) { return Boolean(TARGET_COMPRESSION_CONTENT[path]); }
