import LegacyBlogArticlePage from "@/components/blog/LegacyBlogArticlePage";
import { legacyBlogMetadata } from "@/lib/legacyBlogMetadata";

export const metadata = legacyBlogMetadata("file-sharing-websites");

export default function Page() {
  return <LegacyBlogArticlePage slug="file-sharing-websites" />;
}
