import LegacyBlogArticlePage from "@/components/blog/LegacyBlogArticlePage";
import { legacyBlogMetadata } from "@/lib/legacyBlogMetadata";

export const metadata = legacyBlogMetadata("send-large-files-online");

export default function Page() {
  return <LegacyBlogArticlePage slug="send-large-files-online" />;
}
