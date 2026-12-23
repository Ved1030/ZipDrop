import { mediaToolMetadata } from "@/lib/mediaToolMetadata";
import MediaToolInformation from "@/components/seo/MediaToolInformation";
import styles from "@/components/image/image-editor.module.css";

export const metadata = mediaToolMetadata("/image-tools/editor");

export default function Layout({ children }: { children: React.ReactNode }) {
 return <>{children}<div className={styles.informationShell}><MediaToolInformation path="/image-tools/editor" /></div></>;
}
