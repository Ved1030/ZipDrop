declare module "mammoth" {
  interface MammothResult {
    value: string;
    messages: Array<{ type: string; message: string }>;
  }
  type ImageConverter = ReturnType<typeof images.imgElement>;
  export function convertToHtml(
    input: { buffer: Buffer },
    options?: { convertImage?: ImageConverter }
  ): Promise<MammothResult>;
  export namespace images {
    function imgElement(
      converter: (image: {
        contentType: string;
        read: (encoding: string) => Promise<string>;
      }) => Promise<{ src: string }>
    ): (image: unknown) => Promise<unknown>;
  }
}

declare module "jspdf" {
  interface jsPDF {
    internal: {
      pageSize: {
        getWidth: () => number;
        getHeight: () => number;
      };
    };
    addImage: (
      imageData: string,
      format: string,
      x: number,
      y: number,
      width: number,
      height: number
    ) => void;
    addPage: () => void;
    save: (filename: string) => void;
  }
  export default function jsPDF(orientation?: string, unit?: string, format?: string): jsPDF;
}

declare module "html-docx-js" {
  export function asBlob(html: string, options?: { orientation?: string; margins?: Record<string, number> }): Blob;
}

declare module "file-saver" {
  export function saveAs(data: Blob, filename: string): void;
}

declare global {
  interface Window {
    hljs?: typeof import("highlight.js").default;
    zdDropStore?: Map<string, string>;
    zd_addRemoteSnapshot?: (content: string, author: string) => void;
    gtag: (...args: unknown[]) => void;
  }
}

export {};
