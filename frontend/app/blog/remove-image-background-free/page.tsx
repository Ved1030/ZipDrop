import LegacyBlogArticlePage from "@/components/blog/LegacyBlogArticlePage";
import { legacyBlogMetadata } from "@/lib/legacyBlogMetadata";

export const metadata = legacyBlogMetadata("remove-image-background-free");

export default function Page() {
  return <LegacyBlogArticlePage slug="remove-image-background-free" />;
}
