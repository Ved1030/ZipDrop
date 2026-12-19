import LegacyBlogArticlePage from "@/components/blog/LegacyBlogArticlePage";
import { legacyBlogMetadata } from "@/lib/legacyBlogMetadata";

export const metadata = legacyBlogMetadata("edit-pdf-documents-online");

export default function Page() {
  return <LegacyBlogArticlePage slug="edit-pdf-documents-online" />;
}
