import LegacyBlogArticlePage from "@/components/blog/LegacyBlogArticlePage";
import { legacyBlogMetadata } from "@/lib/legacyBlogMetadata";

export const metadata = legacyBlogMetadata("zipdrop-vs-online-clipboard");

export default function Page() {
  return <LegacyBlogArticlePage slug="zipdrop-vs-online-clipboard" />;
}
