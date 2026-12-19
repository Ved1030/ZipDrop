import LegacyBlogArticlePage from "@/components/blog/LegacyBlogArticlePage";
import { legacyBlogMetadata } from "@/lib/legacyBlogMetadata";

export const metadata = legacyBlogMetadata("how-to-transfer-files-phone-to-laptop");

export default function Page() {
  return <LegacyBlogArticlePage slug="how-to-transfer-files-phone-to-laptop" />;
}
