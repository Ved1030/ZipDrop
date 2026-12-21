import { mediaToolMetadata } from "@/lib/mediaToolMetadata";
import { MEDIA_TOOL_CONTENT } from "@/data/mediaToolContent";
import MediaToolInformation from "@/components/seo/MediaToolInformation";

const path = "/image-tools/teeth-whitening";
export const metadata = { ...mediaToolMetadata(path), title: MEDIA_TOOL_CONTENT[path].title };
export default function Layout({ children }: { children: React.ReactNode }) {
 return <>{children}<MediaToolInformation path={path} /></>;
}
