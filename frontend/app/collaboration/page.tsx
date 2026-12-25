import { notFound } from "next/navigation";
import CollaborationEntry from "@/components/collaboration/CollaborationEntry";
import { collaborationEnabled } from "@/lib/collaboration/client";

export const metadata = { title: "Join Collaboration", robots: { index: false, follow: false } };
export default function Page() {
  if (!collaborationEnabled) notFound();
  return <CollaborationEntry/>;
}
