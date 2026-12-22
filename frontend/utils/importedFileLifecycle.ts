"use client";

type Cleanup = () => void | Promise<void>;
type ImportedFile = File & { __zipdropCleanup?: Cleanup };

const cleanupByFile = new WeakMap<File, Cleanup>();
const cleanupPromiseByFile = new WeakMap<File, Promise<void>>();

export function registerImportedFileCleanup(file: File, cleanup: Cleanup) {
  cleanupByFile.set(file, cleanup);
  try {
    Object.defineProperty(file, "__zipdropCleanup", { configurable: true, value: cleanup });
  } catch {
    // WeakMap registration is sufficient when File objects reject custom properties.
  }
  return file;
}

export function getImportedFileCleanup(file: File | undefined | null) {
  if (!file) return undefined;
  return cleanupByFile.get(file) || (file as ImportedFile).__zipdropCleanup;
}

export function transferImportedFileCleanup(source: File | undefined | null, target: File | undefined | null) {
  const cleanup = getImportedFileCleanup(source);
  if (!cleanup || !target) return target;
  cleanupByFile.set(target, cleanup);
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

