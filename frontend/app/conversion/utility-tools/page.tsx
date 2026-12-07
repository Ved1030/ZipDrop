import Link from "next/link";
import { Wrench } from "lucide-react";
import Navbar from "@/components/Navbar";
import UnifiedToolHeader from "@/components/tool/UnifiedToolHeader";
import { utilityRoot, utilityTools } from "@/config/utilityTools";
import { toolMetadata } from "@/lib/seo";
import styles from "@/components/text/text.module.css";

const description = "Inspect files, create QR codes, encode Base64 and URLs, and generate passwords privately in your browser.";
export const metadata = toolMetadata({title:"Utility Tools Online", description, path:utilityRoot});

export default function UtilityToolsPage() {
  return <><Navbar /><main className="zd-tool-shell"><div className="zd-tool-container">
    <UnifiedToolHeader backHref="/conversion" backLabel="All tools" icon={<Wrench size={22} />}
      title="Utility Tools" description={description} />
    <div className={styles.index}>{utilityTools.map(tool => <Link className="zd-tool-card" href={tool.href} key={tool.id}>
      <strong>{tool.title}</strong><p>{tool.description}</p>
    </Link>)}</div>
  </div></main></>;
}
