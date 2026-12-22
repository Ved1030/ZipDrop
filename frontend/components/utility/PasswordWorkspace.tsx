"use client";
import { ToolWorkspaceAction } from "@/components/tool/ToolWorkspaceFrame";

import { useRef, useState } from "react";
import { defaultPasswordOptions, generatePassphrases, generatePasswords } from "@/lib/utility/password";
import { Modes, styles, Toggle, UtilitySettingsHeading, UtilityWorkspace } from "./UtilityWorkspace";
import extra from "./utility.module.css";

const modeChoices = [
  ["random", "Random Password", "Combine your selected character types."],
  ["phrase", "Passphrase", "Join randomly selected words."],
] as const;
const characterLabels = {
  uppercase: "Include uppercase", lowercase: "Include lowercase",
  numbers: "Include numbers", symbols: "Include symbols",
};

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
  return <UtilityWorkspace tip={tip} settings={<>
    <Modes value={mode} choices={modeChoices} onChange={value => change(() => setMode(value))} />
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
      <Toggle label="Capitalize each word" checked={capitalize} onChange={value => change(() => setCapitalize(value))} />
      <p className={styles.inputStats}>Word list by Joseph Bonneau and the Electronic Frontier Foundation, CC BY 3.0 US.</p>
    </> : <>
      {(Object.keys(characterLabels) as (keyof typeof characterLabels)[]).map(key =>
        <Toggle key={key} label={characterLabels[key]} checked={options.enabled[key]}
          onChange={value => change(() => setOptions(current => ({...current, enabled:{...current.enabled, [key]:value}})))} />)}
      <Toggle label="Exclude ambiguous characters (0, O, l, 1)" checked={options.excludeAmbiguous}
        onChange={value => change(() => setOptions(current => ({...current, excludeAmbiguous:value})))} />
    </>}
    <label className={styles.field}>Number to generate
      <select aria-label="Number to generate" value={options.count}
        onChange={e => change(() => setOptions({...options, count:Number(e.target.value)}))}>
        {[1, 2, 3, 5, 10].map(count => <option key={count} value={count}>{count}</option>)}
      </select>
    </label>
    <ToolWorkspaceAction>    <div className={styles.toolbar}><button className={`btn-cyan ${styles.primary}`} type="button" onClick={() => void generate()}>Generate</button></div></ToolWorkspaceAction>
    {error && <p role="alert" className={styles.error}>{error}</p>}
  </>} className={extra.utilityWorkspace}>
    <h2>{phrase ? "Your passphrase" : "Your password"}</h2>
    {result ? <>
      <div className={extra.passwordValue}>{result.values[0]}</div>
      <meter className={extra.meter} min={0} max={100} value={Math.min(100, bits)} aria-label="Estimated password entropy" />
      <p>{strength} strength · {Math.floor(bits)} bits of estimated entropy per result</p>
    </> : <p>Choose your options and select Generate.</p>}
    {!phrase && <div className={extra.length}>
      <label className={styles.field}>Password length
        <input type="number" min={8} max={128} value={options.length || ""}
          onChange={e => change(() => setOptions({...options, length:Number(e.target.value)}))} />
      </label>
      <input type="range" aria-label="Password length slider" min={8} max={128}
        value={Math.max(8, Math.min(128, options.length))}
        onChange={e => change(() => setOptions({...options, length:Number(e.target.value)}))} />
    </div>}
    {result && <div className={styles.toolbar}>
      <button className="btn-ghost" type="button" onClick={() => void copy(result.values[0])}>Copy</button>
      <button className="btn-ghost" type="button" onClick={() => void generate()}>Regenerate</button>
    </div>}
    {result && result.values.length > 1 && <section>
      <h3>More results</h3>
      <ol className={extra.passwordList}>{result.values.slice(1).map((value, index) => <li key={index}>{value}
        <button className="btn-ghost" type="button" onClick={() => void copy(value)}>Copy result {index + 2}</button>
      </li>)}</ol>
    </section>}
    <p className={styles.status} role="status">{notice}</p>
  </UtilityWorkspace>;
}
