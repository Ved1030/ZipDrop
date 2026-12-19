import { pdfToolMetadata } from "@/lib/pdfToolMetadata";
import PdfToolInformation from "@/components/pdf/PdfToolInformation";

export const metadata = pdfToolMetadata("/pdf-tools/delete-pages");

export default function Layout({ children }: { children: React.ReactNode }) {
 return <>{children}<PdfToolInformation path="/pdf-tools/delete-pages" /></>;
}
