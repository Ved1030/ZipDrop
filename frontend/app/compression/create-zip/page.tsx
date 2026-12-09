import type { Metadata } from "next";
import CreateZipTool from "@/components/compression/CreateZipTool";
import { toolMetadata } from "@/lib/seo";

export const metadata: Metadata = toolMetadata({
  title: "Create ZIP Online – Combine Files and Folders | ZipDrop",
  description: "Create a ZIP archive from multiple files or folders in your browser. Preserve folder paths, choose compression level and download securely with ZipDrop.",
  path: "/compression/create-zip",
  keywords: ["create zip online", "zip files and folders", "make zip archive", "compress files locally"],
});

export default function CreateZipPage() {
  return <CreateZipTool />;
}
