import { pdfToolMetadata } from "@/lib/pdfToolMetadata";
import PdfToolInformation from "@/components/pdf/PdfToolInformation";

export const metadata = pdfToolMetadata("/pdf-tools/page-numbers");

export default function Layout({ children }: { children: React.ReactNode }) {
 return <>{children}<PdfToolInformation path="/pdf-tools/page-numbers" /></>;
}
