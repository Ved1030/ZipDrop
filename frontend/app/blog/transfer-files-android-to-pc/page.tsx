import LegacyBlogArticlePage from "@/components/blog/LegacyBlogArticlePage";
import { legacyBlogMetadata } from "@/lib/legacyBlogMetadata";

export const metadata = legacyBlogMetadata("transfer-files-android-to-pc");

export default function Page() {
  return <LegacyBlogArticlePage slug="transfer-files-android-to-pc" />;
}
