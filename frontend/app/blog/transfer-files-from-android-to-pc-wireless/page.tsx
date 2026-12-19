import LegacyBlogArticlePage from "@/components/blog/LegacyBlogArticlePage";
import { legacyBlogMetadata } from "@/lib/legacyBlogMetadata";

export const metadata = legacyBlogMetadata("transfer-files-from-android-to-pc-wireless");

export default function Page() {
  return <LegacyBlogArticlePage slug="transfer-files-from-android-to-pc-wireless" />;
}
