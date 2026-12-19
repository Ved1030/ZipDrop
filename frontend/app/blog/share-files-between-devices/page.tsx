import LegacyBlogArticlePage from "@/components/blog/LegacyBlogArticlePage";
import { legacyBlogMetadata } from "@/lib/legacyBlogMetadata";

export const metadata = legacyBlogMetadata("share-files-between-devices");

export default function Page() {
  return <LegacyBlogArticlePage slug="share-files-between-devices" />;
}
