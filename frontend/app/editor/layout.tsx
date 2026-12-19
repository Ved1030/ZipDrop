import { EDITOR_DIRECTORY } from "@/data/editorContent";
import { editorLandingMetadata } from "@/lib/editorLandingMetadata";

export const metadata = editorLandingMetadata(EDITOR_DIRECTORY.title, EDITOR_DIRECTORY.description, "/editor");

export default function EditorLayout({ children }: { children: React.ReactNode }) {
  // Public application/schema content belongs to the directory, not private editor sessions.
  return children;
}
