import LegacyBlogArticlePage from "@/components/blog/LegacyBlogArticlePage";
import { legacyBlogMetadata } from "@/lib/legacyBlogMetadata";

export const metadata = legacyBlogMetadata("transfer-files-iphone-to-android");

export default function Page() {
  return <LegacyBlogArticlePage slug="transfer-files-iphone-to-android" />;
}
