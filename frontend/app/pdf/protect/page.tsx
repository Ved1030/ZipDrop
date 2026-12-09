import PdfSecurityTool from "@/components/tool/PdfSecurityTool";
export const metadata = { title: "Protect PDF Online", description: "Encrypt a PDF or set printing, copying and editing permissions in your browser." };
export default function Page() { return <PdfSecurityTool action="protect" />; }
