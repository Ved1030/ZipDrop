import { mediaToolMetadata } from "@/lib/mediaToolMetadata";
import MediaToolInformation from "@/components/seo/MediaToolInformation";

const path = "/image-tools/teeth-whitening";
export const metadata = mediaToolMetadata(path);
export default function Layout({ children }: { children: React.ReactNode }) {
 return <>{children}<MediaToolInformation path={path} /></>;
}
