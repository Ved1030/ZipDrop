import { mediaToolMetadata } from "@/lib/mediaToolMetadata";
import MediaToolInformation from "@/components/seo/MediaToolInformation";

export const metadata = mediaToolMetadata("/compression/compress-image");

export default function Layout({ children }: { children: React.ReactNode }) {
 return <>{children}<MediaToolInformation path="/compression/compress-image" /></>;
}

