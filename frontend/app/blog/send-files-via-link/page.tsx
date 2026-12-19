import LegacyBlogArticlePage from "@/components/blog/LegacyBlogArticlePage";
import { legacyBlogMetadata } from "@/lib/legacyBlogMetadata";

export const metadata = legacyBlogMetadata("send-files-via-link");

export default function Page() {
  return <LegacyBlogArticlePage slug="send-files-via-link" />;
}
