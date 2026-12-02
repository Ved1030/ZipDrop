"use client";

import CompressImageTool from "@/components/compression/CompressImageTool";

export default function CompressImageTo100KbPage() {
  return <CompressImageTool defaultTargetKb={100} toolId="compress-image-to-100kb" />;
}