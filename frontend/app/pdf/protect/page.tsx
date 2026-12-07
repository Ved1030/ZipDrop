import PdfSecurityTool from "@/components/tool/PdfSecurityTool";
export const metadata = { title: "Protect PDF | ZipDrop", description: "Encrypt your PDF or set printing, copying and editing permissions." };
export default function Page() { return <PdfSecurityTool action="protect" />; }
