import LegacyBlogArticlePage from "@/components/blog/LegacyBlogArticlePage";
import { legacyBlogMetadata } from "@/lib/legacyBlogMetadata";

export const metadata = legacyBlogMetadata("share-files-without-login");

export default function Page() {
  return <LegacyBlogArticlePage slug="share-files-without-login" />;
}
