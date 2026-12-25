"use client";

import type { ReactNode } from "react";
import { Settings2 } from "lucide-react";
import ToolInfoBlock from "@/components/tool/ToolInfoBlock";
import styles from "../text/text.module.css";
import { ToolSettingsSidebar, ToolWorkspaceTarget, ToolWorkspaceInformation } from "@/components/tool/ToolWorkspaceFrame";

export { styles };

export function UtilitySettingsHeading({ children }: { children: ReactNode }) {
  return <h2 className={styles.settingsHeading}><Settings2 size={18} aria-hidden="true" />{children}</h2>;
}

export function UtilityWorkspace({ tip, settings, children, result, className, importSources = false, customActionTarget = false }: {
  tip: string;
  settings: ReactNode;
  children: ReactNode;
  result?: ReactNode;
  className?: string;
  importSources?: boolean;
  customActionTarget?: boolean;
}) {
  return <>
  <div className={`${styles.workspace} zw-flow${className ? ` ${className}` : ""}`}>
    <section className={`zd-tool-card ${styles.workCard} zw-primary`}>{children}{!customActionTarget && <ToolWorkspaceTarget/>}</section>
    <ToolSettingsSidebar className={`zd-tool-card ${styles.settings}`} title="Tool Settings">
      {settings}
    </ToolSettingsSidebar>
    {result ? <section className={`zd-tool-card ${styles.fullResult}`} aria-label="Results">{result}</section> : null}
  </div>
  <ToolWorkspaceInformation>
    <ToolInfoBlock title="How it works" items={[tip]} variant="notes" />
    <ToolInfoBlock title="Privacy & Security" items={[importSources
      ? "Processing runs in your browser. Importing from Google Drive or a URL requires a network connection."
      : "Processing runs in your browser. Your input and results stay on this device."]} variant="privacy" />
  </ToolWorkspaceInformation>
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
  return <div className={`${styles.stats} zw-metrics`}>
    {entries.map(([label, value]) => <div key={label}><strong>{value.toLocaleString()}</strong><span>{label}</span></div>)}
  </div>;
}
