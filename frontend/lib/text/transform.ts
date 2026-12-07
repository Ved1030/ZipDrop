import { linesOf, normalize } from "./analyze";
import { OUTPUT_LIMIT } from "./limits";
import type { Options, Result, ToolId } from "./types";

const words = /[\p{L}\p{M}\p{N}]+(?:['’][\p{L}\p{M}\p{N}]+)*/gu;
const smallWords = /^(?:a|an|and|as|at|but|by|for|in|of|on|or|the|to|vs)$/iu;
const escaped = (s: string) => s.replace(/\\r/g, "\r").replace(/\\n/g, "\n").replace(/\\t/g, "\t");
const joinSeparators = new Map([
  ["comma-space", ", "], ["comma", ","], ["semicolon", ";"], ["space", " "], ["newline", "\n"],
  ["hyphen", "-"], ["tab", "\t"],
]);
const splitDelimiters = new Map([
  ["lines", "\n"], ["words", " "], ["commas", ","], ["tabs", "\t"], ["semicolons", ";"],
]);

function splitItems(text: string, mode: string, customDelimiter: string) {
  const delimiter = mode === "custom" ? customDelimiter : splitDelimiters.get(mode) ?? "\n";
  if (!delimiter) throw new Error("Enter a custom delimiter.");
  const items = mode === "words" ? text.match(/\S+/gu) ?? []
    : text ? (mode === "lines" ? normalize(text) : text).split(delimiter) : [];
  return { items, delimiter };
}

function outputSeparator(mode: string, inputDelimiter: string, customSeparator: string) {
  if (mode === "same") return inputDelimiter;
  return joinSeparators.get(mode) ?? escaped(customSeparator);
}
export function boundedJoin(items: Iterable<string>, separator: string) {
  const output: string[] = [];
  let size = 0;
  for (const item of items) {
    size += item.length + (output.length ? separator.length : 0);
    if (size > OUTPUT_LIMIT) throw new Error("The output exceeds the 20 MB safety limit.");
    output.push(item);
  }
  return output.join(separator);
}

export function convertCase(text: string, o: Options): string {
  const locale = o.locale || undefined;
  const upper = (word: string) => word.toLocaleUpperCase(locale);
  const lower = (word: string) => word.toLocaleLowerCase(locale);
  const acronym = (word: string) => o.acronyms && word.length > 1 && upper(word) === word && lower(word) !== word;
  const cap = (word: string) => acronym(word) ? word : word.replace(/^[\s\S]/u, upper);
  const convert = (value: string) => {
    switch (o.casing) {
      case "upper": return upper(value);
      case "lower": return lower(value);
      case "inverse": return value.replace(/\p{L}/gu, (c) => c === upper(c) ? lower(c) : upper(c));
      case "alternating": {
        let i = 0;
        return value.replace(/\p{L}/gu, (c) => i++ % 2 ? lower(c) : upper(c));
      }
      case "sentence": {
        const segmenter = new Intl.Segmenter(locale, { granularity: "sentence" });
        return boundedJoin(Array.from(segmenter.segment(value), ({ segment }) => {
          let first = true;
          return segment.replace(words, (word) => {
            const isFirst = first;
            first = false;
            return acronym(word) ? word : isFirst ? cap(lower(word)) : lower(word);
          });
        }), "");
      }
      case "title":
      case "capitalize": {
        const last = [...value.matchAll(words)].at(-1)?.index;
        let first = true;
        return value.replace(words, (word, index: number) => {
          const skip = o.casing === "title" && o.smallWords && !first && index !== last && smallWords.test(word);
          first = false;
          return acronym(word) ? word : skip ? lower(word) : cap(lower(word));
        });
      }
      default: {
        const parts = value.replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, "$1 $2")
          .replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, "$1 $2").match(words) ?? [];
        if (o.casing === "constant") return parts.map(upper).join("_");
        if (o.casing === "snake" || o.casing === "kebab") return parts.map(lower).join(o.casing === "snake" ? "_" : "-");
        return parts.map((w, i) => o.casing === "camel" && i === 0 ? lower(w) : acronym(w) ? w : cap(lower(w))).join("");
      }
    }
  };
  return o.perLine ? boundedJoin(linesOf(text).map(convert), "\n") : convert(text);
}

export function cleanSpaces(text: string, o: Options) {
  if (o.tabs && o.tabWidth > 1) {
    let tabs = 0;
    const pattern = /\t/g;
    while (pattern.test(text)) tabs++;
    if (text.length + tabs * (Math.min(16,o.tabWidth)-1) > OUTPUT_LIMIT)
      throw new Error("Expanding these tabs would exceed the output limit.");
  }
  const lines = linesOf(text).map((source) => {
    let line = source;
    if (o.nbsp) line = line.replace(/[\u00a0\u202f]/g, " ");
    if (o.zeroWidth) line = line.replace(/\u200b/g, "");
    const indent = o.indent ? line.match(/^[ \t]*/)?.[0] ?? "" : "";
    line = line.slice(indent.length);
    const tabs = " ".repeat(Math.min(16, Math.max(1, o.tabWidth)));
    if (o.tabs) line = line.replace(/\t/g, tabs);
    if (o.collapse) line = line.replace(/ {2,}/g, " ");
    if (o.trim) line = line.trim();
    if (o.punctuation) line = line.replace(/ +([,.;:!?])/g, "$1");
    return (o.tabs ? indent.replace(/\t/g, tabs) : indent) + line;
  });
  if (o.join) return lines.map((l) => l.trim()).filter(Boolean).join(" ");
  return lines.filter((line, i) => line.trim() || o.blank === "keep" ||
    (o.blank === "collapse" && (!i || lines[i - 1].trim()))).join("\n");
}

export function deduplicate(text: string, o: Options): Result {
  const lines = linesOf(text);
  const list = o.ignoreBlank ? lines.filter((l) => l.trim()) : lines;
  const key = (line: string) => {
    const value = o.trim ? line.trim() : line;
    return o.sensitive ? value : value.toLocaleLowerCase(o.locale || undefined);
  };
  const records = new Map<string, { count: number; index: number }>();
  const keys = list.map(key);
  keys.forEach((k, index) => {
    const prev = records.get(k);
    if (!prev) records.set(k, { count: 1, index });
    else {
      prev.count++;
      if (o.occurrence === "last") prev.index = index;
    }
  });
  const output = list.filter((_, i) => {
    const record = records.get(keys[i])!;
    return record.index === i && (o.duplicates === "unique" ? record.count === 1
      : o.duplicates === "repeated" ? record.count > 1 : true);
  });
  if (o.sortLines) output.sort(new Intl.Collator(o.locale || undefined, { sensitivity: o.sensitive ? "variant" : "accent" }).compare);
  return { output: output.join("\n"), stats: { "Lines in": lines.length, "Lines out": output.length, Removed: lines.length - output.length } };
}

export function sortText(text: string, o: Options): Result {
  const split = splitItems(text, o.items, o.delimiter);
  let items = split.items;
  if (items.length > 300_000) throw new Error("Sort up to 300,000 items per request.");
  const size = items.length;
  if (o.trim) items = items.map((v) => v.trim());
  if (o.empty) items = items.filter((v) => v.trim());
  if (o.dedupe) {
    const seen = new Set<string>();
    items = items.filter((v) => {
      const key = o.sensitive ? v : v.toLocaleLowerCase(o.locale || undefined);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
  const collator = new Intl.Collator(o.locale || undefined, { numeric: o.order === "natural", sensitivity: o.sensitive ? "variant" : "accent" });
  if (o.order === "reverse") items.reverse();
  else if (o.order === "random") {
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [items[i], items[j]] = [items[j],items[i]];
    }
  } else if (o.order === "shortest" || o.order === "longest") {
    const direction = o.order === "shortest" ? 1 : -1;
    items = items.map((v) => ({ v, length: [...v].length }))
      .sort((a,b) => direction * (a.length - b.length)).map(({ v }) => v);
  } else if (o.order === "numeric") {
    const number = (value: string) => value.trim() !== "" && Number.isFinite(Number(value)) ? Number(value) : Infinity;
    items = items.map((v) => ({ v, n: number(v) }))
      .sort((a,b) => a.n === b.n ? collator.compare(a.v,b.v) : a.n < b.n ? -1 : 1).map(({ v }) => v);
  } else items.sort((a,b) => (o.order === "desc" ? -1 : 1) * collator.compare(a,b));
  const separator = outputSeparator(o.sortSeparator, split.delimiter, o.separator);
  return { output: boundedJoin(items, separator), stats: { "Items in": size, "Items out": items.length } };
}

export function formatText(text: string, o: Options): string {
  if ([o.prefix,o.suffix,o.separator,o.delimiter].some((value)=>value.length>2000))
    throw new Error("Formatting fields are limited to 2,000 characters.");
  text = normalize(text);
  if (o.strip || o.operation === "strip") text = text.replace(/<!--[\s\S]*?-->|<\/?[a-z](?=[\s/>])(?:[^"'<>]|"[^"]*"|'[^']*')*>/gi, "");
  if (o.smart) text = text.replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
  if (o.emoji) text = text.replace(/(?:\p{Regional_Indicator}{1,2}|[#*\d]\uFE0F?\u20E3|\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})*(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})*)*)/gu, "");
  if (o.operation === "split") {
    if (!o.delimiter) throw new Error("Enter a split delimiter.");
    text = boundedJoin(text.split(escaped(o.delimiter)), "\n");
  }
  if (o.operation === "pdf") text = text.replace(/(\p{L})-\n(?=\p{Ll})/gu, "$1").replace(/(?<!\n)\n(?!\n)/g, " ").replace(/[ \t]{2,}/g, " ");
  if (o.operation === "remove-breaks") text = text.replace(/\n+/g, " ");
  const split = o.operation === "join" ? splitItems(text, o.splitBy, escaped(o.delimiter)) : undefined;
  const items = split?.items ?? linesOf(text);
  const lineFormat = function* () {
    for (const [i, source] of items.entries()) {
      let line = split && o.splitBy === "commas" ? source.trim() : source;
      if (o.operation === "number") line = `${o.start + i}. ${line}`;
      if (o.operation === "bullets") line = `• ${line}`;
      if (o.operation === "unbullet") line = line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "");
      if (o.operation === "wrap") {
        const chunks: string[] = [];
        const width = Math.max(1, Math.min(10000, o.width));
        let part = "";
        for (const char of line) {
          if (part.length && part.length + char.length > width) { chunks.push(part); part = ""; }
          part += char;
        }
        chunks.push(part);
        line = chunks.join("\n");
      }
      if (o.quotes) line = `"${line}"`;
      yield o.prefix + line + o.suffix;
    }
  };
  const separator = split ? outputSeparator(o.joinSeparator, split.delimiter, o.separator) : "\n";
  return boundedJoin(lineFormat(), separator);
}

export function transform(id: ToolId, text: string, o: Options): Result {
  if (id === "remove-duplicate-lines") return deduplicate(text,o);
  if (id === "text-sorter") return sortText(text,o);
  const output = id === "case-converter" ? convertCase(text,o)
    : id === "remove-extra-spaces" ? cleanSpaces(text,o) : formatText(text,o);
  return { output, stats: { "Output lines": linesOf(output).length } };
}
