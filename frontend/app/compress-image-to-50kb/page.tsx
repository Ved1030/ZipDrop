"use client";

import CompressImageTool from "@/components/compression/CompressImageTool";

export default function CompressImageTo50KbPage() {
  return <CompressImageTool defaultTargetKb={50} toolId="compress-image-to-50kb" />;
}