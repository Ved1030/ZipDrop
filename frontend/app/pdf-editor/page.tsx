import EditorProductLanding from "@/components/editor/EditorProductLanding";
import { EDITOR_PRODUCTS } from "@/data/editorContent";
import { editorLandingMetadata } from "@/lib/editorLandingMetadata";
const content = EDITOR_PRODUCTS.pdf;
export const metadata = editorLandingMetadata(content.title, content.description, content.path);
export default function Page() { return <EditorProductLanding kind="pdf" />; }
