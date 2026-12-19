"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Archive, FilePlus2, FolderPlus, Settings, Trash2 } from "lucide-react";
import Navbar from "@/components/Navbar";
import UnifiedToolPage from "@/components/tool/UnifiedToolPage";
import UnifiedToolHeader from "@/components/tool/UnifiedToolHeader";
import ToolActionButton from "@/components/tool/ToolActionButton";
import ToolInfoBlock from "@/components/tool/ToolInfoBlock";
import ProcessingResult from "@/components/tool/ProcessingResult";
import { createZipArchive, formatArchiveBytes, type ArchiveInputFile, type ZipCompressionLevel } from "@/lib/utility/zipArchive";
import { trackToolOpen } from "@/utils/analytics";

type FileSystemEntryLike = {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
  file?: (callback: (file: File) => void, errorCallback?: (error: DOMException) => void) => void;
  createReader?: () => { readEntries: (callback: (entries: FileSystemEntryLike[]) => void, errorCallback?: (error: DOMException) => void) => void };
};
type DataTransferItemLike = { webkitGetAsEntry?: () => FileSystemEntryLike | null };

interface SelectedArchiveFile extends ArchiveInputFile {
  id: string;
}
interface SelectedSource {
  file: File;
  path: string;
}

const LEVELS: Array<{ value: ZipCompressionLevel; label: string; description: string }> = [
  { value: "store", label: "Store", description: "Fastest; no compression" },
  { value: "fast", label: "Fast", description: "Quick compression" },
  { value: "balanced", label: "Balanced", description: "Good size and speed" },
  { value: "maximum", label: "Maximum", description: "Stronger compression" },
];

function filePath(file: File): string {
  return file.webkitRelativePath || file.name;
}

function appendFiles(files: SelectedSource[], setFiles: (update: (current: SelectedArchiveFile[]) => SelectedArchiveFile[]) => void) {
  setFiles((current) => {
    const existing = new Set(current.map((item) => `${item.path}:${item.file.size}`));
    const additions = files
      .filter(({ file }) => file.size >= 0)
      .map(({ file, path }) => ({ file, path, id: `${file.name}-${file.size}-${file.lastModified}-${crypto.randomUUID()}` }))
      .filter((item) => {
        const key = `${item.path}:${item.file.size}`;
        if (existing.has(key)) return false;
        existing.add(key);
        return true;
      });
    return [...current, ...additions];
  });
}

async function readDirectoryEntry(entry: FileSystemEntryLike, parentPath = ""): Promise<SelectedSource[]> {
  if (entry.isFile && entry.file) {
    return new Promise((resolve, reject) => entry.file?.((file) => resolve([{ file, path: `${parentPath}${entry.name}` }]), () => reject(new Error(`Could not read ${entry.name}.`))));
  }
  if (!entry.isDirectory || !entry.createReader) return [];
  const reader = entry.createReader();
  const children: FileSystemEntryLike[] = [];
  for (;;) {
    const batch = await new Promise<FileSystemEntryLike[]>((resolve, reject) => reader.readEntries(resolve, () => reject(new Error(`Could not read ${entry.name}.`))));
    if (batch.length === 0) break;
    children.push(...batch);
  }
  const files = await Promise.all(children.map((child) => readDirectoryEntry(child, `${parentPath}${entry.name}/`)));
  return files.flat();
}

async function readDroppedItems(items: DataTransferItemList): Promise<SelectedSource[]> {
  const entries = Array.from(items as unknown as DataTransferItemLike[])
    .map((item) => item.webkitGetAsEntry ? item.webkitGetAsEntry() : null)
    .filter((entry): entry is FileSystemEntryLike => entry !== null);
  if (entries.length === 0) return [];
  const files = await Promise.all(entries.map((entry) => readDirectoryEntry(entry)));
  return files.flat();
}

export default function CreateZipTool() {
  const [files, setFiles] = useState<SelectedArchiveFile[]>([]);
  const [level, setLevel] = useState<ZipCompressionLevel>("balanced");
  const [filename, setFilename] = useState("zipdrop-archive");
  const [dragActive, setDragActive] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ blob: Blob; filename: string; originalSize: number } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => trackToolOpen("Create ZIP", "compression"), []);

  const onFilesSelected = useCallback((list: FileList | null) => {
    if (list) appendFiles(Array.from(list).map((file) => ({ file, path: filePath(file) })), setFiles);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (folderInputRef.current) folderInputRef.current.value = "";
  }, []);

  const onDrop = useCallback(async (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setDragActive(false);
    setError(null);
    try {
      const dropped = await readDroppedItems(event.dataTransfer.items);
      appendFiles(dropped.length ? dropped : Array.from(event.dataTransfer.files).map((file) => ({ file, path: filePath(file) })), setFiles);
    } catch (dropError) {
      setError(dropError instanceof Error ? dropError.message : "Could not read the dropped files.");
    }
  }, []);

  const create = async () => {
    if (!files.length || processing) return;
    setProcessing(true);
    setProgress(0);
    setError(null);
    setResult(null);
    try {
      const originalSize = files.reduce((total, item) => total + item.file.size, 0);
      const blob = await createZipArchive(files, level, (done, total) => setProgress(total ? Math.round((done / total) * 100) : 100));
      const outputName = `${filename.trim().replace(/\.zip$/i, "") || "zipdrop-archive"}.zip`;
      setResult({ blob, filename: outputName, originalSize });
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "Could not create the ZIP archive.");
    } finally {
      setProcessing(false);
    }
  };

  const reset = () => {
    setFiles([]);
    setResult(null);
    setError(null);
    setProgress(0);
  };

  const originalSize = files.reduce((total, item) => total + item.file.size, 0);
  const header = <UnifiedToolHeader breadcrumbs={[{ name: "Compression Tools", href: "/compression" }, { name: "Create ZIP", href: "/compression/create-zip" }]} backHref="/compression" icon={<Archive size={28} />} title="Create ZIP" description="Combine files and folders into a ZIP archive directly in your browser." />;

  const upload = (
    <>
      <input ref={fileInputRef} type="file" multiple hidden onChange={(event) => onFilesSelected(event.target.files)} />
      <input ref={(element) => { folderInputRef.current = element; if (element) element.setAttribute("webkitdirectory", ""); }} type="file" multiple hidden onChange={(event) => onFilesSelected(event.target.files)} />
      <div
        className={`drag-zone ${dragActive ? "dragging" : ""}`}
        onClick={() => fileInputRef.current?.click()}
        onDragOver={(event) => { event.preventDefault(); setDragActive(true); }}
        onDragLeave={(event) => { event.preventDefault(); setDragActive(false); }}
        onDrop={onDrop}
        style={{ cursor: processing ? "not-allowed" : "pointer", opacity: processing ? 0.65 : 1 }}
      >
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, padding: "30px 20px", textAlign: "center" }}>
          <Archive size={46} style={{ color: "var(--primary-teal)" }} />
          <p style={{ margin: 0, fontWeight: 600, color: "var(--text-primary)" }}>{dragActive ? "Release to add files" : "Drag & drop files or folders here"}</p>
          <p style={{ margin: 0, color: "var(--text-muted)", fontSize: 13 }}>or click to browse files</p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
            <button type="button" className="btn-ghost zd-zip-picker-button" onClick={(event) => { event.preventDefault(); event.stopPropagation(); fileInputRef.current?.click(); }} disabled={processing}><FilePlus2 size={16} /> Choose Files</button>
            <button type="button" className="btn-ghost zd-zip-picker-button" onClick={(event) => { event.preventDefault(); event.stopPropagation(); folderInputRef.current?.click(); }} disabled={processing}><FolderPlus size={16} /> Choose Folder</button>
          </div>
        </div>
      </div>
      {files.length > 0 && (
        <div style={{ marginTop: 16, display: "grid", gap: 8, maxHeight: 280, overflowY: "auto" }}>
          {files.map((item) => <div key={item.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 10px", border: "1px solid var(--border)", borderRadius: 9 }}><span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 13 }} title={item.path}>{item.path}</span><span style={{ color: "var(--text-muted)", fontSize: 11 }}>{formatArchiveBytes(item.file.size)}</span><button type="button" className="btn-ghost zd-zip-remove-button" aria-label={`Remove ${item.path}`} onClick={() => setFiles((current) => current.filter((candidate) => candidate.id !== item.id))} disabled={processing}><Trash2 size={15} /></button></div>)}
          <p style={{ margin: "4px 0 0", color: "var(--text-muted)", fontSize: 12 }}>{files.length} file{files.length === 1 ? "" : "s"} · {formatArchiveBytes(originalSize)}</p>
        </div>
      )}
      {error && <p role="alert" style={{ color: "var(--error)", fontSize: 13, marginTop: 12 }}>{error}</p>}
    </>
  );

  const controls = <><div className="zd-tool-options-title"><Settings size={17} /><h2>ZIP Settings</h2></div><div className="zd-tool-options-grid"><label className="zd-tool-option-full"><span className="zd-tool-option-label">Output filename</span><div className="zd-zip-filename"><input value={filename} onChange={(event) => setFilename(event.target.value.replace(/\.zip$/i, ""))} disabled={processing} className="zd-tool-input" placeholder="zipdrop-archive" aria-label="ZIP filename" /><span className="zd-zip-filename-suffix">.zip</span></div></label><div className="zd-tool-option-full"><span className="zd-tool-option-label">Compression level</span><div style={{ display: "grid", gap: 8 }}>{LEVELS.map((option) => <label key={option.value} style={{ display: "flex", alignItems: "flex-start", gap: 10, padding: "12px 14px", border: `1px solid ${level === option.value ? "var(--primary-teal)" : "var(--border)"}`, borderRadius: 10, background: level === option.value ? "var(--teal-light)" : "var(--bg-card)", cursor: processing ? "not-allowed" : "pointer" }}><input className="zd-zip-radio" type="radio" name="zip-level" checked={level === option.value} onChange={() => setLevel(option.value)} disabled={processing} /><span><strong style={{ display: "block", fontSize: 13 }}>{option.label}</strong><small style={{ color: "var(--text-muted)" }}>{option.description}</small></span></label>)}</div></div></div></>;
  const action = <ToolActionButton onClick={create} disabled={!files.length || processing} loading={processing} loadingText={`Creating ZIP… ${progress}%`} icon={<Archive size={19} />}>Create ZIP</ToolActionButton>;
  const instructions = <ToolInfoBlock title="How it works" items={["Files and folders are processed locally in your browser.", "Folder paths and Unicode filenames are preserved.", "Duplicate paths are renamed safely instead of overwriting an existing entry.", "Compression uses bounded file reads so large selections do not need to be loaded into memory at once."]} />;
  const privacy = <ToolInfoBlock title="Privacy & Security" variant="privacy" items={["Your files are not uploaded to ZipDrop for this tool.", "Archives are created in your browser and remain available only until you download or reset them."]} />;
  const resultPanel = result && <ProcessingResult file={result.blob} filename={result.filename} format="ZIP" originalSize={result.originalSize} processedSize={result.blob.size} reductionPercent={result.originalSize ? Math.max(0, Math.round((1 - result.blob.size / result.originalSize) * 100)) : undefined} onDownload={() => { const url = URL.createObjectURL(result.blob); const anchor = document.createElement("a"); anchor.href = url; anchor.download = result.filename; anchor.click(); URL.revokeObjectURL(url); }} onReset={reset} downloadLabel="Download ZIP" showShare />;

  return <><Navbar /><UnifiedToolPage toolId="create-zip" header={header} upload={upload} controls={controls} action={action} instructions={instructions} privacy={privacy} result={resultPanel} showFooterMessage={false} footer={<p style={{ textAlign: "center", color: "var(--text-muted)", fontSize: 12 }}>ZIP creation stays on this device; no archive contents are stored on our servers.</p>} /></>;
}
