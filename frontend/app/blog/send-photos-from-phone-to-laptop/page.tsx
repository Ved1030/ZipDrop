import LegacyBlogArticlePage from "@/components/blog/LegacyBlogArticlePage";
import { legacyBlogMetadata } from "@/lib/legacyBlogMetadata";

export const metadata = legacyBlogMetadata("send-photos-from-phone-to-laptop");

export default function Page() {
  return <LegacyBlogArticlePage slug="send-photos-from-phone-to-laptop" />;
}
