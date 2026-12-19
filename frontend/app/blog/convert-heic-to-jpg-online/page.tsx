import LegacyBlogArticlePage from "@/components/blog/LegacyBlogArticlePage";
import { legacyBlogMetadata } from "@/lib/legacyBlogMetadata";

export const metadata = legacyBlogMetadata("convert-heic-to-jpg-online");

export default function Page() {
  return <LegacyBlogArticlePage slug="convert-heic-to-jpg-online" />;
}
