"use client";

import CompressImageTool from "@/components/compression/CompressImageTool";

export default function CompressImageTo200KbPage() {
  return <CompressImageTool defaultTargetKb={200} toolId="compress-image-to-200kb" />;
}