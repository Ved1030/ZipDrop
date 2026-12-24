"use client";

type Cleanup = () => void | Promise<void>;
type ImportedFile = File & { __zipdropCleanup?: Cleanup };
type Refresh = () => Promise<File>;
const refreshByFile = new WeakMap<File, Refresh>();

const cleanupByFile = new WeakMap<File, Cleanup>();
const cleanupPromiseByFile = new WeakMap<File, Promise<void>>();

export function registerImportedFileCleanup(file: File, cleanup: Cleanup, refresh?: Refresh) {
  if (refresh) refreshByFile.set(file, refresh);
  cleanupByFile.set(file, cleanup);
  try {
    Object.defineProperty(file, "__zipdropCleanup", { configurable: true, value: cleanup });
  } catch {
    // WeakMap registration is sufficient when File objects reject custom properties.
  }
  return file;
}

export async function refreshImportedFile(file: File): Promise<File> {
  const refresh = refreshByFile.get(file);
  if (!refresh) return file;
  try {
    const fresh = await refresh();
    // Small multipart uploads can use an independent copy. Keep large files disk-backed.
    const content = fresh.size <= 80 * 1024 * 1024 ? await fresh.arrayBuffer() : fresh;
    return new File([content], file.name, { type: file.type, lastModified: file.lastModified });
  } catch {
    throw new Error("The imported file is no longer available. Please import it again.");
  }
}

// Keep folder compression disk-backed instead of copying each imported file into memory.
export async function refreshImportedFileForStreaming(file: File): Promise<File> {
  const refresh = refreshByFile.get(file);
  if (!refresh) return file;
  try {
    const fresh = await refresh();
    if (fresh.size !== file.size) throw new Error("Incomplete file");
    return new File([fresh], file.name, { type: file.type, lastModified: file.lastModified });
  } catch {
    throw new Error("The imported file is no longer available. Please import it again.");
  }
}

export function getImportedFileCleanup(file: File | undefined | null) {
  if (!file) return undefined;
  return cleanupByFile.get(file) || (file as ImportedFile).__zipdropCleanup;
}

export function transferImportedFileCleanup(source: File | undefined | null, target: File | undefined | null) {
  const cleanup = getImportedFileCleanup(source);
  if (!cleanup || !target) return target;
  cleanupByFile.set(target, cleanup);
  const refresh = source && refreshByFile.get(source);
  if (refresh) refreshByFile.set(target, refresh);
  try {
    Object.defineProperty(target, "__zipdropCleanup", { configurable: true, value: cleanup });
  } catch {
    // WeakMap registration is sufficient when File objects reject custom properties.
  }
  return target;
}

export async function cleanupImportedFile(file: File | undefined | null) {
  if (!file) return;
  const existing = cleanupPromiseByFile.get(file);
  if (existing) return existing;
  const cleanup = getImportedFileCleanup(file);
  if (!cleanup) return;
  const promise = Promise.resolve().then(cleanup).then(() => undefined, () => undefined);
  cleanupPromiseByFile.set(file, promise);
  cleanupByFile.delete(file);
  return promise;
}

export async function cleanupImportedFiles(files: Iterable<File>) {
  await Promise.all(Array.from(files, file => cleanupImportedFile(file)));
}

