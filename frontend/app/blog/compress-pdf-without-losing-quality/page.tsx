import LegacyBlogArticlePage from "@/components/blog/LegacyBlogArticlePage";
import { legacyBlogMetadata } from "@/lib/legacyBlogMetadata";

export const metadata = legacyBlogMetadata("compress-pdf-without-losing-quality");

export default function Page() {
  return <LegacyBlogArticlePage slug="compress-pdf-without-losing-quality" />;
}
