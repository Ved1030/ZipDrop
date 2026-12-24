// Directory-picker paths and dropped directory entries share the same archive model.
export type FolderEntry = { path: string; file?: File };
export type FolderSource = { name: string; entries: FolderEntry[] };
export type ShareSources = { files: File[]; folders: FolderSource[] };
export const ZIP32_MAX_BYTES = 0xffffffff - 1;

export function archivePath(path: string): string {
  const parts = path.split("/");
  if (!path || path.includes("\\") || /^[a-z]:/i.test(path) ||
      parts.some(part => !part || part === "." || part === ".." || /[\x00-\x1f\x7f]/.test(part)) ||
      new TextEncoder().encode(path).length > 65534) throw new Error("The folder contains an unsafe or invalid path.");
  return parts.join("/");
}
export function folderName(name: string) {
  return archivePath(name).split("/")[0]!;
}
export function folderBytes(folder: FolderSource) {
  return folder.entries.reduce((sum, entry) => sum + (entry.file?.size || 0), 0);
}
export function validateFolder(folder: FolderSource, limit = Number.MAX_SAFE_INTEGER) {
  const root = folderName(folder.name);
  if (root !== folder.name) throw new Error("The folder contains an unsafe or invalid path.");
  const seen = new Set<string>(), files = new Set<string>(), directories = new Set<string>([root]);
  for (const entry of folder.entries) {
    const path = archivePath(entry.path);
    if (path !== root && !path.startsWith(root + "/")) throw new Error("The folder contains an unsafe or invalid path.");
    if (seen.has(path)) throw new Error("The folder contains duplicate paths.");
    seen.add(path);
    if (entry.file) files.add(path); else directories.add(path);
    const parts = path.split("/");
    for (let i = 1; i < parts.length; i++) directories.add(parts.slice(0, i).join("/"));
  }
  if ([...files].some(path => directories.has(path))) throw new Error("The folder contains conflicting file and directory paths.");
  if (!Number.isSafeInteger(folderBytes(folder)) || folderBytes(folder) > limit)
    throw new FolderSizeError();
}
export class FolderSizeError extends Error {
  constructor() { super("The selected folder or total upload size exceeds the maximum supported limit. Please select a smaller folder or remove some files."); }
}
export function folderPickerSources(files: File[]): FolderSource[] {
  const groups = new Map<string, FolderSource>();
  for (const file of files) {
    const path = archivePath(file.webkitRelativePath);
    if (!path.includes("/")) throw new Error("Folder paths are unavailable. Drag the folder here instead.");
    const name = folderName(path);
    const group = groups.get(name) || { name, entries: [] };
    group.entries.push({ path, file }); groups.set(name, group);
  }
  return [...groups.values()];
}
export function importedShareSources(files: File[], directories: string[] = []): ShareSources {
  const plain: File[] = [], groups = new Map<string, FolderSource>();
  for (const directory of directories) {
    const path = archivePath(directory), name = folderName(path);
    const group = groups.get(name) || { name, entries: [] };
    group.entries.push({ path }); groups.set(name, group);
  }
  for (const file of files) {
    const path = (file as File & { relativePath?: string }).relativePath;
    if (!path?.includes("/")) { plain.push(file); continue; }
    const name = folderName(path);
    const group = groups.get(name) || { name, entries: [] };
    group.entries.push({ path: archivePath(path), file }); groups.set(name, group);
  }
  return { files: plain, folders: [...groups.values()] };
}

type DropEntry = {
  name: string; isFile: boolean; isDirectory: boolean;
  file?: (success: (file: File) => void, failure: (error: DOMException) => void) => void;
  createReader?: () => { readEntries: (success: (entries: DropEntry[]) => void, failure: (error: DOMException) => void) => void };
};
async function readEntry(entry: DropEntry, parent: string, output: FolderEntry[], signal?: AbortSignal): Promise<void> {
  signal?.throwIfAborted();
  const path = archivePath(parent ? parent + "/" + entry.name : entry.name);
  if (entry.isFile && entry.file) {
    const file = await new Promise<File>((resolve, reject) => entry.file!(resolve, reject));
    output.push({ path, file }); return;
  }
  if (!entry.isDirectory || !entry.createReader) throw new Error("A dropped folder could not be read.");
  output.push({ path });
  const reader = entry.createReader();
  for (;;) {
    signal?.throwIfAborted();
    const batch = await new Promise<DropEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));
    if (!batch.length) break;
    for (const child of batch) await readEntry(child, path, output, signal);
  }
}
// Capture entries synchronously while the browser still exposes the drop data.
export async function droppedShareSources(transfer: DataTransfer, signal?: AbortSignal): Promise<ShareSources> {
  const entries = Array.from(transfer.items || []).map(item =>
    (item as unknown as { webkitGetAsEntry?: () => DropEntry | null }).webkitGetAsEntry?.()).filter((entry): entry is DropEntry => !!entry);
  const fallback = Array.from(transfer.files || []);
  if (!entries.length) return { files: fallback, folders: [] };
  const files: File[] = [], folders: FolderSource[] = [];
  for (const entry of entries) {
    if (entry.isDirectory) {
      const contents: FolderEntry[] = [];
      await readEntry(entry, "", contents, signal);
      folders.push({ name: folderName(entry.name), entries: contents });
    } else if (entry.isFile && entry.file) {
      files.push(await new Promise<File>((resolve, reject) => entry.file!(resolve, reject)));
    }
  }
  return { files, folders };
}

export function prepareFolderInWorker(
  folder: FolderSource, createWorker: () => Worker, signal: AbortSignal, progress?: (percent: number) => void,
  limit = Number.MAX_SAFE_INTEGER,
): Promise<File> {
  validateFolder(folder, limit);
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const worker = createWorker();
    const finish = () => { signal.removeEventListener("abort", abort); worker.terminate(); };
    const abort = () => { finish(); reject(signal.reason || new DOMException("Cancelled", "AbortError")); };
    signal.addEventListener("abort", abort, { once: true });
    worker.onmessage = (event: MessageEvent<{ progress?: number; blob?: Blob; error?: string; sizeError?: boolean }>) => {
      if (event.data.progress !== undefined) progress?.(event.data.progress);
      if (event.data.error) { finish(); reject(event.data.sizeError ? new FolderSizeError() : new Error(event.data.error)); }
      else if (event.data.blob) {
        finish();
        if (event.data.blob.size > limit) { reject(new FolderSizeError()); return; }
        resolve(new File([event.data.blob], folder.name + ".zip", { type: "application/zip" }));
      }
    };
    worker.onerror = () => { finish(); reject(new Error("The folder could not be compressed.")); };
    try { worker.postMessage({ folder, limit }); } catch (error) { finish(); reject(error); }
  });
}
