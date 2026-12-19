import { pdfToolMetadata } from "@/lib/pdfToolMetadata";
import PdfToolInformation from "@/components/pdf/PdfToolInformation";

export const metadata = pdfToolMetadata("/pdf/split");

export default function Layout({ children }: { children: React.ReactNode }) {
 return <>{children}<PdfToolInformation path="/pdf/split" /></>;
}
