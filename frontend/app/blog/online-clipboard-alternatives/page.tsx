import LegacyBlogArticlePage from "@/components/blog/LegacyBlogArticlePage";
import { legacyBlogMetadata } from "@/lib/legacyBlogMetadata";

export const metadata = legacyBlogMetadata("online-clipboard-alternatives");

export default function Page() {
  return <LegacyBlogArticlePage slug="online-clipboard-alternatives" />;
}
