"use client";

import type { ReactNode } from "react";
import ToolInfoBlock from "@/components/tool/ToolInfoBlock";
import styles from "../text/text.module.css";

export { styles };

export function UtilityWorkspace({ tip, settings, children }: { tip: string; settings: ReactNode; children: ReactNode }) {
  return <>
  <div className={styles.workspace}>
    <section className={`zd-tool-card ${styles.workCard}`}>{children}</section>
    <aside className={`zd-tool-card ${styles.settings}`} aria-label="Tool settings">
      {settings}
    </aside>
  </div>
  <section className="zd-tool-info-row" aria-label="Tool information">
    <ToolInfoBlock title="How it works" items={[tip]} variant="notes" />
    <ToolInfoBlock title="Privacy & Security" items={["Processing runs in your browser. Your input and results stay on this device."]} variant="privacy" />
  </section>
  </>;
}

export function Modes<T extends string>({ value, onChange, choices }: {
  value: T; onChange: (next: T) => void; choices: readonly (readonly [T, string, string])[];
}) {
  return <fieldset className={styles.modeGroup}>
    <legend>Mode</legend>
    {choices.map(([id, title, description]) => <label key={id} className={styles.modeCard}>
      <input name="utility-mode" type="radio" checked={value === id} onChange={() => onChange(id)} />
      <span><strong>{title}</strong><small>{description}</small></span>
    </label>)}
  </fieldset>;
}

export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (next: boolean) => void }) {
  return <label className={styles.check}>{label}
    <input type="checkbox" role="switch" checked={checked} onChange={event => onChange(event.target.checked)} />
  </label>;
}

export function Statistics({entries}: {entries: [string, number | string][]}) {
  return <div className={styles.stats}>
    {entries.map(([label, value]) => <div key={label}><strong>{value.toLocaleString()}</strong><span>{label}</span></div>)}
  </div>;
}
