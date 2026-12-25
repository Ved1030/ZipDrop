"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Archive, CheckSquare, FileArchive, Settings, Square } from "lucide-react";
import Navbar from "@/components/Navbar";
import UnifiedToolPage from "@/components/tool/UnifiedToolPage";
import UnifiedToolHeader from "@/components/tool/UnifiedToolHeader";
import ToolActionButton from "@/components/tool/ToolActionButton";
import ToolInfoBlock from "@/components/tool/ToolInfoBlock";
import ProcessingResult from "@/components/tool/ProcessingResult";
import { createZipArchive, formatArchiveBytes, validateArchivePath } from "@/lib/utility/zipArchive";
import { readZipDirectory, readZipEntry, type ZipEntry } from "@/lib/utility/zipDirectory";
import { trackToolOpen } from "@/utils/analytics";

const MAX_TOTAL_EXTRACTED = 512 * 1024 * 1024;
const MAX_ENTRIES = 4096;

function isZip(file: File) {
  return file.type === "application/zip" || file.name.toLowerCase().endsWith(".zip");
}

export default function ExtractZipTool() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [archive, setArchive] = useState<File | null>(null);
  const [entries, setEntries] = useState<Array<[string, ZipEntry]>>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ blob: Blob; filename: string } | null>(null);

  useEffect(() => trackToolOpen("Extract ZIP", "compression"), []);

  const files = useMemo(() => entries.filter(([name]) => !name.endsWith("/")), [entries]);
  const selectedEntries = files.filter(([name]) => selected.has(name));
  const totalSize = files.reduce((total, [, entry]) => total + entry.size, 0);

  const inspect = async (file: File | undefined) => {
    if (!file) return;
    setArchive(null);
    setEntries([]);
    setSelected(new Set());
    setResult(null);
    setError(null);
    if (!isZip(file)) {
      setError("Please select a valid .zip archive.");
      return;
    }
    setLoading(true);
    try {
      const directory = await readZipDirectory(file);
      if (!directory || directory.size === 0) throw new Error("The ZIP archive is empty or corrupted.");
      if (directory.size > MAX_ENTRIES) throw new Error("This archive contains too many entries to inspect safely.");
      let uncompressed = 0;
      const list = Array.from(directory.entries()).filter(([name]) => {
        try {
          validateArchivePath(name);
          return true;
        } catch {
          throw new Error(`Unsafe path found in archive: ${name}`);
        }
      });
      for (const [, entry] of list) {
        if (entry.flags & 1) throw new Error("Password-protected ZIP archives are not supported in the browser.");
        if (![0, 8].includes(entry.method)) throw new Error("This ZIP uses an unsupported compression method.");
        if (entry.size > 256 * 1024 * 1024) throw new Error("An archive entry is too large to extract safely.");
        uncompressed += entry.size;
        if (uncompressed > MAX_TOTAL_EXTRACTED) throw new Error("This archive exceeds the safe 512 MB extraction limit.");
      }
      setArchive(file);
      setEntries(list);
      setSelected(new Set(list.filter(([name]) => !name.endsWith("/")).map(([name]) => name)));
    } catch (inspectError) {
      setError(inspectError instanceof Error ? inspectError.message : "Could not inspect this ZIP archive.");
    } finally {
      setLoading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const extract = async () => {
    if (!archive || selectedEntries.length === 0 || loading) return;
    setLoading(true);
    setProgress(0);
    setError(null);
    setResult(null);
    try {
      let done = 0;
      if (selectedEntries.length === 1) {
        const [name, entry] = selectedEntries[0];
        const bytes = await readZipEntry(archive, entry);
        setResult({ blob: new Blob([bytes], { type: "application/octet-stream" }), filename: name.split("/").pop() || "extracted-file" });
      } else {
        const extracted = [];
        for (const [name, entry] of selectedEntries) {
          const bytes = await readZipEntry(archive, entry);
          extracted.push({ file: new Blob([bytes]), path: name });
          done += entry.size;
          setProgress(totalSize ? Math.round((done / totalSize) * 100) : 100);
        }
        const blob = await createZipArchive(extracted, "store", (completed, total) => setProgress(total ? Math.round((completed / total) * 100) : 100));
        setResult({ blob, filename: `${archive.name.replace(/\.zip$/i, "")}-extracted.zip` });
      }
    } catch (extractError) {
      setError(extractError instanceof Error ? extractError.message : "Could not extract the selected files.");
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    setArchive(null);
    setEntries([]);
    setSelected(new Set());
    setResult(null);
    setError(null);
    setProgress(0);
  };

  const toggleAll = (value: boolean) => setSelected(value ? new Set(files.map(([name]) => name)) : new Set());
  const header = <UnifiedToolHeader breadcrumbs={[{ name: "Compression Tools", href: "/compression" }, { name: "Extract ZIP", href: "/compression/extract-zip" }]} backHref="/compression" icon={<FileArchive size={28} />} title="Unzip Files Online" description="Open a ZIP archive in your browser and choose the files to extract. Start by selecting your archive, then download one file directly or selected files together as a ZIP." />;
  const upload = <><input ref={inputRef} type="file" accept=".zip,application/zip" hidden onChange={(event) => inspect(event.target.files?.[0])} /><div className="drag-zone" onClick={() => inputRef.current?.click()} style={{ cursor: loading ? "not-allowed" : "pointer", opacity: loading ? 0.65 : 1 }}><div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, padding: "36px 20px", textAlign: "center" }}><FileArchive size={48} style={{ color: "var(--primary-teal)" }} /><p style={{ margin: 0, fontWeight: 600 }}>Drag & drop a ZIP archive here</p><p style={{ margin: 0, color: "var(--text-muted)", fontSize: 13 }}>or click to browse</p></div></div>{archive && <div style={{ marginTop: 14, padding: 12, border: "1px solid var(--border)", borderRadius: 10 }}><strong style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{archive.name}</strong><span style={{ color: "var(--text-muted)", fontSize: 12 }}>{files.length} file{files.length === 1 ? "" : "s"} · {formatArchiveBytes(totalSize)}</span></div>}{error && <p role="alert" style={{ color: "var(--error)", fontSize: 13, marginTop: 12 }}>{error}</p>}</>;
  const controls = <><div className="zd-tool-options-title"><Settings size={17} /><h2>Archive contents</h2></div>{archive ? <><div style={{ display: "flex", gap: 8, marginBottom: 12 }}><button type="button" className="btn-ghost zd-zip-selection-button" onClick={() => toggleAll(true)} disabled={loading}><CheckSquare size={15} /> Select All</button><button type="button" className="btn-ghost zd-zip-selection-button" onClick={() => toggleAll(false)} disabled={loading}><Square size={15} /> Clear</button></div><div style={{ maxHeight: 320, overflowY: "auto", display: "grid", gap: 4 }}>{entries.map(([name, entry]) => { const directory = name.endsWith("/"); const checked = selected.has(name); return <button key={name} type="button" className="zd-zip-selection-button" disabled={directory || loading} onClick={() => setSelected((current) => { const next = new Set(current); if (next.has(name)) next.delete(name); else next.add(name); return next; })} style={{ display: "flex", alignItems: "center", gap: 8, width: "100%", textAlign: "left", padding: "8px 10px", border: "1px solid var(--border)", borderRadius: 8, background: checked ? "var(--teal-light)" : "transparent", opacity: directory ? 0.65 : 1, cursor: directory ? "default" : "pointer" }}><span style={{ color: "var(--primary-teal)" }}>{checked ? <CheckSquare size={15} /> : <Square size={15} />}</span><span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 12 }} title={name}>{name}</span><span style={{ color: "var(--text-muted)", fontSize: 11 }}>{directory ? "folder" : formatArchiveBytes(entry.size)}</span></button>; })}</div><p style={{ margin: "10px 0 0", fontSize: 12, color: "var(--text-muted)" }}>{selectedEntries.length} selected</p></> : <p style={{ color: "var(--text-muted)", fontSize: 13 }}>Upload a ZIP archive to review its files before extracting.</p>}</>;
  const action = <ToolActionButton onClick={extract} disabled={!archive || selectedEntries.length === 0 || loading} loading={loading} loadingText={`Extracting… ${progress}%`} icon={<Archive size={19} />}>Extract Selected</ToolActionButton>;
  const instructions = <ToolInfoBlock title="How it works" items={["Select one file for a direct download, or multiple files to receive a ZIP preserving their folder paths.", "Directories are shown for context; choose the files inside them to extract.", "Corrupt, encrypted, path-traversal and oversized archives are rejected before extraction."]} />;
  const privacy = <ToolInfoBlock title="Privacy & Security" variant="privacy" items={["Archive inspection and extraction run locally in your browser.", "Extraction limits reduce resource use; they do not guarantee that an archive is harmless."]} />;
  const resultPanel = result && <ProcessingResult file={result.blob} filename={result.filename} format={result.filename.endsWith(".zip") ? "ZIP" : "FILE"} onDownload={() => { const url = URL.createObjectURL(result.blob); const anchor = document.createElement("a"); anchor.href = url; anchor.download = result.filename; anchor.click(); URL.revokeObjectURL(url); }} onReset={reset} downloadLabel={result.filename.endsWith(".zip") ? "Download ZIP" : "Download File"} showShare />;
  return <><Navbar /><UnifiedToolPage toolId="extract-zip" header={header} upload={upload} controls={controls} action={action} instructions={instructions} privacy={privacy} result={resultPanel} showFooterMessage={false} footer={<p style={{ textAlign: "center", color: "var(--text-muted)", fontSize: 12 }}>ZIP contents are processed locally and are not uploaded to ZipDrop.</p>} /></>;
}
