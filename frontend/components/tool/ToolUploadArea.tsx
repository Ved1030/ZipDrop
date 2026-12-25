"use client";

import { ReactNode, DragEvent, ChangeEvent, useRef, useCallback, useState } from "react";
import { UploadSources, UploadDropContent } from "../UploadSources";
import { cleanupImportedFile, getImportedFileCleanup, transferImportedFileCleanup } from "@/utils/importedFileLifecycle";

interface ToolUploadAreaProps {
  label: string;
  subLabel?: string;
  icon: ReactNode;
  accept?: string;
  multiple?: boolean;
  maxFileSize?: number;
  formatBytes?: (bytes: number) => string;
  onFileSelect: (files: FileList | null) => void;
  disabled?: boolean;
  dragActive?: boolean;
  setDragActive?: (active: boolean) => void;
  children?: ReactNode;
  browseLabel?: string;
  folders?: boolean;
  imports?: boolean;
  dropContent?: ReactNode;
}

export default function ToolUploadArea({
  accept,
  multiple = false,
  maxFileSize,
  formatBytes,
  onFileSelect,
  disabled = false,
  dragActive = false,
  setDragActive,
  children,
  browseLabel = "Choose Files",
  folders = false,
  imports = true,
  dropContent,
}: ToolUploadAreaProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const folderRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const importedFilesRef = useRef<File[]>([]);
  const releaseImportedFiles = useCallback(() => {
    importedFilesRef.current.forEach(file => { void cleanupImportedFile(file); });
    importedFilesRef.current = [];
  }, []);
  const selectImported = (files: File[]) => {
    const disposeRejectedImports = () => { files.forEach(file => { void cleanupImportedFile(file); }); };
    if (disabled) { disposeRejectedImports(); return; }
    if (!multiple && files.length > 1) { disposeRejectedImports(); setError("Select one file at a time."); return; }
    if (maxFileSize && files.some(file => file.size > maxFileSize)) { disposeRejectedImports(); setError(`File exceeds the maximum size${formatBytes ? ` of ${formatBytes(maxFileSize)}` : ""}.`); return; }
    if (accept && files.some(file => !accept.split(",").map(s => s.trim().toLowerCase()).some(rule => rule.startsWith(".") ? file.name.toLowerCase().endsWith(rule) : rule.endsWith("/*") ? file.type.toLowerCase().startsWith(rule.slice(0,-1)) : file.type.toLowerCase() === rule))) { disposeRejectedImports(); setError("This file type is not supported."); return; }
    setError("");
    releaseImportedFiles();
    const transfer = new DataTransfer();
    const selected = files.slice(0, multiple ? files.length : 1);
    selected.forEach(file => transfer.items.add(file));
    const transferred = Array.from(transfer.files);
    transferred.forEach((file, index) => {
      transferImportedFileCleanup(selected[index], file);
      const relativePath = (selected[index] as File & { relativePath?: string }).relativePath;
      if (relativePath && !(file as File & { relativePath?: string }).relativePath) {
        Object.defineProperty(file, "relativePath", { configurable: true, value: relativePath });
      }
    });
    importedFilesRef.current = transferred.filter(file => Boolean(getImportedFileCleanup(file)));
    onFileSelect(transfer.files);
  };

  const handleClick = useCallback(() => {
    if (!disabled) {
      inputRef.current?.click();
    }
  }, [disabled]);

  const handleDragOver = useCallback((e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive?.(true);
  }, [setDragActive]);

  const handleDragLeave = useCallback((e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive?.(false);
  }, [setDragActive]);

  const handleDrop = useCallback((e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive?.(false);
    if (!disabled && e.dataTransfer.files.length > 0) {
      releaseImportedFiles();
      onFileSelect(e.dataTransfer.files);
    }
  }, [disabled, onFileSelect, releaseImportedFiles, setDragActive]);

  const handleInputChange = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      releaseImportedFiles();
      onFileSelect(e.target.files);
    } else {
      releaseImportedFiles();
      onFileSelect(null);
    }
  }, [onFileSelect, releaseImportedFiles]);

  return (
    <div className="universal-upload">
    <UploadSources onFiles={handleClick} onFolder={folders && multiple ? () => folderRef.current?.click() : undefined} onImport={selectImported} disabled={disabled} drive={imports} url={imports} multiple={multiple} folders={folders && multiple}/>
    {folders && multiple && <input ref={folderRef} type="file" multiple hidden {...{webkitdirectory:""}} onChange={handleInputChange} disabled={disabled}/>}
    <div
      className={`drag-zone universal-drop ${dragActive ? "dragging" : ""}`}
      onClick={handleClick}
      role="button" tabIndex={disabled ? -1 : 0} aria-label={browseLabel} aria-disabled={disabled}
      onKeyDown={e => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); handleClick(); } }}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      style={{
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.6 : 1,
        position: "relative",
      }}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        style={{ display: "none" }}
        onClick={event => event.stopPropagation()}
        onChange={handleInputChange}
        disabled={disabled}
      />
      {dropContent ?? <UploadDropContent />}
    </div>
    {error && <p role="alert" style={{color:"var(--danger)",fontSize:13}}>{error}</p>}
    {children}
    </div>
  );
}
