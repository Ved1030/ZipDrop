import PdfSecurityTool from "@/components/tool/PdfSecurityTool";
export const metadata = { title: "Unlock PDF Online", description: "Unlock a PDF with its password or remove restrictions you are authorized to change in your browser." };
export default function Page() { return <PdfSecurityTool action="unlock" />; }
