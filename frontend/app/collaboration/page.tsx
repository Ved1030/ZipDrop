import { notFound } from "next/navigation";
import CollaborationEntry from "@/components/collaboration/CollaborationEntry";

export const metadata = { title: "Join Collaboration", robots: { index: false, follow: false } };
export default function Page() {
  if (process.env.NEXT_PUBLIC_COLLABORATION_ENABLED !== "true") notFound();
  return <CollaborationEntry/>;
}
