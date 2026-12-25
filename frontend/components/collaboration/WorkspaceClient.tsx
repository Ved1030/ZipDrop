"use client";
import dynamic from "next/dynamic";

const CollaborativeEditor = dynamic(() => import("./CollaborativeEditor"), {
  ssr: false,
  loading: () => <p role="status">Connecting…</p>,
});
export default function WorkspaceClient({ id }: { id: string }) {
  return <CollaborativeEditor id={id}/>;
}
