import { legacyBlogMetadata } from "@/lib/legacyBlogMetadata";
export const metadata = legacyBlogMetadata("snapdrop-alternative");

export default function SnapdropAlternativeLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
