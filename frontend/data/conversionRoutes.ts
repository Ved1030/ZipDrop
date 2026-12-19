// Exact implemented converter routes; category and editor aliases are excluded.
export const CONVERSION_SLUGS = [
  "pdf-to-word",
  "pdf-to-excel",
  "pdf-to-ppt",
  "pdf-to-jpg",
  "pdf-to-png",
  "pdf-to-txt",
  "pdf-to-html",
  "pdf-to-pdfa",
  "word-to-pdf",
  "excel-to-pdf",
  "ppt-to-pdf",
  "word-to-txt",
  "word-to-html",
  "excel-to-csv",
  "jpg-to-png",
  "png-to-jpg",
  "webp-to-jpg",
  "jpg-to-webp",
  "png-to-webp",
  "svg-to-png",
  "jpg-to-pdf",
  "png-to-pdf",
  "images-to-pdf",
  "txt-to-pdf",
  "html-to-pdf",
  "csv-to-excel",
  "rtf-to-word"
] as const;
export function isConversionToolPath(path: string): boolean {
  return CONVERSION_SLUGS.some(slug => path === "/conversion/" + slug);
}
