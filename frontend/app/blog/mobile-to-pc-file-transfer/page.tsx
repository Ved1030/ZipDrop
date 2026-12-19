import LegacyBlogArticlePage from "@/components/blog/LegacyBlogArticlePage";
import { legacyBlogMetadata } from "@/lib/legacyBlogMetadata";

export const metadata = legacyBlogMetadata("mobile-to-pc-file-transfer");

export default function Page() {
  return <LegacyBlogArticlePage slug="mobile-to-pc-file-transfer" />;
}
