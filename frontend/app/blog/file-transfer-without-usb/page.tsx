import LegacyBlogArticlePage from "@/components/blog/LegacyBlogArticlePage";
import { legacyBlogMetadata } from "@/lib/legacyBlogMetadata";

export const metadata = legacyBlogMetadata("file-transfer-without-usb");

export default function Page() {
  return <LegacyBlogArticlePage slug="file-transfer-without-usb" />;
}
