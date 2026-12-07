import { linesOf } from "./analyze";
import { boundedJoin } from "./transform";
import type { DiffRow, Options, Result } from "./types";

type Edit = { kind: "same" | "remove" | "add"; value: string };
function diff(a: string[], b: string[], key: (s: string) => string, cells: number) {
  const x = a.map(key), y = b.map(key);
  let start = 0, end = 0;
  while (start < Math.min(x.length,y.length) && x[start] === y[start]) start++;
  while (end < Math.min(x.length,y.length) - start &&
         x[x.length-1-end] === y[y.length-1-end]) end++;
  const n = x.length-start-end, m = y.length-start-end;
  const edits: Edit[] = a.slice(0,start).map((value) => ({ kind: "same", value }));
  const coarse = (n + 1) * (m + 1) > cells;
  if (coarse || !n || !m) {
    for (let i=0;i<n;i++) edits.push({kind:"remove",value:a[start+i]});
    for (let j=0;j<m;j++) edits.push({kind:"add",value:b[start+j]});
  } else {
    const stride = m+1, dp = new Uint32Array((n+1)*stride);
    for (let i=n-1;i>=0;i--) for (let j=m-1;j>=0;j--) {
      const at = i*stride+j;
      dp[at] = x[start+i] === y[start+j] ? 1+dp[at+stride+1] : Math.max(dp[at+stride],dp[at+1]);
    }
    let i=0,j=0;
    while (i<n || j<m) {
      if (i<n && j<m && x[start+i] === y[start+j]) { edits.push({kind:"same",value:a[start+i]}); i++;j++; }
      else if (i<n && (j===m || dp[(i+1)*stride+j] >= dp[i*stride+j+1])) edits.push({kind:"remove",value:a[start+i++]});
      else edits.push({kind:"add",value:b[start+j++]});
    }
  }
  for (let i=a.length-end;i<a.length;i++) edits.push({ kind:"same",value:a[i] });
  return { edits, coarse };
}

export function compareTexts(original: string, modified: string, o: Options): Result {
  const split = (s: string) => {
    const parts = o.ignoreEol ? linesOf(s) : (s ? s.split("\n") : []);
    return o.ignoreBlank ? parts.filter((line) => line.trim()) : parts;
  };
  const a = split(original), b = split(modified);
  const key = (s: string) => {
    const value = o.ignoreSpace ? s.trim().replace(/\s+/gu," ") : s;
    return o.sensitive ? value.toLocaleLowerCase(o.locale || undefined) : value;
  };
  const { edits, coarse } = diff(a,b,key,2_000_000);
  let added = 0, removed = 0, changed = 0, same = 0;
  const rows: DiffRow[] = [];
  for (let index=0;index<edits.length;) {
    const edit = edits[index++];
    if (edit.kind === "same") { rows.push({ kind:"same", before:edit.value, after:edit.value }); same++; continue; }
    const remove: string[] = [], add: string[] = [];
    let next: Edit | undefined = edit;
    while (next && next.kind !== "same") {
      (next.kind === "remove" ? remove : add).push(next.value);
      next = edits[index++];
    }
    if (next?.kind === "same") index--;
    changed += Math.min(remove.length,add.length);
    added += Math.max(0,add.length-remove.length);
    removed += Math.max(0,remove.length-add.length);
    for (let i=0;i<Math.max(remove.length,add.length);i++)
      rows.push({kind: i>=add.length ? "remove" : i>=remove.length ? "add" : "change",before:remove[i],after:add[i]});
  }
  // Export an exact patch from the unfiltered inputs. Ignore settings apply
  // only to the visual comparison.
  const rawA = patchLines(original), rawB = patchLines(modified);
  const exact = diff(rawA,rawB,(s)=>s,2_000_000).edits;
  const output = original === modified ? "" : unified(exact, Math.max(0, Math.min(20,o.context)));
  return { output, stats: { Added: added, Removed: removed, Changed: changed,
    "Line similarity": `${a.length+b.length ? Math.round(200*same/(a.length+b.length)) : 100}%` },
    rows, warning: coarse ? "A large changed region is displayed as a block. The exported patch still contains every change." : undefined };
}

export function inlineEdits(a: string,b: string,granularity: string) {
  if (granularity === "line" || a.length + b.length > 4000) return null;
  const parts = (s: string) => granularity === "word" ? s.match(/\s+|[^\s]+/gu) ?? []
    : Array.from(new Intl.Segmenter(undefined,{granularity:"grapheme"}).segment(s), (p)=>p.segment);
  return diff(parts(a),parts(b),(v)=>v,80_000).edits;
}

function patchLines(value: string) {
  return value.match(/[^\n]*\n|[^\n]+$/g) ?? [];
}

function unified(edits: Edit[], context: number) {
  const ranges: [number,number][] = [];
  for (let i=0;i<edits.length;i++) {
    if (edits[i].kind === "same") continue;
    const start = Math.max(0,i-context), end = Math.min(edits.length,i+context+1);
    const prev = ranges.at(-1);
    if (prev && start <= prev[1]) prev[1] = end;
    else ranges.push([start,end]);
  }
  if (!ranges.length) return "";
  const result = ["--- original\n","+++ modified\n"];
  let old = 0, fresh = 0, cursor = 0;
  for (const [start,end] of ranges) {
    while (cursor < start) {
      const kind = edits[cursor++].kind;
      old += Number(kind !== "add"); fresh += Number(kind !== "remove");
    }
    const oldStart = old, freshStart = fresh, chunk: string[] = [];
    while (cursor < end) {
      const {kind,value} = edits[cursor++];
      old += Number(kind !== "add"); fresh += Number(kind !== "remove");
      chunk.push((kind==="add" ? "+" : kind==="remove" ? "-" : " ") + value +
        (value.endsWith("\n") ? "" : "\n\\ No newline at end of file\n"));
    }
    const a = old-oldStart, b = fresh-freshStart;
    result.push(`@@ -${oldStart+Number(a>0)},${a} +${freshStart+Number(b>0)},${b} @@\n`,...chunk);
  }
  return boundedJoin(result,"");
}
