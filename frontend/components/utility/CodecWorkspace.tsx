"use client";
import { ToolWorkspaceAction, ToolWorkspaceTarget } from "@/components/tool/ToolWorkspaceFrame";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, ClipboardPaste, Copy, Download, Eraser, FileText, FileUp, LoaderCircle } from "lucide-react";
import {
  inputLimit, LIVE_LIMIT, PREVIEW_LIMIT, processCodec, readTextFile,
  type CodecId, type CodecJob, type CodecOptions, type CodecResult,
} from "@/lib/utility/codec";
import { Modes, Statistics, styles, Toggle, UtilitySettingsHeading, UtilityWorkspace } from "./UtilityWorkspace";
import ToolUploadArea from "@/components/tool/ToolUploadArea";
import extra from "./utility.module.css";
import ui from "./utilityStandard.module.css";
import { formatBytes } from "./files";

const choices: Record<CodecId, readonly (readonly [CodecOptions["mode"], string, string])[]> = {
  "base64-encode":[["text","Text","Encode what you type or paste."],["file","File","Encode the original file bytes."]],
  "base64-decode":[["text","Text","Show decoded UTF-8 text."],["file","File","Download the decoded bytes."]],
  "url-encode":[["text","Encode text","Encode a query value or path segment."],["full","Encode full URL","Preserve URL syntax such as : / ? & =."]],
  "url-decode":[["text","Decode text","Decode percent escapes."],["query","Split query string","List parameter names and values."]],
};
const samples: Record<CodecId, string> = {
  "base64-encode":"Café • مرحبًا • 🌍",
  "base64-decode":"Q2Fmw6kg8J+MjQ==",
  "url-encode":"Café & tea / 🌍",
  "url-decode":"caf%C3%A9%20%26%20tea",
};
const imageExtensions: Record<string, string> = {"image/png":"png","image/jpeg":"jpg","image/gif":"gif","image/webp":"webp"};
const initialOptions: CodecOptions = {
  mode:"text", urlSafe:false, wrap:false, dataUri:false, whitespace:true, plus:false, lines:false, repeat:false,
};
const button = "btn-ghost";

function RasterPreview({bytes, mime}: {bytes: NonNullable<CodecResult["bytes"]>; mime: string}) {
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const element = image.current;
    if (!element) return;
    const url = URL.createObjectURL(new Blob([bytes], {type:mime}));
    element.hidden = false;
    element.src = url;
    return () => URL.revokeObjectURL(url);
  }, [bytes, mime]);
  // eslint-disable-next-line @next/next/no-img-element -- Local blob URLs never use the image optimizer.
  return <img ref={image} className={extra.image} alt="Preview of decoded raster image" onError={event => {event.currentTarget.hidden = true;}} />;
}

export default function CodecWorkspace({id, tip}: {id: CodecId; tip: string}) {
  const [options, setOptions] = useState(initialOptions);
  const [input, setInput] = useState("");
  const [file, setFile] = useState<File>();
  const [result, setResult] = useState<CodecResult>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [previewImages, setPreviewImages] = useState(true);
  const [run, setRun] = useState(0);
  const sequence = useRef(0);
  const fileRead = useRef(0);
  const enc64 = id === "base64-encode", dec64 = id === "base64-decode", encUrl = id === "url-encode";
  const useFile = enc64 && options.mode === "file";
  const limit = inputLimit(id);
  const activeInput = useFile ? "" : input;
  const activeFile = useFile ? file : undefined;
  const action = enc64 || encUrl ? "Encode" : "Decode";

  useEffect(() => {
    const token = sequence.current;
    let worker: Worker | undefined;
    let cancelled = false;
    if (!activeInput && !activeFile) return;
    const finish = (message: {result?: CodecResult; error?: string}) => {
      if (cancelled || sequence.current !== token) return;
      worker?.terminate();
      setResult(message.result);
      setError(message.error ?? "");
      setBusy(false);
    };
    const timer = window.setTimeout(() => {
      const job: CodecJob = {id, options, input:activeInput, file:activeFile};
      setBusy(true);
      if (activeFile || activeInput.length > LIVE_LIMIT) {
        try {
          worker = new Worker(new URL("../../workers/utility.worker.ts", import.meta.url));
          worker.onmessage = ({data}) => finish(data);
          worker.onerror = () => finish({error:"Could not process this input in the browser worker."});
          worker.postMessage(job);
        } catch { finish({error:"This browser could not start the processing worker."}); }
      } else void processCodec(job).then(result => finish({result}),
        error => finish({error: error instanceof Error ? error.message : "Processing failed."}));
    }, 180);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      worker?.terminate();
    };
  }, [activeFile, activeInput, id, options, run]);

  const invalidate = () => {
    sequence.current++;
    setResult(undefined);
    setError("");
    setBusy(false);
  };

  const update = <K extends keyof CodecOptions>(key: K, value: CodecOptions[K]) => {
    if (options[key] === value) return;
    invalidate();
    fileRead.current++;
    setNotice("");
    setOptions(current => ({...current, [key]:value}));
  };
  const edit = (value: string) => {
    fileRead.current++;
    if (value.length > limit) { setNotice(`Input exceeds ${limit.toLocaleString()} bytes.`); return; }
    if (value !== input) invalidate();
    setNotice("");
    setInput(value);
  };
  const paste = async () => {
    const token = ++fileRead.current;
    try {
      const value = await navigator.clipboard.readText();
      if (token === fileRead.current) edit(value);
    } catch { if (token === fileRead.current) setNotice("Use your device’s paste command in the input box."); }
  };
  const upload = async (chosen?: File) => {
    if (!chosen) return;
    const token = ++fileRead.current;
    setNotice("");
    if (chosen.size > limit) { setNotice(`Choose a file under or equal to ${limit.toLocaleString()} bytes.`); return; }
    if (useFile) { invalidate(); setFile(chosen); return; }
    try {
      const text = await readTextFile(chosen, limit);
      if (token === fileRead.current) edit(text);
    } catch (error) { if (token === fileRead.current) setNotice((error as Error).message); }
  };
  const copy = async () => {
    if (result?.text === undefined) return;
    try { await navigator.clipboard.writeText(result.text); setNotice("Copied."); }
    catch { setNotice("Clipboard access is unavailable. Download the full result instead."); }
  };
  const download = () => {
    if (!result) return;
    const extension = result.bytes ? imageExtensions[result.mime ?? ""] ?? "bin" : result.rows ? "json" : "txt";
    const blob = new Blob([result.bytes ?? result.text ?? ""], {
      type: result.bytes ? "application/octet-stream" : "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url; link.download = `${id}.${extension}`; link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const settings = <div className={ui.settings}>
    <Modes value={options.mode} choices={choices[id]} onChange={value => update("mode", value)} />
    <UtilitySettingsHeading>{enc64 ? "Encoding Options" : encUrl ? "Encoding Options" : "Decoding Options"}</UtilitySettingsHeading>
    {enc64 && <>
      <Toggle label="URL-safe Base64" checked={options.urlSafe} onChange={value => update("urlSafe", value)} />
      <Toggle label="Break lines every 76 characters" checked={options.wrap} onChange={value => update("wrap", value)} />
      {!options.urlSafe && !options.wrap && <Toggle label="Add data URI prefix" checked={options.dataUri} onChange={value => update("dataUri", value)} />}
    </>}
    {dec64 && <>
      <Toggle label="Ignore spaces and line breaks" checked={options.whitespace} onChange={value => update("whitespace", value)} />
      <Toggle label="Accept URL-safe Base64" checked={options.urlSafe} onChange={value => update("urlSafe", value)} />
      {options.mode === "file" && <Toggle label="Preview raster images" checked={previewImages} onChange={setPreviewImages} />}
    </>}
    {encUrl && <>
      {options.mode === "text" && <Toggle label="Use + for spaces (form data)" checked={options.plus} onChange={value => update("plus", value)} />}
      <Toggle label="Encode each line separately" checked={options.lines} onChange={value => update("lines", value)} />
    </>}
    {id === "url-decode" && <>
      <Toggle label="Treat + as space" checked={options.plus} onChange={value => update("plus", value)} />
      <details><summary>Advanced options</summary>
        <Toggle label="Decode repeatedly (up to 5 passes)" checked={options.repeat} onChange={value => update("repeat", value)} />
      </details>
    </>}
    <p>Input limit {limit.toLocaleString()} bytes.</p>
    <ToolWorkspaceAction><div className={ui.generate}>
      <button type="button" className={`btn-cyan ${styles.primary}`} disabled={busy || (!activeInput && !activeFile)}
        onClick={() => {invalidate(); setRun(value => value + 1);}}>{busy?<LoaderCircle size={17} aria-hidden="true"/>:<ArrowRight size={17} aria-hidden="true"/>}{action}</button>
    </div></ToolWorkspaceAction>
    <p role="status" className={styles.status}>{busy ? "Processing…" : notice}</p>
    {error && <p role="alert" className={styles.error}>{error}</p>}
  </div>;
  const inputLabel = dec64 ? "Base64 Input" : id === "url-decode" ? "Encoded Input" : "Input Text";
  const output = result?.text ?? "";
  return <UtilityWorkspace tip={tip} importSources={enc64} customActionTarget settings={settings} className={ui.workspace}>
    <section className={`${styles.pane} ${ui.codec}`}>
      {useFile ? <>
        <div className={ui.upload}>
          <ToolUploadArea label="Drag and drop a file" subLabel="Encode the original file bytes."
            icon={<FileUp size={24} aria-hidden="true"/>} onFileSelect={files => {void upload(files?.[0]);}}
            browseLabel="Choose File" dropContent={<><span className={ui.dropIcon}><FileUp size={24} aria-hidden="true"/></span>
              <strong>Drag and drop a file</strong><small>Encode the original file bytes.</small><span className={`btn-cyan ${ui.browse}`}>Choose File</span></>}
            maxFileSize={limit} formatBytes={formatBytes}>
          </ToolUploadArea>
        </div>
        {file && <div className={extra.fileRow}><span><strong>{file.name}</strong> · {formatBytes(file.size)}</span>
          <button type="button" className={button} onClick={() => {invalidate(); setFile(undefined); setNotice("");}}>Clear</button>
        </div>}
      </> : <>
        <label htmlFor="utility-input">{inputLabel}</label>
        <div className={`${styles.toolbar} ${ui.toolbar}`}>
          <button type="button" className={button} onClick={() => void paste()}><ClipboardPaste size={16} aria-hidden="true"/>Paste</button>
          <label className={button}><FileUp size={16} aria-hidden="true"/>Upload .txt
            <input type="file" accept=".txt,text/plain" aria-label="Upload text"
              onChange={event => {void upload(event.target.files?.[0]); event.target.value = "";}} />
          </label>
          <button type="button" className={button} onClick={() => edit(samples[id])}><FileText size={16} aria-hidden="true"/>Sample text</button>
          <button type="button" className={button} onClick={() => edit("")}><Eraser size={16} aria-hidden="true"/>Clear</button>
        </div>
        <textarea id="utility-input" value={input} onChange={event => edit(event.target.value)} spellCheck={false} />
      </>}
    </section>
    <ToolWorkspaceTarget/>
    <section className={`${styles.result} ${styles.editableResult} ${ui.codec}`} aria-label="Results">
      <h2>Result</h2>
      {result?.rows ? <>
        <div className={extra.tableWrap}>
          <table className={ui.dataTable} aria-label="Query parameters">
            <thead><tr><th scope="col">Parameter</th><th scope="col">Value</th></tr></thead>
            <tbody>{result.rows.slice(0, 200).map(([name, value], index) =>
              <tr key={index}><td>{name}</td><td>{value}</td></tr>)}</tbody>
          </table>
        </div>
        {result.rows.length > 200 && <p>Showing 200 rows. Copy or download the complete JSON result.</p>}
      </> : result?.bytes ? <>
        <div className={ui.resultHeader}><p>Decoded file ready to download.</p></div>
        {previewImages && result.mime && <RasterPreview bytes={result.bytes} mime={result.mime} />}
      </> : <textarea aria-label="Output" readOnly value={output.slice(0, PREVIEW_LIMIT)} />}
      {!result?.rows && output.length > PREVIEW_LIMIT && <p>Preview limited to 24,000 characters. Copy or download the full result.</p>}
      {result && <>
        <Statistics entries={result.stats} />
        <div className={`${styles.toolbar} ${ui.toolbar}`}>
          {result.text !== undefined && <button type="button" className={button} onClick={() => void copy()}><Copy size={16} aria-hidden="true"/>Copy</button>}
          <button type="button" className={button} onClick={download}>
            <Download size={16} aria-hidden="true"/>{result.bytes ? "Download file" : result.rows ? "Download .json" : "Download .txt"}
          </button>
          {result.text !== undefined && !result.rows && <button type="button" className={button} onClick={() => {
            if (output.length > limit || new Blob([output]).size > limit) {
              setNotice("This output exceeds the input limit. Copy or download it instead.");
            } else {
              if (useFile) update("mode", "text");
              edit(output);
            }
          }}>Use result as input</button>}
        </div>
      </>}
    </section>
  </UtilityWorkspace>;
}
