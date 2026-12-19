import { conversionMetadata } from "@/lib/conversionMetadata";
import ConversionInformation from "@/components/conversion/ConversionInformation";
export const metadata = conversionMetadata("txt-to-pdf");
export default function Layout({ children }: { children: React.ReactNode }) {
 return <>{children}<ConversionInformation slug="txt-to-pdf" /></>;
}
