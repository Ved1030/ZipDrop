import { prepareFolderInWorker, type FolderSource } from "../../shared/folderShare";
import { MAX_BYTES } from "./core";

export function prepareFolderZip(folder: FolderSource, signal: AbortSignal, progress?: (n: number) => void) {
  return prepareFolderInWorker(folder, () => new Worker(new URL("./folderZip.worker.ts", import.meta.url)), signal, progress, MAX_BYTES);
}
