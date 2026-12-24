import type { Metadata } from "next";
import { Suspense } from "react";
import EditorPageClient from "./EditorPageClient";
import { SITE_URL } from "@/lib/site";
import EditorLanding from '@/components/editor/EditorLanding';
import { EDITOR_DIRECTORY } from '@/data/editorContent';
import { editorLandingMetadata } from '@/lib/editorLandingMetadata';

type EditorSearchParams = {
  type?: string | string[];
  code?: string | string[];
  fileUrl?: string | string[];
  filename?: string | string[];
  transfer?: string | string[];
  session?: string | string[];
};

function isPrivateShareView(searchParams: EditorSearchParams): boolean {
  return Boolean(searchParams.code || searchParams.fileUrl || searchParams.transfer || searchParams.session);
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<EditorSearchParams>;
}): Promise<Metadata> {
  const params = await searchParams;
  if (isPrivateShareView(params) || params.type || params.filename) {
    return {
      title: { absolute: "ZipDrop Document Editor" },
      robots: {
        index: false,
        follow: false,
        nocache: true,
        googleBot: {
          index: false,
          follow: false,
          noimageindex: true,
          nosnippet: true,
        },
      },
      alternates: {
        canonical: `${SITE_URL}/editor`,
      },
    };
  }

  return editorLandingMetadata(EDITOR_DIRECTORY.title, EDITOR_DIRECTORY.description, "/editor");
}

export default async function EditorPage({searchParams}:{searchParams:Promise<EditorSearchParams>}) {
  const params=await searchParams;
  if(!params.type&&!params.fileUrl&&!params.transfer&&!params.code&&!params.session)return <EditorLanding/>;
  return (
    <Suspense
      fallback={
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100vh", background: "var(--editor-workspace)" }}>
          <div style={{ width: 40, height: 40, border: "2px solid var(--teal-light)", borderTop: "2px solid var(--primary-teal)", borderRadius: "50%", animation: "spin 1s linear infinite" }} />
        </div>
      }
    >
      <EditorPageClient />
    </Suspense>
  );
}
