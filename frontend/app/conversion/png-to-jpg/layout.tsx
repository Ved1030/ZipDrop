import { conversionMetadata } from "@/lib/conversionMetadata";
import ConversionInformation from "@/components/conversion/ConversionInformation";
export const metadata = conversionMetadata("png-to-jpg");
export default function Layout({ children }: { children: React.ReactNode }) {
 return <>{children}<ConversionInformation slug="png-to-jpg" /></>;
}
