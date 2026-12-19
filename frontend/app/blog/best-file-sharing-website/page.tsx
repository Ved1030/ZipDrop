import LegacyBlogArticlePage from "@/components/blog/LegacyBlogArticlePage";
import { legacyBlogMetadata } from "@/lib/legacyBlogMetadata";

export const metadata = legacyBlogMetadata("best-file-sharing-website");

export default function Page() {
  return <LegacyBlogArticlePage slug="best-file-sharing-website" />;
}
