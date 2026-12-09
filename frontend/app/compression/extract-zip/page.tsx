import type { Metadata } from "next";
import ExtractZipTool from "@/components/compression/ExtractZipTool";
import { toolMetadata } from "@/lib/seo";

export const metadata: Metadata = toolMetadata({
  title: "Extract ZIP Online – Unzip Files and Folders | ZipDrop",
  description: "Open a ZIP archive in your browser, select files to extract and preserve folder structure. ZipDrop checks archives for unsafe paths and ZIP bombs.",
  path: "/compression/extract-zip",
  keywords: ["extract zip online", "unzip files", "open zip archive", "zip extractor"],
});

export default function ExtractZipPage() {
  return <ExtractZipTool />;
}
