import LegacyBlogArticlePage from "@/components/blog/LegacyBlogArticlePage";
import { legacyBlogMetadata } from "@/lib/legacyBlogMetadata";

export const metadata = legacyBlogMetadata("android-file-transfer-windows");

export default function Page() {
  return <LegacyBlogArticlePage slug="android-file-transfer-windows" />;
}
