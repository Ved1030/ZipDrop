import { FolderSizeError, folderBytes, validateFolder, ZIP32_MAX_BYTES, type FolderSource } from "./folderShare";

type ZipWriter = {
  add: (path: string, directory: boolean) => (bytes: Uint8Array, final: boolean) => void;
  end: () => void;
  terminate: () => void;
};
type WorkerScope = {
  onmessage: ((event: MessageEvent<{ folder: FolderSource; limit: number }>) => void) | null;
  postMessage: (message: unknown) => void;
};
function needsZip64(folder: FolderSource) {
  const paths = new Set<string>([folder.name]);
  for (const entry of folder.entries) {
    const parts = entry.path.split("/");
    for (let i = 1; i <= parts.length; i++) paths.add(parts.slice(0, i).join("/"));
  }
  let overhead = 0;
  const encoder = new TextEncoder();
  for (const path of paths) overhead += 256 + 2 * encoder.encode(path).length;
  // Leave room for worst-case deflate expansion and ZIP headers.
  return paths.size >= 65535 || folderBytes(folder) * 1.01 + overhead >= ZIP32_MAX_BYTES;
}
export function installFolderZipWorker(
  createZip: (onChunk: (chunk: Uint8Array) => void) => ZipWriter,
  createZip64: (onChunk: (chunk: Uint8Array) => void) => ZipWriter,
) {
  const scope = self as unknown as WorkerScope;
  scope.onmessage = async ({ data: { folder, limit } }) => {
    let writer: ZipWriter | undefined;
    try {
      validateFolder(folder, limit);
      const chunks: ArrayBuffer[] = [];
      let compressedBytes = 0;
      const onChunk = (chunk: Uint8Array) => {
        compressedBytes += chunk.length;
        if (compressedBytes > limit) throw new FolderSizeError();
        if (chunk.length) chunks.push(chunk.slice().buffer as ArrayBuffer);
      };
      writer = (needsZip64(folder) ? createZip64 : createZip)(onChunk);
      const directories = new Set<string>();
      const addDirectory = (path: string) => {
        if (directories.has(path)) return;
        directories.add(path);
        writer!.add(path, true)(new Uint8Array(), true);
      };
      addDirectory(folder.name);
      const total = folder.entries.reduce((n, entry) => n + (entry.file?.size || 0), 0);
      let done = 0, last = -1;
      for (const entry of folder.entries) {
        const parts = entry.path.split("/");
        for (let i = 1; i < parts.length; i++) addDirectory(parts.slice(0, i).join("/"));
        if (!entry.file) { addDirectory(entry.path); continue; }
        const push = writer.add(entry.path, false);
        const size = entry.file.size, chunkSize = 256 * 1024;
        if (!size) push(new Uint8Array(), true);
        for (let offset = 0; offset < size; offset += chunkSize) {
          const end = Math.min(size, offset + chunkSize);
          push(new Uint8Array(await entry.file.slice(offset, end).arrayBuffer()), end === size);
          done += end - offset;
          const percent = total ? Math.floor(done / total * 100) : 100;
          if (percent !== last) { last = percent; scope.postMessage({ progress: percent }); }
        }
      }
      writer.end();
      scope.postMessage({ blob: new Blob(chunks, { type: "application/zip" }) });
    } catch (error) {
      scope.postMessage({ error: error instanceof Error ? error.message : "The folder could not be compressed.", sizeError: error instanceof FolderSizeError });
    } finally { writer?.terminate(); }
  };
}
