import { prepareFolderInWorker, type FolderSource } from "../../shared/folderShare";

export function prepareFolderZip(folder: FolderSource, signal: AbortSignal, progress?: (n: number) => void) {
  return prepareFolderInWorker(folder, () => new Worker(new URL("./folderZip.worker.ts", import.meta.url)), signal, progress);
}
