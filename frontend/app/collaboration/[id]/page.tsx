import { notFound } from "next/navigation";
import WorkspaceClient from "@/components/collaboration/WorkspaceClient";

export const metadata = { title: "Collaborative Editing", robots: { index: false, follow: false } };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  if (process.env.NEXT_PUBLIC_COLLABORATION_ENABLED !== "true") notFound();
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) notFound();
  return <WorkspaceClient id={id}/>;
}
