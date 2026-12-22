"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeftRight, BarChart3, ClipboardPaste, Clock3, Copy, Download, Eraser, FileText, FlaskConical, Hash, MessageSquare, Settings2, Type, Upload } from "lucide-react";
import type { TextTool } from "../../config/textTools";
import { limits, PREVIEW_LIMIT, REGEX_TIMEOUT_MS } from "../../lib/text/limits";
import { defaults, type DiffRow, type Options, type Result } from "../../lib/text/types";
import { inlineEdits } from "../../lib/text/compare";
import { fields, type Field } from "./settings";
import { essentials, modes, relevant } from "./workspaceModes";
import { ToolSettingsSidebar, ToolWorkspaceAction, ToolWorkspaceTarget, ToolWorkspaceInformation } from "@/components/tool/ToolWorkspaceFrame";
import ToolInfoBlock from "@/components/tool/ToolInfoBlock";
import styles from "./text.module.css";

const button = "btn-ghost";
const formatSize = (size: number) => size >= 1_000_000 ? `${size / 1_000_000} MB` : `${size / 1000} KB`;
const sample = "The quick brown fox jumps over the lazy dog. Pack my box with five dozen liquor jugs.";
const lineSample = "item10\nbanana\nitem2\napple\nbanana";
const privateFields = new Set(["search", "replacement", "rules", "prefix", "suffix", "delimiter", "separator", "locale"]);

function metricIcon(name: string) {
  if (name.toLowerCase().includes("word")) return <Type size={17} aria-hidden="true" />;
  if (name.toLowerCase().includes("character") || name.toLowerCase().includes("letter")) return <Hash size={17} aria-hidden="true" />;
  if (name.toLowerCase().includes("sentence")) return <MessageSquare size={17} aria-hidden="true" />;
  if (name.toLowerCase().includes("reading") || name.toLowerCase().includes("speaking")) return <Clock3 size={17} aria-hidden="true" />;
  if (name.toLowerCase().includes("paragraph")) return <FileText size={17} aria-hidden="true" />;
  return <BarChart3 size={17} aria-hidden="true" />;
}

function inputSummary(value: string) {
  if (value.length > PREVIEW_LIMIT) return "";
  let characters = 0;
  for (const { segment } of new Intl.Segmenter().segment(value)) {
    if (segment.length) characters++;
  }
  let words = 0;
  for (const part of new Intl.Segmenter(undefined, { granularity: "word" }).segment(value)) {
    if (part.isWordLike) words++;
  }
  return `${characters.toLocaleString()} ${characters === 1 ? "character" : "characters"} · ${words.toLocaleString()} ${words === 1 ? "word" : "words"}`;
}

export default function TextWorkspace({ tool }: { tool: TextTool }) {
  const [text, setText] = useState("");
  const [modified, setModified] = useState("");
  const [options, setOptions] = useState<Options>({ ...defaults, joinSeparator: "comma-space", trim: tool.id !== "remove-duplicate-lines" });
  const [result, setResult] = useState<Result>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [match, setMatch] = useState(0);
  const [difference, setDifference] = useState(0);
  const [page, setPage] = useState(0);
  const [layout, setLayout] = useState("side");
  const [history, setHistory] = useState<Result[]>([]);
  const [ready, setReady] = useState(false);
  const job = useRef<{ worker: Worker; timer: number } | undefined>(undefined);
  const debounce = useRef<number | undefined>(undefined);
  const generation = useRef(0);
  const inputGeneration = useRef([0,0]);
  const activeMatch = useRef<HTMLElement>(null);
  const compare = tool.id === "text-compare";
  const search = tool.id === "find-replace";
  const counting = tool.id.endsWith("-counter");
  const mode = modes[tool.id];
  const visibleModes = tool.id === "case-converter" || tool.id === "text-formatter";
  const inputStats = useMemo(() => inputSummary(text), [text]);
  const changedStats = useMemo(() => inputSummary(modified), [modified]);
  const limit = search && options.regex ? limits.regex : tool.limit;
  const [size, setSize] = useState({ largest: 0, large: false });
  const baseOptions = useRef(options);

  useEffect(() => {
    try {
      const data = JSON.parse(localStorage.getItem(`zd-text-options-${tool.id}`) ?? "{}");
      const valid = Object.fromEntries(Object.entries(baseOptions.current).filter(([key,value]) =>
        !privateFields.has(key) && typeof data[key] === typeof value).map(([key]) => [key,data[key]]));
      setOptions((current) => ({ ...current,...valid }));
    } catch { /* storage can be unavailable */ }
    setReady(true);
  }, [tool.id]);
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(`zd-text-options-${tool.id}`,JSON.stringify(
        Object.fromEntries(Object.entries(options).filter(([key])=>!privateFields.has(key))),
      ));
    } catch { /* storage can be unavailable */ }
  }, [options,ready,tool.id]);

  const stop = useCallback(() => {
    generation.current++;
    window.clearTimeout(debounce.current);
    if (job.current) {
      window.clearTimeout(job.current.timer);
      job.current.worker.terminate();
      job.current = undefined;
    }
  }, []);
  const run = useCallback((action?: "next" | "all", index = 0) => {
    stop();
    const current = generation.current;
    setError("");
    setNotice("");
    setBusy(true);
    let worker: Worker;
    try { worker = new Worker(new URL("../../workers/text.worker.ts", import.meta.url)); }
    catch { setBusy(false); setError("This browser could not start the text worker."); return; }
    const end = () => { stop(); setBusy(false); };
    const timer = window.setTimeout(() => {
      end();
      setError(search && options.regex ? "Regex exceeded its 3-second limit. Simplify the pattern or use less text."
        : "Processing exceeded its time limit. Try a smaller input.");
    }, search && options.regex ? REGEX_TIMEOUT_MS : 15000);
    job.current = {worker,timer};
    worker.onmessage = ({data}: MessageEvent<{ result?: Result; error?: string }>) => {
      if (generation.current !== current) return;
      end();
      if (data.error) setError(data.error);
      else if (data.result) {
        if (action) setHistory((entries) => [...entries.slice(-4),
          ...(resultRef.current && resultRef.current.output.length <= 250_000 ? [resultRef.current] : [])]);
        setResult(data.result);
        setPage(0);
        setDifference(0);
        if (!action) setMatch(0);
        else if (action === "next") setMatch((index + 1) % Math.max(1, data.result.matches?.length ?? 0));
      }
    };
    worker.onerror = (event) => {
      event.preventDefault();
      if (generation.current !== current) return;
      end(); setError("Text processing failed in this browser.");
    };
    worker.postMessage({tool:tool.id,input:{text,modified,action,index},options});
  }, [modified,options,search,stop,text,tool.id]);
  const resultRef = useRef(result);
  resultRef.current = result;
  useEffect(() => {
    stop();
    setBusy(false);
    setResult(undefined);
    setError("");
    setNotice("");
    setHistory([]);
    debounce.current = window.setTimeout(() => {
      const largest = Math.max(new Blob([text]).size, compare ? new Blob([modified]).size : 0);
      const large = largest > limit.soft;
      setSize({ largest,large });
      if (largest > limit.bytes) setError(`Input exceeds the ${formatSize(limit.bytes)} UTF-8 limit${compare ? " per side" : ""}.`);
      else if (!large && ready) run();
    }, 200);
    return stop;
  }, [compare,limit,modified,ready,run,stop,text]);

  const edit = (value: string, side: number) => {
    stop();
    inputGeneration.current[side]++;
    (side ? setModified : setText)(value);
  };
  const read = async (side: number, file?: File) => {
    if (!file) return;
    const current = ++inputGeneration.current[side];
    try {
      if (!file.name.toLowerCase().endsWith(".txt")) throw new Error("Choose a .txt file.");
      if (file.size > limit.bytes) throw new Error(`Choose a file no larger than ${formatSize(limit.bytes)}.`);
      const value = new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer());
      if (current === inputGeneration.current[side]) edit(value,side);
    } catch (err) {
      if (current === inputGeneration.current[side]) setError(err instanceof TypeError ? "This file is not valid UTF-8 text." : (err as Error).message);
    }
  };
  const paste = async (side: number) => {
    const current = ++inputGeneration.current[side];
    try {
      const value = await navigator.clipboard.readText();
      if (current === inputGeneration.current[side]) edit(value,side);
    } catch { setNotice("Use Ctrl+V or the device paste menu in the text box."); }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(result?.output ?? ""); setNotice("Copied."); }
    catch { setNotice("Clipboard access is unavailable. Download the result instead."); }
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([result?.output ?? ""],{ type:"text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href=url; link.download=tool.slug+(compare ? ".diff" : ".txt"); link.click();
    window.setTimeout(() => URL.revokeObjectURL(url),1000);
  };
  const update = <K extends keyof Options>(key: K,value: Options[K]) => {
    stop();
    setOptions((old) => ({...old,[key]:value}));
  };
  const input = (side: number,label: string) => (
    <section className={styles.pane}>
      <label className={styles.inputHeading} htmlFor={`text-input-${side}`}><FileText size={18} aria-hidden="true" />{label}</label>
      <div className={styles.toolbar}>
        <button type="button" className={button} onClick={()=>void paste(side)}><ClipboardPaste size={15} aria-hidden="true" />Paste</button>
        <label className={button}><Upload size={15} aria-hidden="true" />Upload .txt<input type="file" accept=".txt,text/plain"
          aria-label={`Upload ${label.toLowerCase()} text`} onChange={(e)=>{void read(side,e.target.files?.[0]);e.target.value="";}} /></label>
        <button type="button" className={button} onClick={()=>edit(compare ? side ? "The quick red fox.\nA changed line." : "The quick brown fox.\nAn original line."
          : counting ? sample : search ? "the cat sat on the cat mat" : lineSample,side)}><FlaskConical size={15} aria-hidden="true" />Sample Text</button>
        <button type="button" className={button} onClick={()=>edit("",side)}><Eraser size={15} aria-hidden="true" />Clear</button>
      </div>
      <textarea id={`text-input-${side}`} spellCheck={false} value={side ? modified : text}
        onChange={(e)=>edit(e.target.value,side)} placeholder="Enter text here…" />
      {(side ? changedStats : inputStats) && <p className={styles.inputStats}>{side ? changedStats : inputStats}</p>}
    </section>
  );
  const setting = ([key,label,values]: Field) => (
    <label key={key} className={typeof options[key] === "boolean" ? styles.check : styles.field}>
      {typeof options[key] === "boolean" ? <>
        {label}<input type="checkbox" role="switch" checked={options[key] as boolean} onChange={(e)=>update(key,e.target.checked)} />
      </> : <>{label}{values ? <select aria-label={label} value={String(options[key])} onChange={(e)=>update(key,e.target.value)}>
        {values.map((value)=>{
          const [val,title] = value.split(":");
          return <option key={val} value={val}>{title ?? val}</option>;
        })}
      </select> : key === "rules" ? <textarea rows={3} value={options.rules} onChange={(e)=>update("rules",e.target.value)} />
        : <input type={typeof options[key] === "number" ? "number" : "text"} value={String(options[key])} min={0}
          onChange={(e)=>update(key,typeof options[key] === "number" ? Math.max(0, Math.trunc(Number(e.target.value) || 0)) : e.target.value)} />}
      </>}
    </label>
  );
  const differences = result?.rows?.reduce<number[]>((items,row,index) => {
    if (row.kind !== "same") items.push(index);
    return items;
  },[]) ?? [];
  const view = result?.rows?.map((row,index)=>({row,index})).filter(({row})=>!options.onlyChanges || row.kind!=="same") ?? [];
  const navigate = (delta:number) => {
    if (!differences.length) return;
    const next = (difference + delta + differences.length) % differences.length;
    setDifference(next);
    setPage(Math.floor(view.findIndex(({index})=>index===differences[next])/100));
  };
  const searchPreview = () => {
    if (!result?.matches?.length) return null;
    let end=0;
    return <section><h3>Match preview</h3><pre className={styles.preview}>
      {result.matches.map((span,index)=>{
        const from = text.slice(end,span.start);
        end = span.end;
        return <span key={index}>{from}<mark ref={index===match ? activeMatch : undefined}>{text.slice(span.start,Math.min(span.end,PREVIEW_LIMIT)) || "▏"}</mark></span>;
      })}
      {text.slice(end,PREVIEW_LIMIT)}
    </pre>{text.length>PREVIEW_LIMIT && <p>Preview shows the first 24,000 UTF-16 units.</p>}</section>;
  };
  const outputTools = result && <div className={styles.toolbar}>
    {(!counting || size.large) && <button type="button" className={button} onClick={()=>void copy()}><Copy size={15} aria-hidden="true" />Copy {compare ? "unified diff" : "result"}</button>}
    <button type="button" className={button} onClick={download}><Download size={15} aria-hidden="true" />Download {compare ? ".diff" : ".txt"}</button>
    {!compare && !counting && <button type="button" className={button} onClick={()=>edit(result.output,0)}><ArrowLeftRight size={15} aria-hidden="true" />Use result as input</button>}
  </div>;
  const stats = Object.entries(result?.stats ?? {});
  const primaryStats = tool.id === "character-counter"
    ? stats.filter(([name]) => ["With spaces", "Without spaces", "Letters"].includes(name))
    : tool.id === "word-counter" ? stats.filter(([name]) =>
      ["Words", "Characters", "Sentences", "Paragraphs", "Reading minutes", "Speaking minutes"].includes(name))
    : stats.slice(0,3);
  const secondaryStats = stats.filter(([name]) => !primaryStats.some(([primary]) => primary === name));
  const statCards = (entries: typeof stats) => <div className={`${styles.stats} zw-metrics`}>{entries.map(([name,value]) =>
    <div key={name}><span className={styles.statIcon}>{metricIcon(name)}</span><strong>{value}</strong><span>{name}</span></div>)}</div>;
  const resultContent = <>
    <h2 className={styles.resultHeading}><BarChart3 size={18} aria-hidden="true" />{compare ? "Differences" : "Result"}</h2>
    {!counting && !compare && <><textarea aria-label="Output" readOnly value={result?.output.slice(0,PREVIEW_LIMIT) ?? ""} />
      {(result?.output.length ?? 0)>PREVIEW_LIMIT && <p>Preview shows the first 24,000 UTF-16 units. Copy or download the full result.</p>}</>}
    {result && (counting ? <>{statCards(primaryStats)}
      {secondaryStats.length > 0 && <details className={styles.secondaryStats}><summary>More statistics</summary>{statCards(secondaryStats)}</details>}
    </> : <dl className={styles.inlineStats}>{stats.map(([name,value]) =>
      <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>)}
    {tool.id==="word-counter" && options.goal>0 && <progress aria-label="Word goal" max={options.goal} value={Number(result?.stats.Words ?? 0)} />}
    {search && searchPreview()}
    {compare && result && <><div className={styles.toolbar}>
      <button className={button} type="button" onClick={()=>navigate(-1)} disabled={!differences.length}>Previous difference</button>
      <button className={button} type="button" onClick={()=>navigate(1)} disabled={!differences.length}>Next difference</button>
      <span>{differences.length ? `${difference+1} of ${differences.length}` : "No differences"}</span>
    </div>{view.slice(page*100,page*100+100).map(({row,index})=><DiffLine key={index} row={row}
      side={layout==="side"} granularity={options.granularity} current={differences[difference]===index} />)}
    {view.length>100 && <div className={styles.toolbar}>
      <button type="button" className={button} disabled={!page} onClick={()=>setPage(page-1)}>Previous page</button>
      <span>Page {page+1} / {Math.ceil(view.length/100)}</span>
      <button type="button" className={button} disabled={(page+1)*100>=view.length} onClick={()=>setPage(page+1)}>Next page</button>
    </div>}</>}
    {result?.detail?.map((line,index)=><p key={index}><mark>{line}</mark></p>)}
    {!!result?.frequencies?.length && <table className={styles.frequency}><caption>Up to 50 most frequent items</caption><thead><tr><th>Item</th><th>Count</th><th>Density</th></tr></thead>
      <tbody>{result.frequencies.map(({value,count,density})=><tr key={value}><td>{value.trim()?value:JSON.stringify(value)}</td><td>{count}</td><td>{density}%</td></tr>)}</tbody></table>}
    {result?.warning && <p role="status">{result.warning}</p>}
    {outputTools}
  </>;
  return <>
  <div className={`${styles.workspace} ${styles.textWorkspace} zw-flow`}>
    <section className={`zd-tool-card ${styles.workCard} zw-primary`}>
      <div className={compare ? styles.compareInputs : styles.single}>{input(0,compare ? "Original" : "Input Text")}{compare && input(1,"Changed")}</div>
      {compare && <div className={styles.toolbar}>
        <button type="button" className={button} onClick={()=>{edit(modified,0);edit(text,1);}}><ArrowLeftRight size={15} aria-hidden="true" />Swap inputs</button>
        <button type="button" className={button} onClick={()=>{edit("",0);edit("",1);}}><Eraser size={15} aria-hidden="true" />Clear both</button>
      </div>}
      <ToolWorkspaceTarget/>
      {!counting && <section className={`${styles.result}${!compare ? ` ${styles.editableResult}` : ""}`} aria-label="Results">{resultContent}</section>}
    </section>
    <ToolSettingsSidebar className={`zd-tool-card ${styles.settings}`} title="Text Options">
      {mode && <fieldset className={styles.modeGroup}>
        <legend>Mode</legend>
        {mode.cards.map(([value,title,description]) => <label key={value} className={styles.modeCard}>
          <input type="radio" name={`${tool.id}-mode`} checked={String(options[mode.key]) === value}
            onChange={() => update(mode.key, mode.key === "join" ? value === "true" : value)} />
          <span><strong>{title}</strong><small>{description}</small></span>
        </label>)}
      </fieldset>}
      {visibleModes && fields[tool.id].filter(([key])=>key === mode?.key).map(([key,label,values])=>
        setting([key, tool.id === "case-converter" ? "More cases" : label, values]))}
      <h2 className={styles.settingsHeading}><Settings2 size={18} aria-hidden="true" />{search ? "Find and replace" : "Options"}</h2>
      {tool.id==="character-counter" && <label className={styles.field}>Limit preset
        <select value={[280,160,60].includes(options.limit) ? String(options.limit) : ""}
          onChange={(event)=>update("limit",Number(event.target.value))}>
          <option value="">Custom or no limit</option>
          <option value="280">X · 280</option>
          <option value="160">SMS or meta description · 160</option>
          <option value="60">SEO title · 60</option>
        </select>
      </label>}
      {fields[tool.id].filter(([key])=>essentials[tool.id].includes(key) && relevant(key,options)
        && (key !== "delimiter" || (tool.id === "text-sorter" ? options.items === "custom"
          : options.operation === "split" || (options.operation === "join" && options.splitBy === "custom")))
        && (key !== "separator" || (tool.id === "text-sorter" ? options.sortSeparator === "custom"
          : options.operation === "join" && options.joinSeparator === "custom"))
        && ((key !== "splitBy" && key !== "joinSeparator") || options.operation === "join")
        && (key !== "start" || options.operation === "number")
        && (key !== "width" || options.operation === "wrap")).map(setting)}
      {compare && <label className={styles.field}>Display<select value={layout} onChange={(e)=>setLayout(e.target.value)}>
        <option value="side">Side by side</option><option value="inline">Inline</option></select></label>}
      <details><summary>More options</summary>
        {fields[tool.id].filter(([key, , choices])=>!essentials[tool.id].includes(key) && relevant(key,options)
          && (key !== mode?.key || (!visibleModes && (choices?.length ?? 0) > mode.cards.length)))
          .map((field)=>setting(field[0] === mode?.key ? [field[0],"All modes",field[2]] : field))}
        {!compare && !search && !counting && setting(["eol","Output line endings",["LF","CRLF"]])}
        <button className={button} type="button" onClick={()=>{setOptions({...baseOptions.current});setLayout("side");}}><Eraser size={15} aria-hidden="true" />Reset settings</button>
      </details>
      <p>Up to {formatSize(limit.bytes)}{compare ? " per side" : ""}. {size.large ? "Large input. Select Run to process." : "Updates as you type."}</p>
      <ToolWorkspaceAction><div className={styles.toolbar}>
        <button type="button" className={`btn-cyan ${styles.primary}`}
          onClick={()=> counting && !size.large ? void copy() : search ? run("all") : run()}
          disabled={busy || size.largest>limit.bytes || (counting && !size.large && !result)
            || (search && !options.search && !options.rules)}>
          {counting && !size.large ? "Copy result" : search ? "Replace all" : compare ? "Compare"
            : tool.id === "text-sorter" ? "Sort" : tool.id === "text-formatter" ? "Format"
            : tool.id === "case-converter" ? "Convert" : "Run"}
        </button>
        {busy && <button type="button" className={button} onClick={()=>{stop();setBusy(false);setNotice("Processing cancelled.");}}>Cancel</button>}
      </div>
      {search && <div className={styles.toolbar}>
        <button className={button} type="button" disabled={busy || !result?.matches?.length} onClick={()=>run("next",match)}>Replace next</button>
        {size.large && <button className={button} type="button" disabled={busy} onClick={()=>run()}>Find matches</button>}
        {[-1,1].map((delta)=><button key={delta} type="button" className={button} disabled={!result?.matches?.length}
          onClick={()=>{const count=result?.matches?.length ?? 1;setMatch((match+delta+count)%count);
            requestAnimationFrame(()=>activeMatch.current?.scrollIntoView({block:"nearest"}));}}>{delta===1 ? "Next match" : "Previous match"}</button>)}
        <button type="button" className={button} disabled={!history.length || busy} onClick={()=>{
          setResult(history.at(-1));setHistory(history.slice(0,-1));
        }}>Undo</button>
      </div>}</ToolWorkspaceAction>
      <p className={styles.status} aria-live="polite">{busy ? "Processing…" : notice}</p>
      {error && <p role="alert" className={styles.error}>{error}</p>}
    </ToolSettingsSidebar>
  </div>
  {counting && <section className={`zd-tool-card ${styles.countResults}`} aria-label="Live statistics">{resultContent}</section>}
  <ToolWorkspaceInformation>
    <ToolInfoBlock title="How it works" items={[tool.tip]} variant="notes" />
    <ToolInfoBlock title="Privacy & Security" items={["Text is processed locally in your browser.", "Your text is never uploaded to ZipDrop servers.", "No server-side text storage is required."]} variant="privacy" />
  </ToolWorkspaceInformation>
  </>;
}

function DiffLine({row,side,granularity,current}: {row:DiffRow;side:boolean;granularity:string;current:boolean}) {
  const edits = row.kind==="change" ? inlineEdits(row.before ?? "", row.after ?? "",granularity) : null;
  const content = (pane:"before"|"after") => edits
    ? edits.filter((edit)=>edit.kind!==(pane==="before"?"add":"remove")).map((edit,i)=>edit.kind==="same"
      ? <span key={i}>{edit.value}</span> : <mark key={i}>{edit.value}</mark>)
    : row[pane];
  return <div className={`${styles.diff} ${side ? styles.side : ""} ${current ? styles.current : ""}`}>
    {(side || row.kind!=="add") && <pre data-change={row.kind==="same"?"same":"remove"}>{row.before!==undefined
      ? <><span aria-hidden="true">{row.kind==="same" ? "  " : "− "}</span>{content("before")}</> : null}</pre>}
    {(side || row.kind!=="same") && (side || row.kind!=="remove") &&
      <pre data-change={row.kind==="same"?"same":"add"}>{row.after!==undefined
        ? <><span aria-hidden="true">{row.kind==="same" ? "  " : "+ "}</span>{content("after")}</> : null}</pre>}
  </div>;
}
