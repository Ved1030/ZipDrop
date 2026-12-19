import { conversionMetadata } from "@/lib/conversionMetadata";
import ConversionInformation from "@/components/conversion/ConversionInformation";
export const metadata = conversionMetadata("word-to-txt");
export default function Layout({ children }: { children: React.ReactNode }) {
 return <>{children}<ConversionInformation slug="word-to-txt" /></>;
}
