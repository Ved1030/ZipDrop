"use client";
import { ToolWorkspaceAction } from "@/components/tool/ToolWorkspaceFrame";

import { useRef, useState } from "react";
import { BookText, Copy, KeyRound, RefreshCw, Sparkles } from "lucide-react";
import { defaultPasswordOptions, generatePassphrases, generatePasswords } from "@/lib/utility/password";
import { styles, UtilitySettingsHeading, UtilityWorkspace } from "./UtilityWorkspace";
import ui from "./passwordWorkspace.module.css";

const modeChoices = [
  ["random", "Random Password", "Custom character mix"],
  ["phrase", "Passphrase", "Random word combinations"],
] as const;
const characterLabels = {
  uppercase: "Include uppercase", lowercase: "Include lowercase",
  numbers: "Include numbers", symbols: "Include symbols",
};

function PasswordToggle({label, hint, checked, onChange}: {
  label: string; hint?: string; checked: boolean; onChange: (value: boolean) => void;
}) {
  return <label className={ui.toggle}>
    <span><strong>{label}</strong>{hint && <small>{hint}</small>}</span>
    <input type="checkbox" role="switch" checked={checked} onChange={event => onChange(event.target.checked)} />
  </label>;
}

export default function PasswordWorkspace({tip}: {tip: string}) {
  const [mode, setMode] = useState<"random" | "phrase">("random");
  const [options, setOptions] = useState(defaultPasswordOptions);
  const [words, setWords] = useState(6);
  const [separator, setSeparator] = useState("-");
  const [capitalize, setCapitalize] = useState(false);
  const [result, setResult] = useState<{values: string[]; bits: number}>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const request = useRef(0);
  const phrase = mode === "phrase";
  const change = (apply: () => void) => {
    request.current++;
    setResult(undefined);
    setError("");
    setNotice("");
    apply();
  };
  const generate = async () => {
    const token = ++request.current;
    setError("");
    setNotice("");
    try {
      const next = phrase
        ? generatePassphrases((await import("@/lib/utility/eff-words.json")).default, words, options.count, separator, capitalize)
        : generatePasswords(options);
      if (request.current === token) setResult(next);
    } catch (error) {
      if (request.current === token) {
        setResult(undefined);
        setError(error instanceof Error ? error.message : "Generation failed.");
      }
    }
  };
  const copy = async (value: string) => {
    try { await navigator.clipboard.writeText(value); setNotice("Copied."); }
    catch { setNotice("Clipboard access is unavailable. Select the result and copy it manually."); }
  };
  const bits = result?.bits ?? 0;
  const strength = bits < 40 ? "Low" : bits < 60 ? "Moderate" : bits < 90 ? "High" : "Very high";
  return <UtilityWorkspace tip={tip} settings={<div className={ui.settings}>
    <fieldset className={ui.modes}>
      <legend>Mode</legend>
      {modeChoices.map(([id, title, description]) => {
        const Icon = id === "random" ? KeyRound : BookText;
        return <label className={ui.modeCard} key={id}>
          <input name="password-mode" type="radio" checked={mode === id} onChange={() => change(() => setMode(id))} />
          <Icon size={19} aria-hidden="true" />
          <strong>{title}</strong><small>{description}</small>
        </label>;
      })}
    </fieldset>
    <UtilitySettingsHeading>Password Options</UtilitySettingsHeading>
    {phrase ? <>
      <label className={styles.field}>Word count
        <input type="number" min={3} max={12} value={words || ""} onChange={e => change(() => setWords(Number(e.target.value)))} />
      </label>
      <label className={styles.field}>Word separator
        <select aria-label="Word separator" value={separator} onChange={e => change(() => setSeparator(e.target.value))}>
          <option value="-">Hyphen</option><option value=" ">Space</option><option value=".">Period</option><option value="_">Underscore</option>
        </select>
      </label>
      <PasswordToggle label="Capitalize each word" checked={capitalize} onChange={value => change(() => setCapitalize(value))} />
      <p className={styles.inputStats}>Word list by Joseph Bonneau and the Electronic Frontier Foundation, CC BY 3.0 US.</p>
    </> : <>
      {(Object.keys(characterLabels) as (keyof typeof characterLabels)[]).map(key =>
        <PasswordToggle key={key} label={characterLabels[key]} checked={options.enabled[key]}
          onChange={value => change(() => setOptions(current => ({...current, enabled:{...current.enabled, [key]:value}})))} />)}
      <PasswordToggle label="Exclude ambiguous characters" hint="0, O, l, 1" checked={options.excludeAmbiguous}
        onChange={value => change(() => setOptions(current => ({...current, excludeAmbiguous:value})))} />
    </>}
    <label className={styles.field}>Number to generate
      <select aria-label="Number to generate" value={options.count}
        onChange={e => change(() => setOptions({...options, count:Number(e.target.value)}))}>
        {[1, 2, 3, 5, 10].map(count => <option key={count} value={count}>{count}</option>)}
      </select>
    </label>
    <ToolWorkspaceAction><div className={ui.generate}><button className="btn-cyan" type="button" onClick={() => void generate()}><Sparkles size={17} aria-hidden="true" />Generate</button></div></ToolWorkspaceAction>
    {error && <p role="alert" className={styles.error}>{error}</p>}
  </div>} className={ui.workspace}>
  <div className={ui.output}>
    <h2>{phrase ? "Your passphrase" : "Your password"}</h2>
    {result ? <>
      <div className={ui.passwordValue}>{result.values[0]}</div>
      <meter className={ui.meter} min={0} max={100} value={Math.min(100, bits)} aria-label="Estimated password entropy" />
      <p>{strength} strength · {Math.floor(bits)} bits of estimated entropy per result</p>
    </> : <p>Choose your options and select Generate.</p>}
    {!phrase && <div className={ui.length}>
      <label className={ui.lengthLabel}><span>Password length</span>
        <input type="number" min={8} max={128} value={options.length || ""}
          onChange={e => change(() => setOptions({...options, length:Number(e.target.value)}))} />
      </label>
      <input type="range" aria-label="Password length slider" min={8} max={128}
        value={Math.max(8, Math.min(128, options.length))}
        onChange={e => change(() => setOptions({...options, length:Number(e.target.value)}))} />
    </div>}
    {result && <div className={ui.actions}>
      <button className="btn-ghost" type="button" onClick={() => void copy(result.values[0])}><Copy size={16} aria-hidden="true" />Copy</button>
      <button className="btn-ghost" type="button" onClick={() => void generate()}><RefreshCw size={16} aria-hidden="true" />Regenerate</button>
    </div>}
    {result && result.values.length > 1 && <section>
      <h3>More results</h3>
      <ol className={ui.passwordList}>{result.values.slice(1).map((value, index) => <li key={index}><span>{value}</span>
        <button className="btn-ghost" type="button" onClick={() => void copy(value)}><Copy size={15} aria-hidden="true" />Copy result {index + 2}</button>
      </li>)}</ol>
    </section>}
    <p className={styles.status} role="status">{notice}</p>
  </div>
  </UtilityWorkspace>;
}
