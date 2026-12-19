import LegacyBlogArticlePage from "@/components/blog/LegacyBlogArticlePage";
import { legacyBlogMetadata } from "@/lib/legacyBlogMetadata";

export const metadata = legacyBlogMetadata("upload-and-share-files");

export default function Page() {
  return <LegacyBlogArticlePage slug="upload-and-share-files" />;
}
