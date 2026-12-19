import { conversionMetadata } from "@/lib/conversionMetadata";
import ConversionInformation from "@/components/conversion/ConversionInformation";
export const metadata = conversionMetadata("pdf-to-html");
export default function Layout({ children }: { children: React.ReactNode }) {
 return <>{children}<ConversionInformation slug="pdf-to-html" /></>;
}
