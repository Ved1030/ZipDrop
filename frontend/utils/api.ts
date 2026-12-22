const configuredApi = process.env.NEXT_PUBLIC_API_URL || "https://api.getzipdrop.com";
const API = typeof window !== "undefined" && !/^(localhost|127\.0\.0\.1|\[::1\])$/i.test(window.location.hostname) && /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(configuredApi)
  ? "https://api.getzipdrop.com"
  : configuredApi;
import { MAX_SHARE_BYTES, isShareCode, sharingErrorMessage } from "@/lib/sharePolicy";

/* Analytics - use new comprehensive analytics utility */
import {
  trackEvent as trackAnalyticsEvent,
  trackFileUploadE2EE,
  trackFileDownloadE2EE,
  trackUploadSessionCreated,
  trackChunkUploaded,
  trackUploadFinalized,
  trackCodeGenerated,
  trackToolOpen,
  trackFileSelected,
  trackUploadStarted,
  trackUploadCompleted,
  trackConversionStarted,
  trackConversionCompleted,
  trackCompressionStarted,
  trackCompressionCompleted,
  trackProcessingFailed,
  trackFileDownloaded,
  trackFileShared,
  trackTextShared,
  trackShareReceived,
  trackEditorOpened,
  trackBackgroundRemovalCompleted,
  trackRelatedToolClicked,
  getFileSizeBucket,
} from "@/utils/analytics";
import { cleanupImportedFiles } from "@/utils/importedFileLifecycle";

/* Backward compatibility - re-export for existing imports */
export const trackEvent = (eventName: string) => {
  if (typeof window === "undefined") return;
  if (window.location.hostname.toLowerCase() !== "www.getzipdrop.com") return;
  const gtag = (window as unknown as { gtag?: (...args: unknown[]) => void }).gtag;
  if (!gtag) return;
  gtag?.("event", eventName);
};

async function shareResponseError(res: Response, action: "send" | "text" | "receive") {
  return new Error(sharingErrorMessage(res.status, await res.json().catch(() => null), action));
}

/* Upload Files */

export const uploadFile = async (formData: FormData, onProgress?: (percent: number) => void, signal?: AbortSignal) => {
  let totalSize = 0;
  let fileCount = 0;
  for (const value of formData.values()) {
    if (value instanceof File) {
      totalSize += value.size;
      fileCount++;
    }
  }
  if (totalSize > MAX_SHARE_BYTES) throw new Error("Temporary server storage supports selections up to 1 GB; larger selections use direct transfer.");
  signal?.throwIfAborted();

  // Cloudflare's standard-plan request body cap is smaller than ZipDrop's
  // supported sharing limit. Keep normal multipart uploads unchanged for
  // smaller batches and transparently use the existing session/chunk transport
  // for larger standard server uploads. This does not alter the P2P threshold
  // or any WebRTC signalling/transfer path.
  const standardFiles = Array.from(formData.values()).filter((value): value is File => typeof File !== "undefined" && value instanceof File);
  try {
    if (totalSize > 80 * 1024 * 1024) {
      const result = await uploadStandardChunked(standardFiles, onProgress, signal);
      trackEvent("file_upload");
      trackEvent("code_generated");
      trackFileUploadE2EE(fileCount, totalSize);
      trackCodeGenerated("share");
      return result;
    }

    const result = await new Promise<{ code: string; expiresAt?: string; files?: Array<{ file_name: string; file_url: string; file_size: number }> }>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `${API}/api/upload`);
      const abort = () => xhr.abort();
      signal?.addEventListener("abort", abort, { once: true });
      xhr.onloadend = () => signal?.removeEventListener("abort", abort);
      xhr.onabort = () => reject(new DOMException("Upload cancelled.", "AbortError"));
      xhr.upload.onprogress = (e) => { if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100)); };
      xhr.onload = () => {
        let data;
        try {
          data = JSON.parse(xhr.responseText);
        } catch { data = null; }
        if (xhr.status >= 200 && xhr.status < 300 && isShareCode(data?.code)) resolve(data);
        else reject(new Error(sharingErrorMessage(xhr.status, data, "send")));
      };
      xhr.onerror = () => reject(new Error(sharingErrorMessage(0, null, "send")));
      xhr.send(formData);
    });

    trackEvent("file_upload");
    trackEvent("code_generated");
    trackFileUploadE2EE(fileCount, totalSize);
    trackCodeGenerated("share");
    return result;
  } finally {
    await cleanupImportedFiles(standardFiles);
  }
};

/* E2EE Upload (Client-side encrypted) */

export interface E2EEFileData {
  header: string;
  chunks: string[];
  fileName: string;
  fileSize: number;
  mimeType: string;
  chunkCount: number;
}

export interface E2EEUploadResult {
  message: string;
  code: string;
  secret: string;
  shareUrl: string;
  files: Array<{
    file_name: string;
    file_url: string;
    file_size: number;
  }>;
}

export const uploadFileE2EE = async (files: E2EEFileData[], code?: string): Promise<E2EEUploadResult> => {
  const totalSize = files.reduce((sum, f) => sum + f.fileSize, 0);
  const fileCount = files.length;

  const res = await fetch(`${API}/upload-e2ee`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ files, code }),
  });

  if (!res.ok) {
    throw await shareResponseError(res, "send");
  }

  trackEvent("file_upload_e2ee");
  trackEvent("code_generated");
  trackFileUploadE2EE(fileCount, totalSize);
  trackCodeGenerated("e2ee");

  return res.json();
};

/* E2EE Download (Returns ciphertext for client-side decryption) */

export interface E2EEDownloadResult {
  blob: Blob;
  filename: string;
  mimeType: string;
  chunkCount: number;
}

export const downloadFileE2EE = async (code: string, index: number): Promise<E2EEDownloadResult> => {
  const res = await fetch(`${API}/api/download-e2ee/${code}/${index}`);

  if (!res.ok) {
    throw await shareResponseError(res, "receive");
  }

  const blob = await res.blob();
  
  const filename = res.headers.get("X-Original-Filename") || `file-${index}`;
  const mimeType = res.headers.get("X-Mime-Type") || "application/octet-stream";
  const chunkCount = parseInt(res.headers.get("X-Chunk-Count") || "1", 10);

  trackEvent("file_download_e2ee");
  trackFileDownloadE2EE(blob.size);

  return { blob, filename, mimeType, chunkCount };
};

/* E2EE Binary Chunk Upload Protocol */

export interface UploadSessionResult {
  sessionId: string;
  fileId: string;
  chunkSize: number;
  associatedData: string;
  uploadToken: string;
  ciphertextBytes: number;
}

export interface UploadChunkResult {
  success: boolean;
  chunkIndex: number;
}

export interface UploadFinalizeResult {
  message: string;
  code: string;
  files: Array<{
    file_name: string;
    file_url: string;
    file_size: number;
  }>;
}

export interface CreateUploadSessionRequest {
  fileName: string;
  fileSize: number;
  mimeType: string;
  chunkCount: number;
  chunkSize: number;
  header: string;
  ciphertextSizes: number[];
  code?: string;
}

export const createUploadSession = async (
  payload: CreateUploadSessionRequest
): Promise<UploadSessionResult> => {
  const res = await fetch(`${API}/api/upload-session`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    throw await shareResponseError(res, "send");
  }

  trackEvent("upload_session_created");
  trackUploadSessionCreated(payload.fileSize);
  return res.json();
};

export const uploadChunk = async (
  sessionId: string,
  chunkIndex: number,
  chunk: Uint8Array,
  uploadToken: string
): Promise<UploadChunkResult> => {
  const body = chunk.buffer.slice(chunk.byteOffset, chunk.byteOffset + chunk.byteLength) as ArrayBuffer;
  const res = await fetch(`${API}/api/upload-chunk/${sessionId}/${chunkIndex}`, {
    method: "POST",
    body,
    headers: {
      "Content-Type": "application/octet-stream",
      "X-Upload-Token": uploadToken,
    },
  });

  if (!res.ok) {
    throw await shareResponseError(res, "send");
  }

  trackEvent("chunk_uploaded");
  trackChunkUploaded(chunkIndex, chunk.byteLength);
  return res.json();
};

export const finalizeUpload = async (
  sessionId: string,
  chunkCount: number,
  uploadToken: string
): Promise<UploadFinalizeResult> => {
  const res = await fetch(`${API}/api/upload-finalize/${sessionId}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Upload-Token": uploadToken,
    },
    body: JSON.stringify({ chunkCount }),
  });

  if (!res.ok) {
    throw await shareResponseError(res, "send");
  }

  trackEvent("upload_finalized");
  trackEvent("code_generated");
  trackUploadFinalized(chunkCount, 0);
  trackCodeGenerated("e2ee");
  return res.json();
};

export const abortUploadSession = async (sessionId: string, uploadToken: string): Promise<void> => {
  await fetch(`${API}/api/upload-session/${sessionId}`, {
    method: "DELETE",
    headers: {
      "X-Upload-Token": uploadToken,
    },
  }).catch(() => undefined);
};

export const uploadStandardChunked = async (
  files: File[],
  onProgress?: (percent: number) => void,
  signal?: AbortSignal,
): Promise<{ code: string; expiresAt?: string; files?: Array<{ file_name: string; file_url: string; file_size: number; mime_type?: string }> }> => {
  const chunkSize = 4 * 1024 * 1024;
  const totalSize = files.reduce((sum, file) => sum + file.size, 0);
  if (!files.length) throw new Error("No files provided");
  if (totalSize > MAX_SHARE_BYTES) throw new Error("Temporary server storage supports selections up to 1 GB; larger selections use direct transfer.");
  signal?.throwIfAborted();
  const payload = {
    transport: "standard",
    files: files.map((file) => ({
      fileName: (file as File & { relativePath?: string }).relativePath || file.name,
      fileSize: file.size,
      mimeType: file.type || "application/octet-stream",
      chunkSize,
      chunkCount: Math.max(1, Math.ceil(file.size / chunkSize)),
    })),
  };
  const sessionResponse = await fetch(`${API}/api/upload-session`, {
    method: "POST",
    headers: { "Content-Type": "application/x-zipdrop-standard-session+json" },
    body: JSON.stringify(payload),
    signal,
  });
  if (!sessionResponse.ok) throw await shareResponseError(sessionResponse, "send");
  const session = await sessionResponse.json() as { sessionId: string; uploadToken: string; files: Array<{ index: number; chunkCount: number }> };
  let uploadedBytes = 0;
  try {
    for (let fileIndex = 0; fileIndex < files.length; fileIndex++) {
      const file = files[fileIndex];
      const chunkCount = session.files[fileIndex]?.chunkCount ?? Math.max(1, Math.ceil(file.size / chunkSize));
      for (let chunkIndex = 0; chunkIndex < chunkCount; chunkIndex++) {
        signal?.throwIfAborted();
        const start = chunkIndex * chunkSize;
        const chunk = new Uint8Array(await file.slice(start, Math.min(file.size, start + chunkSize)).arrayBuffer());
        const response = await fetch(`${API}/api/upload-standard-chunk/${session.sessionId}/${fileIndex}/${chunkIndex}`, {
          method: "POST",
          body: chunk,
          headers: { "Content-Type": "application/octet-stream", "X-Upload-Token": session.uploadToken },
          signal,
        });
        if (!response.ok) throw await shareResponseError(response, "send");
        uploadedBytes += chunk.byteLength;
        onProgress?.(totalSize ? Math.round(uploadedBytes / totalSize * 100) : 100);
      }
    }
    const finalized = await fetch(`${API}/api/upload-finalize/${session.sessionId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Upload-Token": session.uploadToken },
      body: JSON.stringify({ transport: "standard" }),
      signal,
    });
    if (!finalized.ok) throw await shareResponseError(finalized, "send");
    return await finalized.json();
  } catch (error) {
    await abortUploadSession(session.sessionId, session.uploadToken);
    throw error;
  }
};

/* E2EE Text Share */

export interface EncryptedTextPayload {
  version: number;
  nonce: string;
  ciphertext: string;
  authTag: string;
  originalLength: number;
}

export interface E2EETextShareResult {
  message: string;
  code: string;
}

export const shareTextE2EE = async (
  encrypted: EncryptedTextPayload,
  code?: string
): Promise<E2EETextShareResult> => {
  const res = await fetch(`${API}/api/share-text-e2ee`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ encrypted, code }),
  });

  if (!res.ok) {
    throw await shareResponseError(res, "text");
  }

  trackEvent("text_shared_e2ee");
  trackEvent("code_generated");
  trackTextShared("sharing", encrypted.originalLength);
  trackCodeGenerated("text");

  return res.json();
};

export const downloadE2EECiphertext = async (code: string, index: number): Promise<Response> => {
  const res = await fetch(`${API}/api/download-e2ee/${code}/${index}`);

  if (!res.ok) {
    throw await shareResponseError(res, "receive");
  }

  trackEvent("file_download_e2ee");
  return res;
};

export interface E2EETextEnvelope {
  type: "encrypted-text";
  e2ee: true;
  encrypted: EncryptedTextPayload;
}

export const receiveTextE2EE = async (code: string): Promise<E2EETextEnvelope> => {
  const res = await fetch(`${API}/api/receive-text-e2ee/${code}`);

  if (!res.ok) {
    throw await shareResponseError(res, "receive");
  }

  trackEvent("text_received_e2ee");

  return res.json();
};

/* Share Text */

export const shareText = async (text: string) => {
  const res = await fetch(`${API}/api/share-text`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ text }),
  }).catch(() => { throw new Error(sharingErrorMessage(0, null, "text")); });

  if (!res.ok) {
    throw await shareResponseError(res, "text");
  }
  const data = await res.json().catch(() => null);
  if (!isShareCode(data?.code)) throw new Error(sharingErrorMessage(500, null, "text"));

  trackEvent("text_shared");
  trackEvent("code_generated");
  trackTextShared("sharing", text.length);
  trackCodeGenerated("share");

  return data;
};

/* Receive Files or Text */

export const receiveData = async (code: string) => {
  const res = await fetch(`${API}/api/receive/${code}`);

  if (!res.ok) {
    throw await shareResponseError(res, "receive");
  }

  trackEvent("code_entered");
  trackEvent("file_download");
  trackShareReceived("sharing", 1);

  return res.json();
};

/* Compression */

export interface CompressionResult {
  blob: Blob;
  filename: string;
  stats: {
    originalSize: number;
    compressedSize: number;
    bytesSaved: number;
    reductionPercent: number;
    method?: string;
    mode?: string;
    level?: string;
    warning?: string;
    qualityWarning?: string;
    fallbackUsed?: boolean;
    targetAchieved?: boolean;
    targetStatus?: "reached" | "reached_below_window" | "not_reached";
    targetBytes?: number;
    targetSizeBytes?: number;
    pageCount?: number;
    width?: number;
    height?: number;
    progressive?: boolean;
    quality?: string;
    attempts?: number;
    processingTimeMs?: number;
    tierUsed?: string;
    selectableTextPreserved?: boolean;
    signedPdf?: boolean;
    targetPriority?: boolean;
  };
}

export interface BulkCompressionResult {
  blob: Blob;
  filename: string;
  stats: {
    totalFiles: number;
    successful: number;
    failed: number;
    totalOriginalSize: number;
    totalCompressedSize: number;
    totalBytesSaved: number;
    totalReductionPercent: number;
  };
  results: {
    successful: Array<{
      originalName: string;
      outputName: string;
      format: string;
      originalSize: number;
      compressedSize: number;
      bytesSaved: number;
      reductionPercent: number;
      smaller: boolean;
    }>;
    failed: Array<{
      originalName: string;
      format: string;
      error: string;
      code?: string;
    }>;
  };
}

async function compressFile(
  endpoint: string,
  file: File,
  options: Record<string, string> = {},
  signal?: AbortSignal
): Promise<CompressionResult> {
  const startTime = Date.now();
  
  const toolInfo = getToolInfoFromEndpoint(endpoint);
  
  trackCompressionStarted(toolInfo.name, toolInfo.category, toolInfo.inputFormat, file.size);

  const formData = new FormData();
  formData.append("file", file);
  
  Object.entries(options).forEach(([key, value]) => {
    formData.append(key, value);
  });

  const res = await fetch(`${API}${endpoint}`, {
    method: "POST",
    body: formData,
    signal,
  });

  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    const durationMs = Date.now() - startTime;
    trackProcessingFailed(toolInfo.name, toolInfo.category, "server_error", errorData.error);
    throw new Error(errorData.error || `Compression failed: ${res.status}`);
  }

  const blob = await res.blob();
  
  const reportedOriginalSize = parseInt(res.headers.get("X-Original-Size") || "0");
  // The Blob is what will actually be downloaded.  Prefer its byte count to
  // any transport header so the result card cannot report a stale/mismatched size.
  const actualCompressedSize = blob.size;
  const stats = {
    originalSize: reportedOriginalSize,
    compressedSize: actualCompressedSize,
    bytesSaved: reportedOriginalSize - actualCompressedSize,
    reductionPercent: reportedOriginalSize > 0
      ? Number((((reportedOriginalSize - actualCompressedSize) / reportedOriginalSize) * 100).toFixed(2))
      : 0,
    pageCount: parseInt(res.headers.get("X-Page-Count") || "0") || undefined,
    width: parseInt(res.headers.get("X-Width") || "0") || undefined,
    height: parseInt(res.headers.get("X-Height") || "0") || undefined,
    level: res.headers.get("X-Compression-Level") || undefined,
    mode: res.headers.get("X-Compression-Mode") || undefined,
    quality: res.headers.get("X-Quality") || undefined,
    progressive: res.headers.get("X-Progressive") === "true" || undefined,
    method: res.headers.get("X-Compression-Method") || undefined,
    warning: (() => {
      const encoded = res.headers.get("X-Warning-Base64");
      if (encoded && typeof window !== "undefined") {
        try {
          return decodeURIComponent(Array.from(atob(encoded), (char) =>
            `%${char.charCodeAt(0).toString(16).padStart(2, "0")}`
          ).join(""));
        } catch { /* use the safe ASCII fallback */ }
      }
      return res.headers.get("X-Warning") || undefined;
    })(),
    qualityWarning: (() => {
      const encoded = res.headers.get("X-Quality-Warning-Base64");
      if (encoded && typeof window !== "undefined") {
        try {
          return decodeURIComponent(Array.from(atob(encoded), (char) =>
            `%${char.charCodeAt(0).toString(16).padStart(2, "0")}`
          ).join(""));
        } catch { /* use the safe ASCII fallback */ }
      }
      return res.headers.get("X-Quality-Warning") || undefined;
    })(),
    targetAchieved: res.headers.get("X-Target-Achieved") === "true",
    targetStatus: res.headers.get("X-Target-Status") as "reached" | "reached_below_window" | "not_reached" | undefined,
    targetBytes: parseInt(res.headers.get("X-Target-Size-Bytes") || "0") || undefined,
    targetSizeBytes: parseInt(res.headers.get("X-Target-Size-Bytes") || "0") || undefined,
    attempts: parseInt(res.headers.get("X-Attempts") || "0") || undefined,
    processingTimeMs: parseInt(res.headers.get("X-Processing-Time-Ms") || "0") || undefined,
    tierUsed: res.headers.get("X-Compression-Tier") || undefined,
    selectableTextPreserved: res.headers.has("X-Selectable-Text-Preserved")
      ? res.headers.get("X-Selectable-Text-Preserved") === "true" : undefined,
    signedPdf: res.headers.has("X-PDF-Signed")
      ? res.headers.get("X-PDF-Signed") === "true" : undefined,
    targetPriority: res.headers.get("X-Target-Priority") === "true",
  };

  const durationMs = Date.now() - startTime;
  trackCompressionCompleted(
    toolInfo.name,
    toolInfo.category,
    toolInfo.inputFormat,
    stats.originalSize,
    stats.compressedSize,
    stats.reductionPercent,
    durationMs,
    stats.targetAchieved
  );

  const contentDisposition = res.headers.get("Content-Disposition");
  let filename = file.name.replace(/\.[^.]+$/, `_compressed.${file.name.split('.').pop()}`);
  if (contentDisposition) {
    const match = contentDisposition.match(/filename="?([^"]+)"?/);
    if (match) filename = match[1];
  }

  return { blob, filename, stats };
}

function getToolInfoFromEndpoint(endpoint: string): { name: string; category: string; inputFormat: string } {
  const endpointMap: Record<string, { name: string; category: string; inputFormat: string }> = {
    "/compress/pdf": { name: "Compress PDF", category: "compression", inputFormat: "pdf" },
    "/compress/jpg": { name: "Compress JPG", category: "compression", inputFormat: "jpg" },
    "/compress/png": { name: "Compress PNG", category: "compression", inputFormat: "png" },
    "/compress/webp": { name: "Compress WEBP", category: "compression", inputFormat: "webp" },
    "/compress/images/bulk": { name: "Bulk Image Compressor", category: "compression", inputFormat: "mixed" },
  };
  return endpointMap[endpoint] ?? { name: "Unknown Tool", category: "unknown", inputFormat: "unknown" };
}

export const compressPdf = async (
  file: File,
  options: { level?: "low" | "medium" | "high"; signal?: AbortSignal } = {}
): Promise<CompressionResult> => {
  return compressFile("/compress/pdf", file, {
    mode: "quality",
    level: options.level || "medium",
  }, options.signal);
};

export const compressJpg = async (
  file: File,
  options: { quality?: string | number; progressive?: boolean } = {}
): Promise<CompressionResult> => {
  return compressFile("/compress/jpg", file, {
    quality: options.quality?.toString() || "balanced",
    progressive: options.progressive?.toString() || "true",
  });
};

export const compressPng = async (
  file: File,
  options: { mode?: "lossless" | "optimized"; useOxipng?: boolean } = {}
): Promise<CompressionResult> => {
  return compressFile("/compress/png", file, {
    mode: options.mode || "lossless",
    useOxipng: options.useOxipng?.toString() || "true",
  });
};

export const compressWebp = async (
  file: File,
  options: { mode?: "lossy" | "lossless"; quality?: string | number; allowAnimated?: boolean } = {}
): Promise<CompressionResult> => {
  return compressFile("/compress/webp", file, {
    mode: options.mode || "lossy",
    quality: options.quality?.toString() || "balanced",
    allowAnimated: options.allowAnimated?.toString() || "false",
  });
};

export interface TargetCompressionResult extends CompressionResult {
  stats: CompressionResult["stats"] & {
    targetBytes: number;
    targetAchieved: boolean;
  };
}

function selectTargetResult(
  candidates: CompressionResult[],
  targetBytes: number
): TargetCompressionResult {
  const original = candidates.find((candidate) => candidate.stats.bytesSaved <= 0);
  const usable = candidates
    .filter((candidate) => candidate.stats.compressedSize > 0)
    .sort((a, b) => a.stats.compressedSize - b.stats.compressedSize);

  const best = usable[0] ?? original;
  if (!best) {
    throw new Error("No compression result was produced");
  }

  const withinTarget = best.stats.compressedSize <= targetBytes;
  const chosen = withinTarget
    ? best
    : (original ?? best);

  return {
    ...chosen,
    stats: {
      ...chosen.stats,
      targetBytes,
      targetAchieved: chosen.stats.compressedSize <= targetBytes,
    },
  };
}

function targetBytesFromKb(targetKb: number): number {
  // Decimal units: 1 KB = 1,000 bytes
  if (!Number.isFinite(targetKb) || targetKb <= 0) {
    throw new Error("Enter a valid target size in KB");
  }
  return Math.round(targetKb * 1000);
}

export const compressPdfToTarget = async (
  file: File,
  targetKb: number,
  options: {
    allowGrayscale?: boolean;
    allowExtreme?: boolean;
    targetPriority?: boolean;
    signal?: AbortSignal;
  } = {}
): Promise<TargetCompressionResult> => {
  const targetBytes = targetBytesFromKb(targetKb);
  if (file.size <= targetBytes) {
    return {
      blob: file,
      filename: file.name,
      stats: {
        originalSize: file.size,
        compressedSize: file.size,
        bytesSaved: 0,
        reductionPercent: 0,
        mode: "target",
        targetBytes,
        targetSizeBytes: targetBytes,
        targetAchieved: true,
        targetStatus: file.size >= Math.max(0, targetBytes - 20000) ? "reached" : "reached_below_window",
        qualityWarning: "Your PDF already meets the selected target size.",
      },
    };
  }

  const result = await compressFile("/compress/pdf", file, {
    mode: "target",
    targetKb: String(targetKb),
    allowGrayscale: options.allowGrayscale === true ? "true" : "false",
    allowExtreme: options.allowExtreme === true ? "true" : "false",
    targetPriority: options.targetPriority === true ? "true" : "false",
  }, options.signal);
  return {
    ...result,
    stats: {
      ...result.stats,
      targetBytes,
      targetSizeBytes: targetBytes,
      targetAchieved: result.stats.compressedSize <= targetBytes,
      targetStatus: result.blob.size > targetBytes ? "not_reached"
        : result.blob.size < Math.max(0, targetBytes - 20000) ? "reached_below_window" : "reached",
    },
  };
};

export const compressImageToTarget = async (
  file: File,
  targetKb: number,
  format: "jpg" | "png" | "webp"
): Promise<TargetCompressionResult> => {
  const targetBytes = targetBytesFromKb(targetKb);
  if (file.size <= targetBytes) {
    return {
      blob: file,
      filename: file.name,
      stats: {
        originalSize: file.size,
        compressedSize: file.size,
        bytesSaved: 0,
        reductionPercent: 0,
        targetBytes,
        targetAchieved: true,
      },
    };
  }

  const candidates: CompressionResult[] = [];
  if (format === "jpg") {
    for (const quality of [25, 40, 55, 70, 85]) {
      try {
        candidates.push(await compressJpg(file, { quality, progressive: true }));
      } catch {
        // Continue with the next quality setting.
      }
    }
  } else if (format === "webp") {
    for (const quality of [25, 40, 55, 70, 85]) {
      try {
        candidates.push(await compressWebp(file, { mode: "lossy", quality }));
      } catch {
        // Continue with the next quality setting.
      }
    }
  } else {
    for (const mode of ["optimized", "lossless"] as const) {
      try {
        candidates.push(await compressPng(file, { mode, useOxipng: true }));
      } catch {
        // Continue with the next mode.
      }
    }
  }

  return selectTargetResult(candidates, targetBytes);
};

export const compressBulkImages = async (
  files: File[],
  options: { quality?: string | number; mode?: "lossless" | "optimized" | "lossy" | "balanced"; progressive?: boolean; useOxipng?: boolean; allowAnimated?: boolean } = {}
): Promise<BulkCompressionResult> => {
  const formData = new FormData();
  
  files.forEach(file => {
    formData.append("files", file);
  });
  
  Object.entries(options).forEach(([key, value]) => {
    formData.append(key, value.toString());
  });

  const res = await fetch(`${API}/compress/images/bulk`, {
    method: "POST",
    body: formData,
  });

  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.error || `Bulk compression failed: ${res.status}`);
  }

  const blob = await res.blob();
  
  // Extract stats from headers
  const stats = {
    totalFiles: parseInt(res.headers.get("X-Total-Files") || "0"),
    successful: parseInt(res.headers.get("X-Successful") || "0"),
    failed: parseInt(res.headers.get("X-Failed") || "0"),
    totalOriginalSize: parseInt(res.headers.get("X-Total-Original-Size") || "0"),
    totalCompressedSize: parseInt(res.headers.get("X-Total-Compressed-Size") || "0"),
    totalBytesSaved: parseInt(res.headers.get("X-Total-Bytes-Saved") || "0"),
    totalReductionPercent: parseFloat(res.headers.get("X-Total-Reduction-Percent") || "0"),
  };

  const contentDisposition = res.headers.get("Content-Disposition");
  let filename = "compressed_images.zip";
  if (contentDisposition) {
    const match = contentDisposition.match(/filename="?([^"]+)"?/);
    if (match) filename = match[1];
  }

  // For bulk, we can't easily get individual file results from headers
  // The ZIP contains the files; individual stats would need a separate endpoint
  // For now, return what we have from headers
  return { 
    blob, 
    filename, 
    stats,
    results: { successful: [], failed: [] } // Would need separate API for details
  };
};

/* Health Checks */

export const checkCompressionHealth = async () => {
  const res = await fetch(`${API}/health/compression`);
  return res.json();
};

export const checkPdfCompressionHealth = async () => {
  const res = await fetch(`${API}/health/compression`);
  return res.json();
};

/* Background Removal */

export interface BackgroundRemovalResult {
  blob: Blob;
  filename: string;
  stats: {
    originalWidth: number | undefined;
    originalHeight: number | undefined;
    modelUsed: string;
    processingMode: string;
  };
}

export const removeBackground = async (
  file: File,
  options: Record<string, string> = {}
): Promise<BackgroundRemovalResult> => {
  const startTime = Date.now();

  trackToolOpen("Background Remover", "image-tools");
  trackFileSelected("Background Remover", "image-tools", "image", file.size);
  trackUploadStarted("Background Remover", "image-tools", 1, file.size);

  const formData = new FormData();
  formData.append("file", file);
  
  formData.append("mode", options.mode || "auto");

  const res = await fetch(`${API}/image-tools/remove-background`, {
    method: "POST",
    body: formData,
  });

  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    const durationMs = Date.now() - startTime;
    trackProcessingFailed("Background Remover", "image-tools", "server_error", errorData.error);
    trackUploadCompleted("Background Remover", "image-tools", 1, durationMs);
    throw new Error(errorData.error || `Background removal failed: ${res.status}`);
  }

  const blob = await res.blob();
  
  const stats = {
    originalWidth: parseInt(res.headers.get("X-Original-Width") || "0") || undefined,
    originalHeight: parseInt(res.headers.get("X-Original-Height") || "0") || undefined,
    modelUsed: res.headers.get("X-Model-Used") || "auto",
    processingMode: res.headers.get("X-Processing-Mode") || "auto",
  };

  const durationMs = Date.now() - startTime;
  trackUploadCompleted("Background Remover", "image-tools", 1, durationMs);
  trackConversionCompleted("Background Remover", "image-tools", "image", "png", blob.size, durationMs);
  trackBackgroundRemovalCompleted(
    stats.originalWidth ?? 0,
    stats.originalHeight ?? 0,
    blob.size,
    durationMs
  );
  trackFileDownloaded("Background Remover", "image-tools", "png", blob.size);

  const contentDisposition = res.headers.get("Content-Disposition");
  let filename = file.name.replace(/\.[^.]+$/, "_nobg.png");
  if (contentDisposition) {
    const match = contentDisposition.match(/filename="?([^"]+)"?/);
    if (match) filename = match[1];
  }

  return { blob, filename, stats };
};

export const checkBackgroundRemoverHealth = async () => {
  const res = await fetch(`${API}/health/background-remover`);
  return res.json();
};

/* Merge PDF */

async function readPdfPageCount(blob: Blob): Promise<number> {
  const bytes = await blob.arrayBuffer();
  const { PDFDocument } = await import("pdf-lib");
  const document = await PDFDocument.load(bytes);
  return document.getPageCount();
}

async function validateGeneratedBlob(
  blob: Blob,
  format: "pdf" | "zip"
): Promise<number | undefined> {
  if (blob.size === 0) {
    throw new Error("The generated file is empty. Please try again.");
  }

  const header = new TextDecoder().decode(
    new Uint8Array(await blob.slice(0, 8).arrayBuffer())
  );
  if (format === "pdf") {
    if (!header.startsWith("%PDF-")) {
      throw new Error("The generated PDF is invalid. Please try again.");
    }
    return readPdfPageCount(blob);
  }

  if (!header.startsWith("PK")) {
    throw new Error("The generated ZIP archive is invalid. Please try again.");
  }
  const { default: JSZip } = await import("jszip");
  const archive = await JSZip.loadAsync(blob);
  const fileCount = Object.values(archive.files).filter((entry) => !entry.dir).length;
  if (fileCount === 0) {
    throw new Error("The generated ZIP archive contains no files. Please try again.");
  }
  return fileCount;
}

export interface MergeResult {
  blob: Blob;
  filename: string;
  stats: {
    inputFiles: number;
    pageCount: number;
    originalTotalSize: number;
    outputSize: number;
  };
}

export const mergePdf = async (
  files: File[]
): Promise<MergeResult> => {
  const startTime = Date.now();
  const totalSize = files.reduce((sum, f) => sum + f.size, 0);

  trackToolOpen("Merge PDF", "pdf-tools");
  trackFileSelected("Merge PDF", "pdf-tools", "pdf", totalSize);
  trackUploadStarted("Merge PDF", "pdf-tools", files.length, totalSize);

  const formData = new FormData();

  files.forEach((file) => formData.append("files", file));

  const res = await fetch(`${API}/pdf/merge`, {
    method: "POST",
    body: formData,
  });

  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    const durationMs = Date.now() - startTime;
    trackProcessingFailed("Merge PDF", "pdf-tools", "server_error", errorData.error);
    trackUploadCompleted("Merge PDF", "pdf-tools", files.length, durationMs);
    throw new Error(errorData.error || `Merge failed: ${res.status}`);
  }

  const blob = await res.blob();
  const outputPageCount = await validateGeneratedBlob(blob, "pdf") as number;

  const stats = {
    inputFiles: files.length,
    pageCount: outputPageCount,
    originalTotalSize: totalSize,
    outputSize: blob.size,
  };

  const durationMs = Date.now() - startTime;
  trackUploadCompleted("Merge PDF", "pdf-tools", files.length, durationMs);
  trackConversionCompleted("Merge PDF", "pdf-tools", "pdf", "pdf", blob.size, durationMs);
  trackFileDownloaded("Merge PDF", "pdf-tools", "pdf", blob.size);

  const contentDisposition = res.headers.get("Content-Disposition");
  let filename = "merged.pdf";
  if (contentDisposition) {
    const match = contentDisposition.match(/filename="?([^"]+)"?/);
    if (match) filename = match[1];
  }

  return { blob, filename, stats };
};

/* Split PDF */

export interface SplitOutput {
  filename: string;
  pages: string;
  pageCount: number;
}

export interface SplitResult {
  blob: Blob;
  filename: string;
  stats: {
    inputPages: number;
    outputFiles: number;
    mode: string;
    originalTotalSize: number;
    outputSize: number;
    totalOutputSize: number;
  };
  outputs: SplitOutput[];
}

export const splitPdf = async (
  file: File,
  config: {
    mode: "ranges" | "every_n" | "every_page";
    ranges?: Array<{ start: number; end: number }>;
    everyN?: number;
  }
): Promise<SplitResult> => {
  const startTime = Date.now();

  trackToolOpen("Split PDF", "pdf-tools");
  trackFileSelected("Split PDF", "pdf-tools", "pdf", file.size);
  trackUploadStarted("Split PDF", "pdf-tools", 1, file.size);

  const formData = new FormData();
  formData.append("file", file);
  formData.append("splitConfig", JSON.stringify(config));

  const res = await fetch(`${API}/pdf/split`, {
    method: "POST",
    body: formData,
  });

  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    const durationMs = Date.now() - startTime;
    trackProcessingFailed("Split PDF", "pdf-tools", "server_error", errorData.error);
    trackUploadCompleted("Split PDF", "pdf-tools", 1, durationMs);
    throw new Error(errorData.error || `Split failed: ${res.status}`);
  }

  const blob = await res.blob();
  const zipFileCount = await validateGeneratedBlob(blob, "zip");

  let outputs: SplitOutput[] = [];
  const outputsHeader = res.headers.get("X-Split-Outputs");
  if (outputsHeader) {
    try {
      outputs = JSON.parse(outputsHeader);
    } catch {
      outputs = [];
    }
  }
  const inputPages = await readPdfPageCount(file);

  const stats = {
    inputPages,
    outputFiles: zipFileCount || outputs.length,
    mode: res.headers.get("X-Split-Mode") || "",
    originalTotalSize: file.size,
    outputSize: blob.size,
    totalOutputSize: parseInt(res.headers.get("X-Total-Output-Size") || "0") || blob.size,
  };

  const durationMs = Date.now() - startTime;
  trackUploadCompleted("Split PDF", "pdf-tools", 1, durationMs);
  trackConversionCompleted("Split PDF", "pdf-tools", "pdf", "pdf", blob.size, durationMs);
  trackFileDownloaded("Split PDF", "pdf-tools", "zip", blob.size);

  const contentDisposition = res.headers.get("Content-Disposition");
  let filename = "split.zip";
  if (contentDisposition) {
    const match = contentDisposition.match(/filename="?([^"]+)"?/);
    if (match) filename = match[1];
  }

  return { blob, filename, stats, outputs };
};

/* Organize PDF Pages */

export interface OrganizePage {
  originalPage: number;
  rotation: number;
}

export interface OrganizeResult {
  blob: Blob;
  filename: string;
  stats: {
    inputPages: number;
    pageCount: number;
    deletedPages: number;
    rotatedPages: number;
    originalTotalSize: number;
    outputSize: number;
  };
}

export const organizePdf = async (
  file: File,
  pages: OrganizePage[]
): Promise<OrganizeResult> => {
  const startTime = Date.now();

  trackToolOpen("Organize PDF", "pdf-tools");
  trackFileSelected("Organize PDF", "pdf-tools", "pdf", file.size);
  trackUploadStarted("Organize PDF", "pdf-tools", 1, file.size);

  const formData = new FormData();
  formData.append("file", file);
  formData.append("organizeConfig", JSON.stringify({ pages }));

  const res = await fetch(`${API}/pdf/organize`, {
    method: "POST",
    body: formData,
  });

  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    const durationMs = Date.now() - startTime;
    trackProcessingFailed("Organize PDF", "pdf-tools", "server_error", errorData.error);
    trackUploadCompleted("Organize PDF", "pdf-tools", 1, durationMs);
    throw new Error(errorData.error || `PDF organization failed: ${res.status}`);
  }

  const blob = await res.blob();
  const outputPages = await validateGeneratedBlob(blob, "pdf") as number;
  const inputPages = await readPdfPageCount(file);

  const stats = {
    inputPages,
    pageCount: outputPages,
    deletedPages: parseInt(res.headers.get("X-Organize-Deleted-Pages") || "0"),
    rotatedPages: parseInt(res.headers.get("X-Organize-Rotated-Pages") || "0"),
    originalTotalSize: file.size,
    outputSize: blob.size,
  };

  const durationMs = Date.now() - startTime;
  trackUploadCompleted("Organize PDF", "pdf-tools", 1, durationMs);
  trackConversionCompleted("Organize PDF", "pdf-tools", "pdf", "pdf", blob.size, durationMs);
  trackFileDownloaded("Organize PDF", "pdf-tools", "pdf", blob.size);

  const contentDisposition = res.headers.get("Content-Disposition");
  let filename = "organized.pdf";
  if (contentDisposition) {
    const match = contentDisposition.match(/filename="?([^"]+)"?/);
    if (match) filename = match[1];
  }

  return { blob, filename, stats };
};
