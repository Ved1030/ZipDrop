import LegacyBlogArticlePage from "@/components/blog/LegacyBlogArticlePage";
import { legacyBlogMetadata } from "@/lib/legacyBlogMetadata";

export const metadata = legacyBlogMetadata("how-to-share-files-between-phone-and-pc");

export default function Page() {
  return <LegacyBlogArticlePage slug="how-to-share-files-between-phone-and-pc" />;
}
