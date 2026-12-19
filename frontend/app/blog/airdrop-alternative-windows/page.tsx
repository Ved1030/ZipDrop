import LegacyBlogArticlePage from "@/components/blog/LegacyBlogArticlePage";
import { legacyBlogMetadata } from "@/lib/legacyBlogMetadata";

export const metadata = legacyBlogMetadata("airdrop-alternative-windows");

export default function Page() {
  return <LegacyBlogArticlePage slug="airdrop-alternative-windows" />;
}
