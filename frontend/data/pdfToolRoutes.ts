export const PDF_TOOL_PATHS = ["/pdf/merge","/pdf/split","/pdf/organize","/pdf/protect","/pdf/unlock","/pdf-tools/delete-pages","/pdf-tools/extract","/pdf-tools/rotate","/pdf-tools/page-numbers","/pdf-tools/watermark","/pdf-tools/edit"] as const;
export function isPdfToolPath(path: string): boolean { return (PDF_TOOL_PATHS as readonly string[]).includes(path); }

