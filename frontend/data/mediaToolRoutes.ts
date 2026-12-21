export const MEDIA_TOOL_PATHS = ["/compression/pdf","/compression/compress-image","/compression/jpg","/compression/png","/compression/webp","/compression/create-zip","/compression/extract-zip","/image-tools/teeth-whitening","/image-tools/add-text","/image-tools/editor","/image-tools/crop","/image-tools/resize","/image-tools/background-remover"] as const;
export function isMediaToolPath(path: string): boolean { return (MEDIA_TOOL_PATHS as readonly string[]).includes(path); }

