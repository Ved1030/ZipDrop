import { Zip, ZipDeflate, ZipPassThrough } from "fflate";

export type ZipCompressionLevel = "store" | "fast" | "balanced" | "maximum";

export interface ArchiveInputFile {
  file: Blob;
  path: string;
}

const READ_CHUNK_SIZE = 1024 * 1024;

export function formatArchiveBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

/** Reject paths which could escape the archive extraction directory. */
export function validateArchivePath(path: string): string {
  const normalized = path.replaceAll("\\", "/").replace(/^\/+/, "");
  const segments = normalized.split("/").filter(Boolean);
  if (!segments.length || segments.some((segment) => segment === ".." || segment === "." || segment.includes("\0"))) {
    throw new Error(`Unsafe archive path: ${path}`);
  }
  return segments.join("/");
}

function uniquePath(path: string, used: Set<string>): string {
  if (!used.has(path)) return path;
  const slash = path.lastIndexOf("/");
  const directory = slash >= 0 ? path.slice(0, slash + 1) : "";
  const filename = slash >= 0 ? path.slice(slash + 1) : path;
  const dot = filename.lastIndexOf(".");
  const stem = dot > 0 ? filename.slice(0, dot) : filename;
  const extension = dot > 0 ? filename.slice(dot) : "";
  let index = 2;
  let candidate = `${directory}${stem} (${index})${extension}`;
  while (used.has(candidate)) candidate = `${directory}${stem} (${++index})${extension}`;
  return candidate;
}

export async function createZipArchive(
  files: ArchiveInputFile[],
  level: ZipCompressionLevel,
  onProgress?: (completedBytes: number, totalBytes: number) => void,
): Promise<Blob> {
  if (files.length === 0) throw new Error("Add at least one file to create a ZIP archive.");

  const used = new Set<string>();
  const entries = files.map((entry) => {
    const path = uniquePath(validateArchivePath(entry.path), used);
    used.add(path);
    return { ...entry, path };
  });
  const totalBytes = entries.reduce((total, entry) => total + entry.file.size, 0);
  let completedBytes = 0;
  const chunks: Uint8Array[] = [];

  const archive = new Zip((error, data) => {
    if (error) throw error;
    if (data.length) chunks.push(data);
  });

  try {
    for (const entry of entries) {
      const stream = level === "store"
        ? new ZipPassThrough(entry.path)
        : new ZipDeflate(entry.path, {
            level: level === "fast" ? 1 : level === "maximum" ? 9 : 6,
          });
      archive.add(stream);
      for (let offset = 0; offset < entry.file.size; offset += READ_CHUNK_SIZE) {
        const end = Math.min(offset + READ_CHUNK_SIZE, entry.file.size);
        stream.push(new Uint8Array(await entry.file.slice(offset, end).arrayBuffer()), end === entry.file.size);
        completedBytes += end - offset;
        onProgress?.(completedBytes, totalBytes);
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
      }
      if (entry.file.size === 0) stream.push(new Uint8Array(), true);
    }
    archive.end();
  } finally {
    archive.terminate();
  }

  const parts: BlobPart[] = chunks.map((chunk) => new Uint8Array(chunk).buffer as unknown as ArrayBuffer);
  return new Blob(parts, { type: "application/zip" });
}
