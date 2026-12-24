"use client";
/* Google Picker and Identity expose runtime-loaded SDK objects. */
/* eslint-disable @typescript-eslint/no-explicit-any */

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, Download, Link2, X } from "lucide-react";
import GoogleDriveIcon from "./GoogleDriveIcon";
import { MAX_GOOGLE_DRIVE_IMPORT_BYTES } from "@/lib/sharePolicy";
import { cleanupImportedFiles, registerImportedFileCleanup } from "@/utils/importedFileLifecycle";

type Mode = "url" | "drive";
type DriveItem = { id: string; name: string; mimeType: string; size?: string };
type GoogleWindow = Window & { google?: any; gapi?: any };
type GoogleDriveConfig = { enabled: boolean; clientId: string; apiKey: string; projectNumber: string };
type ConfigRequest = { controller: AbortController; active: boolean };
type DrivePhase = "loading" | "ready" | "authorizing" | "picker" | "importing" | "completed" | "cancelled" | "failed";
const configuredApi = process.env.NEXT_PUBLIC_API_URL;
const api = (configuredApi || (process.env.NODE_ENV === "development" ? "http://localhost:5000" : "https://api.getzipdrop.com"))
  .replace(/\/+$/, "")
  .replace(/\/api$/, "");
const folderMime = "application/vnd.google-apps.folder";
const GOOGLE_DRIVE_MEMORY_FALLBACK_BYTES = 100_000_000;
const GOOGLE_DRIVE_TEMP_DIRECTORY = "zipdrop-drive-imports";
const exportsByMime: Record<string, [string, string]> = {
  "application/vnd.google-apps.document": ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", ".docx"],
  "application/vnd.google-apps.spreadsheet": ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ".xlsx"],
  "application/vnd.google-apps.presentation": ["application/vnd.openxmlformats-officedocument.presentationml.presentation", ".pptx"],
};
function loadScript(src: string) {
  return new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src; script.onload = () => resolve(); script.onerror = () => { script.remove(); reject(new Error("Google services could not be loaded.")); };
    document.head.appendChild(script);
  });
}
function isAbortError(error: unknown) {
  return typeof error === "object" && error !== null && "name" in error && (error as { name?: unknown }).name === "AbortError";
}
function driveLimitMessage() {
  return "Drive imports are limited to 1 GB per file.";
}
function formatDriveBytes(bytes: number) {
  if (bytes < 1_000) return `${bytes} B`;
  if (bytes < 1_000_000) return `${(bytes / 1_000).toFixed(1)} KB`;
  if (bytes < 1_000_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`;
  return `${(bytes / 1_000_000_000).toFixed(2)} GB`;
}
export default function ShareImportDialog({ mode, onClose, onFiles, onFolderFiles, multiple = true, folders = true }: { mode: Mode; onClose: () => void; onFiles: (files: File[]) => void; onFolderFiles?: (files: File[], directories: string[]) => void; multiple?: boolean; folders?: boolean }) {
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [driveConfig, setDriveConfig] = useState<GoogleDriveConfig | null>(null);
  const [driveConfigLoading, setDriveConfigLoading] = useState(mode === "drive");
  const [drivePhase, setDrivePhase] = useState<DrivePhase>(mode === "drive" ? "loading" : "ready");
  const [pickerOpen, setPickerOpen] = useState(false);
  const busyRef = useRef(false);
  const closeRef = useRef(onClose);
  const configRequest = useRef<ConfigRequest | null>(null);
  const operationController = useRef<AbortController | null>(null);
  const picker = useRef<any>(null);
  const pickerScrollPosition = useRef<{ x: number; y: number } | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const dialogActionRef = useRef<HTMLButtonElement | null>(null);
  const focusTarget = useRef<"dialog" | "opener">("dialog");
  busyRef.current = busy;
  closeRef.current = onClose;
  useEffect(() => {
    openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }, []);
  const restorePageContext = useCallback((target: "dialog" | "opener") => {
    const element = target === "opener" ? openerRef.current : dialogActionRef.current;
    if (element?.isConnected) element.focus({ preventScroll: true });
    const position = pickerScrollPosition.current;
    if (position && (window.scrollX !== position.x || window.scrollY !== position.y)) {
      const root = document.documentElement;
      const previousBehavior = root.style.scrollBehavior;
      root.style.scrollBehavior = "auto";
      window.scrollTo(position.x, position.y);
      root.style.scrollBehavior = previousBehavior;
    }
    pickerScrollPosition.current = null;
  }, []);
  useLayoutEffect(() => {
    if (mode !== "drive" || pickerOpen || !pickerScrollPosition.current) return;
    restorePageContext(focusTarget.current);
  }, [mode, pickerOpen, restorePageContext]);
  useLayoutEffect(() => {
    if (!pickerOpen) return;
    const body = document.body;
    const previousOverflow = body.style.overflow;
    body.classList.add("zipdrop-picker-open");
    body.style.overflow = "hidden";
    const viewport = window.visualViewport;
    const update = () => {
      const root = document.documentElement.style;
      root.setProperty("--picker-vw", `${viewport?.width ?? window.innerWidth}px`);
      root.setProperty("--picker-vh", `${viewport?.height ?? window.innerHeight}px`);
      root.setProperty("--picker-vx", `${viewport?.offsetLeft ?? 0}px`);
      root.setProperty("--picker-vy", `${viewport?.offsetTop ?? 0}px`);
    };
    update();
    window.addEventListener("resize", update);
    viewport?.addEventListener("resize", update);
    viewport?.addEventListener("scroll", update);
    return () => {
      window.removeEventListener("resize", update);
      viewport?.removeEventListener("resize", update);
      viewport?.removeEventListener("scroll", update);
      body.classList.remove("zipdrop-picker-open");
      body.style.overflow = previousOverflow;
      for (const key of ["--picker-vw", "--picker-vh", "--picker-vx", "--picker-vy"]) document.documentElement.style.removeProperty(key);
    };
  }, [pickerOpen]);
  const loadDriveConfig = useCallback(() => {
    const previous = configRequest.current;
    if (previous && !previous.controller.signal.aborted) return;

    const request: ConfigRequest = { controller: new AbortController(), active: true };
    configRequest.current = request;
    setDrivePhase("loading");
    setDriveConfigLoading(true);
    setStatus("Loading Google Drive…");
    setError("");
    fetch(`${api}/api/config/google-drive`, { signal: request.controller.signal, cache: "no-store" })
      .then(async response => {
        if (!response.ok) throw new Error("Google Drive configuration is unavailable. Please try again.");
        const data = await response.json() as Partial<GoogleDriveConfig>;
        if (!data.enabled || typeof data.clientId !== "string" || typeof data.apiKey !== "string" || typeof data.projectNumber !== "string") {
          throw new Error("Google Drive is not configured yet.");
        }
        return { enabled: true, clientId: data.clientId, apiKey: data.apiKey, projectNumber: data.projectNumber } satisfies GoogleDriveConfig;
      })
      .then(config => {
        if (request.active) {
          setDriveConfig(config);
          setDrivePhase("ready");
          setStatus("");
        }
      })
      .catch(error => {
        if (!request.active || isAbortError(error)) return;
        setDriveConfig(null);
        setDrivePhase("failed");
        setError(error instanceof Error ? error.message : "Google Drive configuration is unavailable. Please try again.");
        setStatus("");
      })
      .finally(() => {
        if (request.active) setDriveConfigLoading(false);
        if (configRequest.current === request) configRequest.current = null;
      });
  }, []);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busyRef.current) closeRef.current();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      const request = configRequest.current;
      if (request) {
        request.active = false;
        request.controller.abort();
        if (configRequest.current === request) configRequest.current = null;
      }
      operationController.current?.abort();
      picker.current?.dispose();
    };
  }, []);
  useEffect(() => {
    if (mode !== "drive") return;
    loadDriveConfig();
    return () => {
      const request = configRequest.current;
      if (request) {
        request.active = false;
        request.controller.abort();
        if (configRequest.current === request) configRequest.current = null;
      }
    };
  }, [mode, loadDriveConfig]);
  const cancel = () => {
    const request = configRequest.current;
    if (request) {
      request.active = false;
      request.controller.abort();
      configRequest.current = null;
    }
    operationController.current?.abort();
    picker.current?.dispose();
    picker.current = null;
    setPickerOpen(false);
    setDrivePhase("cancelled");
    onClose();
  };
  async function importUrl() {
    if (busy) return;
    const requestController = new AbortController();
    operationController.current = requestController;
    setBusy(true); setError(""); setStatus("Importing file…");
    try {
      const parsed = new URL(url);
      if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) throw new Error("Enter an HTTP or HTTPS download URL without credentials.");
      const response = await fetch(`${api}/imports/url`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: parsed.href }), signal: requestController.signal });
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || "Import failed.");
      const blob = await response.blob();
      if (!blob.size) throw new Error("The downloaded file is empty.");
      onFiles([new File([blob], response.headers.get("X-Import-Filename") || "download", { type: blob.type })]); onClose();
    } catch (e) {
      if (!isAbortError(e)) {
        setError(e instanceof Error ? e.message : "Import failed.");
        setBusy(false);
      }
    } finally {
      if (operationController.current === requestController) operationController.current = null;
    }
  }
  async function importDrive() {
    if (busy || driveConfigLoading) return;
    if (!driveConfig?.enabled) {
      loadDriveConfig();
      return;
    }
    const requestController = new AbortController();
    operationController.current = requestController;
    pickerScrollPosition.current = { x: window.scrollX, y: window.scrollY };
    focusTarget.current = "dialog";
    setBusy(true); setError(""); setStatus("Connecting to Google Drive…"); setDrivePhase("authorizing");
    const imported: File[] = [];
    const directories: string[] = [];
    try {
      const { clientId, apiKey: key, projectNumber: appId } = driveConfig;
      const g = window as GoogleWindow;
      if (!g.google?.accounts?.oauth2) await loadScript("https://accounts.google.com/gsi/client");
      if (!g.gapi) await loadScript("https://apis.google.com/js/api.js");
      if (!g.google?.accounts?.oauth2 || !g.gapi) throw new Error("Google Drive could not be loaded. Please try again.");
      await new Promise<void>((resolve, reject) => g.gapi.load("picker", { callback: resolve, onerror: reject }));
      if (!g.google?.picker) throw new Error("Google Drive Picker could not be loaded. Please try again.");
      const token = await new Promise<string>((resolve, reject) => g.google.accounts.oauth2.initTokenClient({ client_id: clientId, scope: "https://www.googleapis.com/auth/drive.file", callback: (r: any) => r.access_token ? resolve(r.access_token) : reject(new Error("Authorization declined.")), error_callback: () => reject(new Error("Authorization cancelled.")) }).requestAccessToken());
      const headers = { Authorization: `Bearer ${token}` };
      const docs = await new Promise<DriveItem[]>((resolve, reject) => {
        const p = g.google.picker;
        picker.current?.dispose();
        picker.current = null;
        const builder = new p.PickerBuilder().setDeveloperKey(key).setAppId(appId).setOAuthToken(token)
          .addView(new p.DocsView().setIncludeFolders(folders).setSelectFolderEnabled(folders))
          .enableFeature(p.Feature.SUPPORT_DRIVES);
        if (multiple) builder.enableFeature(p.Feature.MULTISELECT_ENABLED);
        const viewport = window.visualViewport;
        const width = Math.max(1, Math.floor((viewport?.width ?? window.innerWidth) - 24));
        const height = Math.max(1, Math.floor((viewport?.height ?? window.innerHeight) - 24));
        // Google documents a preferred size range of 566×350 to 1051×650.
        picker.current = builder.setOrigin(window.location.origin).setSize(Math.max(566, Math.min(width, 1051)), Math.max(350, Math.min(height, 650))).setCallback((r: any) => { if (r.action === p.Action.PICKED) resolve(r.docs.map((d: any) => ({id:d.id,name:d.name,mimeType:d.mimeType}))); else if (r.action === p.Action.CANCEL) reject(new Error("Selection cancelled.")); }).build();
        setDrivePhase("picker");
        setPickerOpen(true);
        requestAnimationFrame(() => picker.current?.setVisible(true));
      });
      picker.current?.dispose();
      picker.current = null;
      focusTarget.current = "dialog";
      setPickerOpen(false);
      setDrivePhase("importing");
      const visited = new Set<string>();
      async function collect(item: DriveItem, prefix = "", depth = 0) {
        requestController.signal.throwIfAborted();
        if (depth > 20 || visited.has(item.id)) return;
        visited.add(item.id);
        const path = prefix + item.name;
        if (item.mimeType === folderMime) {
          directories.push(path);
          let page = "";
          do {
            const params = new URLSearchParams({q:`'${item.id.replace(/'/g, "\\'")}' in parents and trashed = false`, fields:"nextPageToken,files(id,name,mimeType,size)", supportsAllDrives:"true", includeItemsFromAllDrives:"true", pageSize:"100"});
            if (page) params.set("pageToken",page);
            const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params}`, {headers, signal:requestController.signal});
            if (!res.ok) throw new Error("Folder access unavailable. Select its files directly or check Drive permissions.");
            const data = await res.json();
            for (const child of data.files || []) await collect(child, path + "/", depth + 1);
            page = data.nextPageToken || "";
          } while (page);
          return;
        }
        const metadataResponse = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(item.id)}?fields=id,name,mimeType,size`, { headers, signal: requestController.signal });
        if (!metadataResponse.ok) throw new Error("Drive file metadata is unavailable. Check Drive permissions and try again.");
        const metadata = await metadataResponse.json() as Partial<DriveItem>;
        const driveItem: DriveItem = { ...item, name: metadata.name || item.name, mimeType: metadata.mimeType || item.mimeType, size: metadata.size || item.size };
        const format = exportsByMime[driveItem.mimeType];
        if (driveItem.mimeType.startsWith("application/vnd.google-apps.") && !format) throw new Error("This Google file type cannot be exported.");
        if (Number(driveItem.size || 0) > MAX_GOOGLE_DRIVE_IMPORT_BYTES) throw new Error(driveLimitMessage());
        const expectedBytes = Number(driveItem.size || 0);
        setStatus(`Importing ${driveItem.name}…${expectedBytes ? ` 0% · 0 B / ${formatDriveBytes(expectedBytes)}` : ""}`);
        const endpoint = format ? `export?mimeType=${encodeURIComponent(format[0])}` : "?alt=media&supportsAllDrives=true";
        const res = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveItem.id)}${format ? "/" : ""}${endpoint}`, { headers, signal: requestController.signal });
        if (!res.ok) throw new Error("Drive file unavailable or authorization expired.");
        const name = driveItem.name + (format && !driveItem.name.toLowerCase().endsWith(format[1]) ? format[1] : "");
        const file = await readDriveResponse(res, name, format?.[0] || res.headers.get("Content-Type") || "application/octet-stream", requestController.signal, (loaded, total) => {
          const denominator = total || expectedBytes;
          setStatus(`Importing ${name}…${denominator ? ` ${Math.min(100, Math.floor(loaded / denominator * 100))}% · ${formatDriveBytes(loaded)} / ${formatDriveBytes(denominator)}` : ` ${formatDriveBytes(loaded)}`}`);
        });
        Object.defineProperty(file,"relativePath",{value:prefix + name, configurable:true});
        imported.push(file);
      }
      for (const doc of docs) await collect(doc);
      if (!imported.length && !(onFolderFiles && directories.length)) throw new Error("The selected folders are empty or inaccessible.");
      setDrivePhase("completed");
      if (onFolderFiles && directories.length) onFolderFiles(imported, directories);
      else onFiles(imported);
      onClose();
    } catch (e) {
      await cleanupImportedFiles(imported);
      if (isAbortError(e)) return;
      picker.current?.dispose();
      picker.current = null;
      focusTarget.current = "dialog";
      setPickerOpen(false);
      if (e instanceof Error && e.message === "Selection cancelled.") { setBusy(false); setStatus(""); setDrivePhase("cancelled"); restorePageContext("dialog"); return; }
      setError(driveErrorMessage(e, "Drive import failed."));
      setBusy(false); setDrivePhase("failed"); restorePageContext("dialog");
    } finally {
      if (operationController.current === requestController) operationController.current = null;
    }
  }
  const isUrl = mode === "url";
  const title = isUrl ? "Import from URL" : "Import from Google Drive";
  const closeOnBackdrop = (event: MouseEvent<HTMLDivElement>) => {
    if (!busy && event.target === event.currentTarget) onClose();
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || driveConfigLoading) return;
    if (isUrl) {
      if (url.trim()) void importUrl();
    } else {
      void importDrive();
    }
  };
  if (pickerOpen) return null;
  return createPortal(<div className="share-import-overlay" role="dialog" aria-modal="true" aria-label={title} data-drive-phase={mode === "drive" ? drivePhase : undefined} onMouseDown={closeOnBackdrop}>
    <form className="share-import-dialog" onSubmit={submit}>
      <div className="share-import-header">
        <div className="share-import-title"><span className={`share-import-icon${isUrl ? " share-import-icon--url" : ""}`}>{isUrl ? <Link2 size={17} aria-hidden="true" /> : <GoogleDriveIcon />}</span><h2>{title}</h2></div>
        <button type="button" className="share-import-close" onClick={cancel} aria-label="Close import dialog"><X size={18} /></button>
      </div>
      <p className="share-import-description">{isUrl ? "Enter a direct download link to import a file." : "Choose files or folders using Google Drive."}</p>
      {!isUrl && <p className="share-import-mobile-help">If the file list does not appear, try landscape orientation or open ZipDrop in your device’s browser.</p>}
      {isUrl && <div className="share-import-field">
        <label htmlFor="share-import-url">File URL</label>
        <div className="share-import-url-wrap"><Link2 className="share-import-url-icon" size={17} aria-hidden="true" /><input id="share-import-url" className="share-import-url" aria-label="File URL" type="url" value={url} onChange={e => { setUrl(e.target.value); if (error) setError(""); }} placeholder="https://example.com/file.pdf" disabled={busy} /></div>
      </div>}
      {!isUrl && <p className="share-import-description">Google authorization is optional. No ZipDrop account required. <a href="/privacy-policy">Privacy Policy</a></p>}
      {(busy || driveConfigLoading) && <p className="share-import-status" role="status">{status || "Loading…"}</p>}
      {error && <div className="share-import-error" role="alert"><AlertTriangle size={16} aria-hidden="true" /><span>{error}</span></div>}
      <div className="share-import-actions"><button type="button" className="share-import-cancel" onClick={cancel}>Cancel</button><button ref={dialogActionRef} type="submit" className="share-import-primary" disabled={busy || driveConfigLoading || (isUrl && !url.trim())}>{isUrl ? <Download size={17} aria-hidden="true" /> : <GoogleDriveIcon />}{isUrl ? "Import File" : "Choose from Drive"}</button></div>
    </form>
  </div>, document.body);
}
type DriveProgress = (loadedBytes: number, totalBytes: number) => void;
type StorageManagerWithDirectory = StorageManager & { getDirectory?: () => Promise<any> };
type DriveStorageFailureKind = "unavailable" | "quota";

class DriveStorageError extends Error {
  readonly kind: DriveStorageFailureKind;
  readonly canFallbackToMemory: boolean;

  constructor(message: string, kind: DriveStorageFailureKind, canFallbackToMemory: boolean) {
    super(message);
    this.name = "DriveStorageError";
    this.kind = kind;
    this.canFallbackToMemory = canFallbackToMemory;
  }
}

function opfsUnavailableMessage() {
  return "Temporary browser storage is unavailable. Use Chrome or another supported browser, or try a smaller file.";
}

function opfsQuotaMessage() {
  return "There is not enough temporary browser storage for this file. Free some browser storage and try again.";
}

function toDriveStorageError(error: unknown, canFallbackToMemory: boolean) {
  if (error instanceof DriveStorageError) return error;
  const name = error instanceof DOMException ? error.name : error instanceof Error ? error.name : "";
  if (name === "QuotaExceededError") return new DriveStorageError(opfsQuotaMessage(), "quota", canFallbackToMemory);
  return new DriveStorageError(opfsUnavailableMessage(), "unavailable", canFallbackToMemory);
}

function getOpfsStorage() {
  if (typeof window === "undefined" || !window.isSecureContext || typeof navigator === "undefined" || !navigator.storage) return null;
  const storage = navigator.storage as StorageManagerWithDirectory;
  return typeof storage.getDirectory === "function" ? storage : null;
}

function driveErrorMessage(error: unknown, fallback: string) {
  if (error instanceof DriveStorageError) return error.message;
  if (error instanceof DOMException && error.name === "QuotaExceededError") return opfsQuotaMessage();
  if (error instanceof Error && /illegal invocation|failed to execute|not supported|invalid state|networkerror|operation is insecure/i.test(error.message)) {
    return opfsUnavailableMessage();
  }
  return error instanceof Error && error.message ? error.message : fallback;
}

function largeDriveFallbackMessage() {
  return "This browser cannot safely import Drive files over 100 MiB. Use a browser with temporary file storage support.";
}

async function readDriveResponse(response: Response, fileName: string, mimeType: string, signal: AbortSignal, onProgress: DriveProgress) {
  const contentLength = Number(response.headers.get("Content-Length") || 0);
  const storage = getOpfsStorage();
  if (storage?.getDirectory) {
    try {
      if (contentLength > 0 && typeof storage.estimate === "function") {
        try {
          const estimate = await storage.estimate();
          const available = typeof estimate.quota === "number" && typeof estimate.usage === "number" ? estimate.quota - estimate.usage : null;
          if (available !== null && available < contentLength) throw new DriveStorageError(opfsQuotaMessage(), "quota", true);
        } catch (error) {
          if (isAbortError(error) || error instanceof DriveStorageError) throw error;
          // Storage estimates are advisory and can be unavailable in private browsing. Continue
          // and let the OPFS write report a real quota error if one occurs.
        }
      }
      return await readDriveResponseToOpfs(response, fileName, mimeType, signal, onProgress, storage);
    } catch (error) {
      if (isAbortError(error)) throw error;
      if (error instanceof DriveStorageError && error.canFallbackToMemory && contentLength <= GOOGLE_DRIVE_MEMORY_FALLBACK_BYTES) {
        return readDriveResponseToMemory(response, fileName, mimeType, signal, onProgress, contentLength);
      }
      throw error instanceof DriveStorageError ? error : toDriveStorageError(error, false);
    }
  }
  if (contentLength > GOOGLE_DRIVE_MEMORY_FALLBACK_BYTES) throw new Error(largeDriveFallbackMessage());
  return readDriveResponseToMemory(response, fileName, mimeType, signal, onProgress, contentLength);
}

async function readDriveResponseToOpfs(response: Response, fileName: string, mimeType: string, signal: AbortSignal, onProgress: DriveProgress, storage: StorageManagerWithDirectory) {
  let directory: any;
  let tempName = "";
  let writable: any;
  let closed = false;
  let handedOff = false;
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  let streamStarted = false;
  const cancelReader = () => { void reader?.cancel(signal.reason).catch(() => undefined); };
  try {
    signal.throwIfAborted();
    try {
      // Keep the StorageManager receiver intact. Passing storage.getDirectory as a callback
      // causes Chrome to throw "Illegal invocation" in production.
      directory = await (await storage.getDirectory!()).getDirectoryHandle(GOOGLE_DRIVE_TEMP_DIRECTORY, { create: true });
    } catch (error) {
      throw toDriveStorageError(error, true);
    }
    tempName = `import-${typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;
    let handle: any;
    try {
      handle = await directory.getFileHandle(tempName, { create: true });
      writable = await handle.createWritable();
    } catch (error) {
      throw toDriveStorageError(error, true);
    }
    reader = response.body?.getReader();
    if (!reader) throw new Error("This browser could not stream the Drive download safely.");
    streamStarted = true;
    signal.addEventListener("abort", cancelReader, { once: true });
    const totalBytes = Number(response.headers.get("Content-Length") || 0);
    let loadedBytes = 0;
    let lastProgressAt = 0;
    while (true) {
      signal.throwIfAborted();
      const { done, value } = await reader.read();
      if (done) break;
      loadedBytes += value.byteLength;
      if (loadedBytes > MAX_GOOGLE_DRIVE_IMPORT_BYTES) {
        await reader.cancel();
        throw new Error(driveLimitMessage());
      }
      await writable.write(value);
      const now = Date.now();
      if (now - lastProgressAt >= 100 || (totalBytes > 0 && loadedBytes >= totalBytes)) {
        onProgress(loadedBytes, totalBytes);
        lastProgressAt = now;
      }
    }
    await writable.close();
    closed = true;
    const storedFile = await handle.getFile();
    if (storedFile.size !== loadedBytes) throw new Error("The Drive download was incomplete. Please try again.");
    onProgress(loadedBytes, totalBytes || loadedBytes);
    const importedFile = new File([storedFile], fileName, { type: mimeType || storedFile.type, lastModified: Date.now() });
    let cleaned = false;
    registerImportedFileCleanup(importedFile, async () => {
      if (cleaned) return;
      cleaned = true;
      await directory.removeEntry(tempName).catch(() => undefined);
    }, () => handle.getFile());
    handedOff = true;
    return importedFile;
  } catch (error) {
    if (!closed && writable) await writable.abort().catch(() => undefined);
    if (isAbortError(error)) throw error;
    if (error instanceof DriveStorageError) throw new DriveStorageError(error.message, error.kind, error.canFallbackToMemory && !streamStarted);
    if (streamStarted && error instanceof DOMException && error.name === "QuotaExceededError") throw new DriveStorageError(opfsQuotaMessage(), "quota", false);
    if (streamStarted) {
      if (error instanceof Error && [driveLimitMessage(), "The Drive download was incomplete. Please try again."].includes(error.message)) throw error;
      throw new Error("The Drive download was interrupted. Please try again.");
    }
    throw toDriveStorageError(error, true);
  } finally {
    signal.removeEventListener("abort", cancelReader);
    if (!handedOff && directory && tempName) await directory.removeEntry(tempName).catch(() => undefined);
  }
}

async function readDriveResponseToMemory(response: Response, fileName: string, mimeType: string, signal: AbortSignal, onProgress: DriveProgress, contentLength: number) {
  const reader = response.body?.getReader();
  if (!reader) {
    if (!contentLength) throw new Error(largeDriveFallbackMessage());
    const blob = await response.blob();
    if (blob.size > MAX_GOOGLE_DRIVE_IMPORT_BYTES) throw new Error(driveLimitMessage());
    if (blob.size > GOOGLE_DRIVE_MEMORY_FALLBACK_BYTES) throw new Error(largeDriveFallbackMessage());
    onProgress(blob.size, blob.size);
    return new File([blob], fileName, { type: mimeType || blob.type, lastModified: Date.now() });
  }
  const chunks: BlobPart[] = [];
  let loadedBytes = 0;
  let lastProgressAt = 0;
  while (true) {
    signal.throwIfAborted();
    const { done, value } = await reader.read();
    if (done) break;
    loadedBytes += value.byteLength;
    if (loadedBytes > MAX_GOOGLE_DRIVE_IMPORT_BYTES) {
      await reader.cancel();
      throw new Error(driveLimitMessage());
    }
    if (loadedBytes > GOOGLE_DRIVE_MEMORY_FALLBACK_BYTES) {
      await reader.cancel();
      throw new Error(largeDriveFallbackMessage());
    }
    chunks.push(value.slice().buffer as ArrayBuffer);
    const now = Date.now();
    if (now - lastProgressAt >= 100 || (contentLength > 0 && loadedBytes >= contentLength)) {
      onProgress(loadedBytes, contentLength);
      lastProgressAt = now;
    }
  }
  onProgress(loadedBytes, contentLength || loadedBytes);
  return new File([new Blob(chunks, { type: mimeType })], fileName, { type: mimeType, lastModified: Date.now() });
}
