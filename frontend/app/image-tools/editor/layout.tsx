import { mediaToolMetadata } from "@/lib/mediaToolMetadata";
import MediaToolInformation from "@/components/seo/MediaToolInformation";

export const metadata = mediaToolMetadata("/image-tools/editor");

export default function Layout({ children }: { children: React.ReactNode }) {
 return <>{children}<MediaToolInformation path="/image-tools/editor" /></>;
}
