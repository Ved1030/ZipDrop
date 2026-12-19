import { mediaToolMetadata } from "@/lib/mediaToolMetadata";
import MediaToolInformation from "@/components/seo/MediaToolInformation";

export const metadata = mediaToolMetadata("/compression/create-zip");

export default function Layout({ children }: { children: React.ReactNode }) {
 return <>{children}<MediaToolInformation path="/compression/create-zip" /></>;
}
