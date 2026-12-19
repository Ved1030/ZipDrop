import LegacyBlogArticlePage from "@/components/blog/LegacyBlogArticlePage";
import { legacyBlogMetadata } from "@/lib/legacyBlogMetadata";

export const metadata = legacyBlogMetadata("merge-multiple-pdf-files");

export default function Page() {
  return <LegacyBlogArticlePage slug="merge-multiple-pdf-files" />;
}
