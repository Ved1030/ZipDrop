import LegacyBlogArticlePage from "@/components/blog/LegacyBlogArticlePage";
import { legacyBlogMetadata } from "@/lib/legacyBlogMetadata";

export const metadata = legacyBlogMetadata("phone-to-pc-file-transfer");

export default function Page() {
  return <LegacyBlogArticlePage slug="phone-to-pc-file-transfer" />;
}
