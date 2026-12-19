import { legacyBlogMetadata } from "@/lib/legacyBlogMetadata";
export const metadata = legacyBlogMetadata("wetransfer-alternative");

export default function WetransferAlternativeLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
