"use client";

import { sanitizeAnalyticsParams } from "@/lib/analytics";

type EventParams = Record<string, string | number | boolean | undefined>;

const EVENT_NAMES = {
  TOOL_OPEN: "tool_open",
  FILE_SELECTED: "file_selected",
  UPLOAD_STARTED: "upload_started",
  UPLOAD_COMPLETED: "upload_completed",
  CONVERSION_STARTED: "conversion_started",
  CONVERSION_COMPLETED: "conversion_completed",
  COMPRESSION_STARTED: "compression_started",
  COMPRESSION_COMPLETED: "compression_completed",
  PROCESSING_FAILED: "processing_failed",
  FILE_DOWNLOADED: "file_downloaded",
  FILE_SHARED: "file_shared",
  TEXT_SHARED: "text_shared",
  SHARE_RECEIVED: "share_received",
  EDITOR_OPENED: "editor_opened",
  BACKGROUND_REMOVAL_COMPLETED: "background_removal_completed",
  RELATED_TOOL_CLICKED: "related_tool_clicked",
  PAGE_NOT_FOUND: "page_not_found",
  CODE_GENERATED: "code_generated",
  FILE_UPLOAD: "file_upload",
  FILE_DOWNLOAD: "file_download",
  TEXT_SHARED_E2EE: "text_shared_e2ee",
  FILE_DOWNLOAD_E2EE: "file_download_e2ee",
  UPLOAD_SESSION_CREATED: "upload_session_created",
  CHUNK_UPLOADED: "chunk_uploaded",
  UPLOAD_FINALIZED: "upload_finalized",
} as const;

type EventName = typeof EVENT_NAMES[keyof typeof EVENT_NAMES];

function getGtag(): ((...args: unknown[]) => void) | undefined {
  if (typeof window === "undefined") return undefined;
  if (window.location.hostname.toLowerCase() !== "www.getzipdrop.com") return undefined;
  return (window as unknown as { gtag?: (...args: unknown[]) => void }).gtag;
}

function getDataLayer(): unknown[] {
  if (typeof window === "undefined") return [];
  return (window as unknown as { dataLayer?: unknown[] }).dataLayer ?? [];
}

export function trackEvent(eventName: EventName, params: EventParams = {}): void {
  const gtag = getGtag();
  if (!gtag) return;

  const sanitizedParams = sanitizeParams(params);
  if (window.localStorage.getItem("zd_internal") === "1") {
    sanitizedParams.traffic_type = "internal";
  }
  gtag("event", eventName, sanitizedParams);
  getDataLayer().push({ event: eventName, ...sanitizedParams });
}

function sanitizeParams(params: EventParams): EventParams {
  const sensitiveKeys = [
    "filename",
    "file_name",
    "fileUrl",
    "file_url",
    "code",
    "shareCode",
    "share_code",
    "text",
    "content",
    "encrypted",
    "ciphertext",
    "secret",
    "key",
    "password",
    "token",
    "email",
    "name",
    "personal",
  ];

  const sanitized: EventParams = {};
  for (const [key, value] of Object.entries(params)) {
    const lowerKey = key.toLowerCase();
    // Public registry labels identify tool metrics; they are not user filenames.
    if (lowerKey !== "tool_name" && sensitiveKeys.some((s) => lowerKey.includes(s.toLowerCase()))) {
      continue;
    }
    sanitized[key] = value;
  }
  return sanitizeAnalyticsParams(sanitized);
}

export function getFileSizeBucket(bytes: number): string {
  if (bytes < 1024) return "<1KB";
  if (bytes < 1024 * 1024) return "1KB-1MB";
  if (bytes < 10 * 1024 * 1024) return "1MB-10MB";
  if (bytes < 50 * 1024 * 1024) return "10MB-50MB";
  if (bytes < 100 * 1024 * 1024) return "50MB-100MB";
  return "100MB+";
}

export function trackToolOpen(toolName: string, toolCategory: string): void {
  trackEvent(EVENT_NAMES.TOOL_OPEN, { tool_name: toolName, tool_category: toolCategory });
}

export function trackFileSelected(
  toolName: string,
  toolCategory: string,
  inputFormat: string,
  fileSize: number
): void {
  trackEvent(EVENT_NAMES.FILE_SELECTED, {
    tool_name: toolName,
    tool_category: toolCategory,
    input_format: inputFormat,
    file_size_bucket: getFileSizeBucket(fileSize),
  });
}

export function trackUploadStarted(
  toolName: string,
  toolCategory: string,
  fileCount: number,
  totalSize: number
): void {
  trackEvent(EVENT_NAMES.UPLOAD_STARTED, {
    tool_name: toolName,
    tool_category: toolCategory,
    file_count: fileCount,
    total_size_bucket: getFileSizeBucket(totalSize),
  });
}

export function trackUploadCompleted(
  toolName: string,
  toolCategory: string,
  fileCount: number,
  durationMs: number
): void {
  trackEvent(EVENT_NAMES.UPLOAD_COMPLETED, {
    tool_name: toolName,
    tool_category: toolCategory,
    file_count: fileCount,
    processing_duration_ms: durationMs,
  });
}

export function trackConversionStarted(
  toolName: string,
  toolCategory: string,
  inputFormat: string,
  outputFormat: string
): void {
  trackEvent(EVENT_NAMES.CONVERSION_STARTED, {
    tool_name: toolName,
    tool_category: toolCategory,
    input_format: inputFormat,
    output_format: outputFormat,
  });
}

export function trackConversionCompleted(
  toolName: string,
  toolCategory: string,
  inputFormat: string,
  outputFormat: string,
  fileSize: number,
  durationMs: number
): void {
  trackEvent(EVENT_NAMES.CONVERSION_COMPLETED, {
    tool_name: toolName,
    tool_category: toolCategory,
    input_format: inputFormat,
    output_format: outputFormat,
    file_size_bucket: getFileSizeBucket(fileSize),
    processing_duration_ms: durationMs,
  });
}

export function trackCompressionStarted(
  toolName: string,
  toolCategory: string,
  inputFormat: string,
  originalSize: number
): void {
  trackEvent(EVENT_NAMES.COMPRESSION_STARTED, {
    tool_name: toolName,
    tool_category: toolCategory,
    input_format: inputFormat,
    file_size_bucket: getFileSizeBucket(originalSize),
  });
}

export function trackCompressionCompleted(
  toolName: string,
  toolCategory: string,
  inputFormat: string,
  originalSize: number,
  compressedSize: number,
  reductionPercent: number,
  durationMs: number,
  targetAchieved?: boolean
): void {
  trackEvent(EVENT_NAMES.COMPRESSION_COMPLETED, {
    tool_name: toolName,
    tool_category: toolCategory,
    input_format: inputFormat,
    original_size_bucket: getFileSizeBucket(originalSize),
    compressed_size_bucket: getFileSizeBucket(compressedSize),
    reduction_percent: Math.round(reductionPercent),
    processing_duration_ms: durationMs,
    target_achieved: targetAchieved ?? false,
  });
}

export function trackProcessingFailed(
  toolName: string,
  toolCategory: string,
  errorCategory: string,
  errorMessage?: string
): void {
  trackEvent(EVENT_NAMES.PROCESSING_FAILED, {
    tool_name: toolName,
    tool_category: toolCategory,
    error_category: errorCategory,
    error_message: errorMessage?.slice(0, 100),
  });
}

export function trackFileDownloaded(
  toolName: string,
  toolCategory: string,
  outputFormat: string,
  fileSize: number
): void {
  trackEvent(EVENT_NAMES.FILE_DOWNLOADED, {
    tool_name: toolName,
    tool_category: toolCategory,
    output_format: outputFormat,
    file_size_bucket: getFileSizeBucket(fileSize),
  });
}

export function trackFileShared(
  toolName: string,
  toolCategory: string,
  fileCount: number,
  totalSize: number
): void {
  trackEvent(EVENT_NAMES.FILE_SHARED, {
    tool_name: toolName,
    tool_category: toolCategory,
    file_count: fileCount,
    total_size_bucket: getFileSizeBucket(totalSize),
  });
}

export function trackTextShared(toolCategory: string, textLength: number): void {
  trackEvent(EVENT_NAMES.TEXT_SHARED, {
    tool_category: toolCategory,
    text_length_bucket: textLength < 100 ? "<100" : textLength < 1000 ? "100-1K" : "1K+",
  });
}

export function trackShareReceived(toolCategory: string, fileCount: number): void {
  trackEvent(EVENT_NAMES.SHARE_RECEIVED, {
    tool_category: toolCategory,
    file_count: fileCount,
  });
}

export function trackEditorOpened(fileFormat: string, fileSize: number): void {
  trackEvent(EVENT_NAMES.EDITOR_OPENED, {
    input_format: fileFormat,
    file_size_bucket: getFileSizeBucket(fileSize),
  });
}

export function trackBackgroundRemovalCompleted(
  originalWidth: number,
  originalHeight: number,
  fileSize: number,
  durationMs: number
): void {
  trackEvent(EVENT_NAMES.BACKGROUND_REMOVAL_COMPLETED, {
    original_dimensions: `${originalWidth}x${originalHeight}`,
    file_size_bucket: getFileSizeBucket(fileSize),
    processing_duration_ms: durationMs,
  });
}

export function trackRelatedToolClicked(
  fromTool: string,
  fromCategory: string,
  toTool: string,
  toCategory: string
): void {
  trackEvent(EVENT_NAMES.RELATED_TOOL_CLICKED, {
    from_tool: fromTool,
    from_category: fromCategory,
    to_tool: toTool,
    to_category: toCategory,
  });
}

export function trackPageNotFound(path: string, referrer: string): void {
  trackEvent(EVENT_NAMES.PAGE_NOT_FOUND, {
    page_path: path,
    page_referrer: referrer === "(direct)" ? "direct" : "external",
  });
}

export function trackCodeGenerated(context: "share" | "e2ee" | "text"): void {
  trackEvent(EVENT_NAMES.CODE_GENERATED, { context });
}

export function trackFileUploadE2EE(fileCount: number, totalSize: number): void {
  trackEvent(EVENT_NAMES.FILE_UPLOAD, {
    file_count: fileCount,
    total_size_bucket: getFileSizeBucket(totalSize),
    encryption: "e2ee",
  });
}

export function trackFileDownloadE2EE(fileSize: number): void {
  trackEvent(EVENT_NAMES.FILE_DOWNLOAD_E2EE, {
    file_size_bucket: getFileSizeBucket(fileSize),
  });
}

export function trackUploadSessionCreated(fileSize: number): void {
  trackEvent(EVENT_NAMES.UPLOAD_SESSION_CREATED, {
    file_size_bucket: getFileSizeBucket(fileSize),
  });
}

export function trackChunkUploaded(chunkIndex: number, chunkSize: number): void {
  trackEvent(EVENT_NAMES.CHUNK_UPLOADED, {
    chunk_index: chunkIndex,
    chunk_size_bucket: getFileSizeBucket(chunkSize),
  });
}

export function trackUploadFinalized(fileCount: number, totalSize: number): void {
  trackEvent(EVENT_NAMES.UPLOAD_FINALIZED, {
    file_count: fileCount,
    total_size_bucket: getFileSizeBucket(totalSize),
  });
}
