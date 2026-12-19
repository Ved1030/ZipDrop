import { legacyBlogMetadata } from "@/lib/legacyBlogMetadata";
export const metadata = legacyBlogMetadata("share-files-between-devices");

export default function ShareFilesBetweenDevicesLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
