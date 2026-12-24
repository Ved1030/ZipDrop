export interface EditorFile {
  file_name: string;
  file_url: string;
  file_size?: number;
  mime_type?: string;
  recipient_code?: string;
}

export type EditorKind = "pdf" | "word" | "image";

const WORD_EXTENSIONS = new Set(["doc", "docx", "docm", "txt", "md", "markdown", "html", "odt", "rtf"]);
const IMAGE_EXTENSIONS = new Set([
  "apng", "avif", "bmp", "gif", "heic", "heif", "ico", "jfif", "jpe", "jpeg", "jpg",
  "jxl", "png", "svg", "tif", "tiff", "webp",
]);

/**
 * Return the editor that can handle a received file, using both the server's
 * MIME metadata and the filename as a fallback for older shares.
 */
export function getEditorKind(file: Pick<EditorFile, "file_name" | "mime_type">): EditorKind | null {
  const mime = (file.mime_type || "").toLowerCase().split(";", 1)[0].trim();
  const extension = file.file_name.split(".").pop()?.toLowerCase() || "";

  if (mime === "application/pdf" || extension === "pdf") return "pdf";
  if (
    WORD_EXTENSIONS.has(extension) ||
    mime === "application/msword" ||
    mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    mime === "text/plain" || mime === "text/markdown" || mime === "text/html" ||
    mime === "application/rtf" || mime === "application/vnd.oasis.opendocument.text"
  ) {
    return "word";
  }
  if (mime.startsWith("image/") || IMAGE_EXTENSIONS.has(extension)) return "image";
  return null;
}

export async function openFileInEditor(file: EditorFile): Promise<void> {
  const editorKind = getEditorKind(file);
  if (!editorKind) return;

  const params = new URLSearchParams({
    fileUrl: file.file_url,
    filename: file.file_name,
    session: crypto.randomUUID(),
  });
  if (file.recipient_code) params.set("code", file.recipient_code);
  const route = editorKind === "image" ? "/image-tools/editor" : "/editor";
  if (editorKind !== "image") params.set("type", editorKind);
  window.open(`${route}?${params.toString()}`, "_blank");
}
