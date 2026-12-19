import CompressPdfTool from "@/components/compression/CompressPdfTool";
import { MEDIA_TOOL_CONTENT } from "@/data/mediaToolContent";

export default function Page() {
 const c = MEDIA_TOOL_CONTENT["/compression/pdf"];
 return <CompressPdfTool toolId="compress-pdf" workspaceCopy={{ intro: c.intro, notes: c.steps, privacy: ["The selected file is uploaded to the backend for compression.","Keep the original until you have checked the downloaded output.","Read the Privacy Policy for processing and file-handling details."] }} />;
}
