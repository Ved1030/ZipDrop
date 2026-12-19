"use client";

import Link from "next/link";
import { ArrowRight, ChevronDown } from "lucide-react";
import { useState } from "react";
import Navbar from "@/components/Navbar";
import { getCategoryDirectory } from "@/data/categoryDirectory";
import { CATEGORY_CONTENT } from "@/data/categoryContent";
import styles from "./category-page.module.css";

export default function CategoryPage({ categoryId, children }: { categoryId: string; children?: React.ReactNode }) {
  const category = getCategoryDirectory(categoryId);
  const [openGroups, setOpenGroups] = useState<string[]>(category?.groups.map((group) => group.title) ?? []);

  if (!category) return null;

  const tools = category.groups.flatMap((group) => group.tools);
  const available = tools.filter((tool) => tool.available && !tool.comingSoon);
  const toggle = (title: string) => setOpenGroups((current) => current.includes(title) ? current.filter((item) => item !== title) : [...current, title]);

  return <>
    <Navbar />
    <main className={styles.shell}>
      <div className={styles.container}>
        <header className={styles.hero}>
          <div className={styles.icon} style={{ color: category.iconColor, background: category.iconBg }}><category.icon size={30} aria-hidden="true" /></div>
          <div className="badge"><span className="badge-dot" />ZipDrop · {available.length} tools · No sign-up</div>
          <h1>{CATEGORY_CONTENT[categoryId]?.h1 ?? category.name}</h1>
          <p>{category.description}</p>
          <div className={styles.count}>{available.length} available tools across {category.groups.length} categories</div>
        </header>

        <div className={styles.groups}>
          {category.groups.map((group) => {
            const groupTools = group.tools.filter((tool) => tool.available && !tool.comingSoon);
            const expanded = openGroups.includes(group.title);
            return <section key={group.title} className={styles.group}>
              <button type="button" className={styles.groupHeader} onClick={() => toggle(group.title)} aria-expanded={expanded}>
                <span><strong>{group.title}</strong><small>{groupTools.length} {groupTools.length === 1 ? "tool" : "tools"}</small></span>
                <ChevronDown size={19} className={expanded ? styles.chevronOpen : ""} aria-hidden="true" />
              </button>
              {expanded && <div className={styles.grid}>{groupTools.map((tool) => {
                const Icon = tool.icon;
                return <Link key={tool.id} href={tool.href} className={styles.toolCard}>
                  <span className={styles.toolIcon} style={{ color: tool.iconColor || category.iconColor, background: category.iconBg }}>{Icon && <Icon size={21} aria-hidden="true" />}</span>
                  <span className={styles.toolCopy}><strong>{tool.name}</strong><span>{tool.description}</span></span>
                  <ArrowRight size={18} className={styles.arrow} aria-hidden="true" />
                </Link>;
              })}</div>}
            </section>;
          })}
        </div>
        {children}
      </div>
    </main>
  </>;
}
