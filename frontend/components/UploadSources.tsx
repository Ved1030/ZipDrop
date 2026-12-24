"use client";

import { File, Folder, Link2, Upload } from "lucide-react";
import { useState } from "react";
import ShareImportDialog from "./ShareImportDialog";
import GoogleDriveIcon from "./GoogleDriveIcon";

export const DriveIcon = GoogleDriveIcon;
export function UploadSources({ onFiles, onFolder, onImport, onFolderImport, disabled = false, drive = true, url = true, multiple = false, folders = false }: {
  onFiles: () => void; onFolder?: () => void; onImport: (files: File[]) => void; onFolderImport?: (files: File[], directories: string[]) => void; disabled?: boolean; drive?: boolean; url?: boolean; multiple?: boolean; folders?: boolean;
}) {
  const [mode, setMode] = useState<"drive" | "url" | null>(null);
  return <>
    <div className="upload-sources">
      <button type="button" disabled={disabled} onClick={onFiles}><File size={16}/>Files</button>
      {onFolder && <button type="button" className="upload-source-folder" disabled={disabled} onClick={onFolder}><Folder size={16}/>Folder</button>}
      {drive && <button type="button" disabled={disabled} onClick={() => setMode("drive")}><DriveIcon/>Google Drive</button>}
      {url && <button type="button" disabled={disabled} onClick={() => setMode("url")}><Link2 size={16}/>From URL</button>}
    </div>
    {onFolder && <button type="button" className="zw-folder-link" disabled={disabled} onClick={onFolder}><Folder size={15}/>Choose folder</button>}
    {mode && <ShareImportDialog mode={mode} onClose={() => setMode(null)} onFiles={onImport} onFolderFiles={onFolderImport} multiple={multiple} folders={folders}/>}
  </>;
}
export function UploadDropContent() {
  return <><Upload size={36} aria-hidden="true"/><span>Drag &amp; drop files here</span></>;
}
