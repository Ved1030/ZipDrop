import LegacyBlogArticlePage from "@/components/blog/LegacyBlogArticlePage";
import { legacyBlogMetadata } from "@/lib/legacyBlogMetadata";

export const metadata = legacyBlogMetadata("free-file-transfer-online");

export default function Page() {
  return <LegacyBlogArticlePage slug="free-file-transfer-online" />;
}
