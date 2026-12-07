import PdfSecurityTool from "@/components/tool/PdfSecurityTool";
export const metadata = { title: "Unlock PDF | ZipDrop", description: "Unlock a PDF with its password or remove restrictions you are authorized to change." };
export default function Page() { return <PdfSecurityTool action="unlock" />; }
