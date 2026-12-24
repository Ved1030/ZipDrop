import { describe, expect, it, vi } from "vitest";
import { Deflate, unzipSync, Zip, ZipDeflate, ZipPassThrough } from "fflate";
import { archivePath, folderPickerSources, importedShareSources, validateFolder, FolderSizeError, prepareFolderInWorker, type FolderSource } from "../../shared/folderShare";
import { installFolderZipWorker } from "../../shared/folderZipWorker";
import { createZip64Writer } from "../../shared/zip64Writer";

const source = (): FolderSource => ({
  name: "Project",
  entries: [
    { path: "Project/Report.txt", file: new File(["first"], "Report.txt") },
    { path: "Project/Nested/Report.txt", file: new File(["second"], "Report.txt") },
    { path: "Project/Empty" },
  ],
});
describe("folder sharing", () => {
  it("preserves picker paths and imported empty directories", () => {
    const file = new File(["abc"], "a.txt");
    Object.defineProperty(file, "webkitRelativePath", { value: "Project/Sub/a.txt" });
    expect(folderPickerSources([file])[0]?.entries[0]?.path).toBe("Project/Sub/a.txt");
    const imported = new File(["abc"], "a.txt");
    Object.defineProperty(imported, "relativePath", { value: "Project/Sub/a.txt" });
    const groups = importedShareSources([imported], ["Project", "Project/Empty"]);
    expect(groups.files).toHaveLength(0);
    expect(groups.folders[0]?.entries.map(e => e.path)).toEqual(["Project", "Project/Empty", "Project/Sub/a.txt"]);
  });
  it("rejects traversal, conflicts and oversized inputs before compression", () => {
    for (const path of ["../a", "/a", "C:/a", "a\\b", "a/../b", "a//b"]) expect(() => archivePath(path)).toThrow();
    expect(() => validateFolder(source(), 4)).toThrow(FolderSizeError);
    expect(() => validateFolder({ name: "Project", entries: [
      { path: "Project/a", file: new File(["x"], "a") }, { path: "Project/a/b", file: new File(["y"], "b") },
    ] })).toThrow("conflicting");
  });
  it("creates a ZIP with nested duplicate filenames and empty directories", async () => {
    let result: Blob | undefined, complete!: () => void;
    const finished = new Promise<void>(resolve => { complete = resolve; });
    const messages: unknown[] = [];
    const scope = { onmessage: null as null | ((event: unknown) => Promise<void>), postMessage: (message: { blob?: Blob }) => {
      messages.push(message); if (message.blob) { result = message.blob; complete(); }
    } };
    vi.stubGlobal("self", scope);
    try {
      installFolderZipWorker(onChunk => {
        const zip = new Zip((error, data) => { if (error) throw error; onChunk(data); });
        return {
          add(path, dir) {
            const entry = dir ? new ZipPassThrough(path + "/") : new ZipDeflate(path, { level: 6 });
            zip.add(entry); return (bytes, final) => entry.push(bytes, final);
          },
          end: () => zip.end(), terminate: () => zip.terminate(),
        };
      }, onChunk => createZip64Writer(onChunk, output => new Deflate({ level: 6 }, output)));
      await scope.onmessage!({ data: { folder: source(), limit: 100000 } });
      await finished;
      const entries = unzipSync(new Uint8Array(await result!.arrayBuffer()));
      expect(new TextDecoder().decode(entries["Project/Report.txt"])).toBe("first");
      expect(new TextDecoder().decode(entries["Project/Nested/Report.txt"])).toBe("second");
      expect(entries["Project/Empty/"]).toBeDefined();
      expect(messages.length).toBeGreaterThan(1);
    } finally { vi.unstubAllGlobals(); }
  });
  it("terminates the worker on cancellation and rejects oversized output", async () => {
    const worker = { terminate: vi.fn(), postMessage: vi.fn(), onmessage: null as null | ((event: unknown) => void), onerror: null };
    const controller = new AbortController();
    const pending = prepareFolderInWorker(source(), () => worker as unknown as Worker, controller.signal, undefined, 100);
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    expect(worker.terminate).toHaveBeenCalledOnce();
    const second = { ...worker, terminate: vi.fn() };
    const oversized = prepareFolderInWorker(source(), () => second as unknown as Worker, new AbortController().signal, undefined, 20);
    second.onmessage!({ data: { blob: new Blob([new Uint8Array(21)]) } });
    await expect(oversized).rejects.toBeInstanceOf(FolderSizeError);
    expect(second.terminate).toHaveBeenCalledOnce();
  });
  it("writes ZIP64 local records, descriptors and directory offsets", () => {
    const chunks: Uint8Array[] = [];
    const writer = createZip64Writer(chunk => chunks.push(chunk.slice()), output => new Deflate({ level: 6 }, output));
    writer.add("Project", true)(new Uint8Array(), true);
    writer.add("Project/a.txt", false)(new TextEncoder().encode("hello ZIP64"), true);
    writer.end();
    const bytes = Buffer.concat(chunks), view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    expect(view.getUint32(bytes.length - 22, true)).toBe(0x06054b50);
    expect(view.getUint32(bytes.length - 42, true)).toBe(0x07064b50);
    const end64 = view.getUint32(bytes.length - 34, true);
    expect(view.getUint32(end64, true)).toBe(0x06064b50);
    expect(view.getUint32(end64 + 32, true)).toBe(2);
  });
});
