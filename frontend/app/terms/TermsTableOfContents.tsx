"use client";

import { useEffect, useState, type MouseEvent } from "react";
import styles from "./TermsPage.module.css";

export type TermsTocItem = { id: string; title: string };

export default function TermsTableOfContents({ items }: { items: readonly TermsTocItem[] }) {
  const [activeId, setActiveId] = useState(items[0]?.id ?? "");

  useEffect(() => {
    const sections = items
      .map(({ id }) => document.getElementById(id))
      .filter((section): section is HTMLElement => Boolean(section));

    if (!sections.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActiveId(visible[0].target.id);
      },
      { rootMargin: "-96px 0px -62% 0px", threshold: [0, 0.25, 1] },
    );

    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, [items]);

  const navigate = (event: MouseEvent<HTMLAnchorElement>, id: string) => {
    event.preventDefault();
    setActiveId(id);
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
    window.history.replaceState(null, "", `#${id}`);
  };

  return (
    <aside className={styles.toc} aria-label="Terms of Use contents">
      <h2>Table of Contents</h2>
      <nav>
        <ol>
          {items.map((item, index) => (
            <li key={item.id}>
              <a
                href={`#${item.id}`}
                className={activeId === item.id ? styles.tocLinkActive : styles.tocLink}
                aria-current={activeId === item.id ? "location" : undefined}
                onClick={(event) => navigate(event, item.id)}
              >
                <span>{index + 1}.</span> {item.title}
              </a>
            </li>
          ))}
        </ol>
      </nav>
    </aside>
  );
}
