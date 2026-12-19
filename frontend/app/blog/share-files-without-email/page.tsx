import LegacyBlogArticlePage from "@/components/blog/LegacyBlogArticlePage";
import { legacyBlogMetadata } from "@/lib/legacyBlogMetadata";

export const metadata = legacyBlogMetadata("share-files-without-email");

export default function Page() {
  return <LegacyBlogArticlePage slug="share-files-without-email" />;
}
