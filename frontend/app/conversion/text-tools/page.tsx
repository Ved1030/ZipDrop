import Link from "next/link";
import { Type } from "lucide-react";
import Navbar from "@/components/Navbar";
import UnifiedToolHeader from "@/components/tool/UnifiedToolHeader";
import { textRoot, textTools } from "@/config/textTools";
import { toolMetadata } from "@/lib/seo";
import styles from "@/components/text/text.module.css";

const description = "Count, format, sort, compare and replace text in your browser.";
export const metadata = toolMetadata({ title:"Text Tools Online",description,path:textRoot });

export default function TextToolsPage() {
  return <><Navbar/><main className="zd-tool-shell"><div className="zd-tool-container">
    <UnifiedToolHeader backHref="/conversion" backLabel="All tools" icon={<Type size={22}/>} title="Text Tools" description={description} />
    {[...new Set(textTools.map((tool)=>tool.category))].map((category)=><section key={category}>
      <h2>{category}</h2>
      <div className={styles.index}>{textTools.filter((tool)=>tool.category===category).map((tool)=>
        <Link className="zd-tool-card" href={tool.href} key={tool.id}><strong>{tool.title}</strong><p>{tool.description}</p></Link>)}</div>
    </section>)}
  </div></main></>;
}
