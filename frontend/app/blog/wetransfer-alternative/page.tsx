import LegacyBlogArticlePage from "@/components/blog/LegacyBlogArticlePage";
import { legacyBlogMetadata } from "@/lib/legacyBlogMetadata";

export const metadata = legacyBlogMetadata("wetransfer-alternative");

export default function Page() {
  return <LegacyBlogArticlePage slug="wetransfer-alternative" />;
}
