import LegacyBlogArticlePage from "@/components/blog/LegacyBlogArticlePage";
import { legacyBlogMetadata } from "@/lib/legacyBlogMetadata";

export const metadata = legacyBlogMetadata("file-transfer-website");

export default function Page() {
  return <LegacyBlogArticlePage slug="file-transfer-website" />;
}
