"use client";

import { File, Folder, Link2, Upload, Files, FolderTree } from "lucide-react";
import { useState, type ReactNode } from "react";
import ShareImportDialog from "./ShareImportDialog";
import GoogleDriveIcon from "./GoogleDriveIcon";

export const DriveIcon = GoogleDriveIcon;
export function UploadSources({ onFiles, onFolder, onImport, disabled = false, drive = true, url = true, multiple = false, folders = false }: {
  onFiles: () => void; onFolder?: () => void; onImport: (files: File[]) => void; disabled?: boolean; drive?: boolean; url?: boolean; multiple?: boolean; folders?: boolean;
}) {
  const [mode, setMode] = useState<"drive" | "url" | null>(null);
  return <>
    <div className="upload-sources">
      <button type="button" disabled={disabled} onClick={onFiles}><File size={16}/>Files</button>
      {onFolder && <button type="button" disabled={disabled} onClick={onFolder}><Folder size={16}/>Folder</button>}
      {drive && <button type="button" disabled={disabled} onClick={() => setMode("drive")}><DriveIcon/>Google Drive</button>}
      {url && <button type="button" disabled={disabled} onClick={() => setMode("url")}><Link2 size={16}/>From URL</button>}
    </div>
    {mode && <ShareImportDialog mode={mode} onClose={() => setMode(null)} onFiles={onImport} multiple={multiple} folders={folders}/>}
  </>;
}
export function UploadCapabilities({ multiple, folders, drive = true, url = true }: { multiple?: boolean; folders?: boolean; drive?: boolean; url?: boolean }) {
  const entries: Array<[ReactNode,string]> = [];
  if (multiple) entries.push([<Files size={14} key="files"/>,"Multiple files"]);
  if (folders) entries.push([<FolderTree size={14} key="folder"/>,"Entire folders"]);
  if (drive) entries.push([<DriveIcon key="drive"/>,"Import from Drive"]);
  if (url) entries.push([<Link2 size={14} key="url"/>,"From direct URL"]);
  return <div className="upload-capabilities">{entries.map(([icon,label]) => <span key={label}>{icon}{label}</span>)}</div>;
}
export function UploadDropContent() {
  return <><Upload size={36} aria-hidden="true"/><span>Drag &amp; drop files here</span></>;
}
