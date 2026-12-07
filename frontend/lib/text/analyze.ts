import { utf8Bytes } from "./limits";
import type { Options, Result, ToolId } from "./types";

export const normalize = (text: string) => text.replace(/\r\n?/g, "\n");
export const linesOf = (text: string) => text ? normalize(text).split("\n") : [];
const common = new Set("a an and are as at be but by for from has he i in is it of on or she that the this to was we were with you".split(" "));
const abbreviations = /\b(?:dr|mr|mrs|ms|prof|sr|jr|inc|etc|e\.g|i\.e)\.$/iu;

function* chunks(text: string, boundary: RegExp) {
  let start = 0;
  while (text.length - start > 8192) {
    const offset = start + 4096;
    boundary.lastIndex = offset;
    const match = boundary.exec(text);
    if (!match) break;
    const end = match.index + 1;
    yield { text: text.slice(start,end), start };
    start = end;
  }
  yield { text:text.slice(start), start };
}

function* graphemes(text: string, segmenter: Intl.Segmenter) {
  for (const part of chunks(text, /[a-zA-Z0-9][a-zA-Z0-9]|\n[^\r\n]/g))
    for (const { segment } of segmenter.segment(part.text)) yield segment;
}

export function analyze(id: ToolId, text: string, o: Options): Result {
  const result: Result = { output: "", stats: {} };
  const counts = new Map<string, number>();
  const locale = o.locale || undefined;
  if (id === "character-counter") {
    let visible = 0, without = 0;
    const segmenter = new Intl.Segmenter(locale, { granularity: "grapheme" });
    for (const segment of graphemes(text,segmenter)) {
      visible++;
      if (!/^\s+$/u.test(segment)) without++;
      if (o.frequency) counts.set(segment, (counts.get(segment) ?? 0) + 1);
    }
    const count = (re: RegExp) => { let n = 0; while (re.test(text)) n++; return n; };
    result.stats = {
      "With spaces": visible, "Without spaces": without, "Visible characters": visible,
      Letters: count(/\p{L}/gu), Digits: count(/\p{Nd}/gu), Punctuation: count(/\p{P}/gu),
      Spaces: count(/[\p{Zs}\t]/gu), "Line breaks": count(/\r\n|[\r\n]/g),
      "UTF-16 units": text.length, "UTF-8 bytes": utf8Bytes(text),
    };
    if (o.limit > 0) result.stats["Limit remaining"] = o.limit - visible;
    if (o.limit > 0 && visible > o.limit) result.warning = `Over the limit by ${visible - o.limit} characters.`;
    result.frequencies = o.frequency ? top(counts, visible) : undefined;
  } else {
    const wordSegmenter = new Intl.Segmenter(locale, { granularity: "word" });
    const sentenceSegmenter = new Intl.Segmenter(locale, { granularity: "sentence" });
    const normalized = normalize(text);
    let sentences = 0, words = 0, long = 0, shortest = Infinity, longest = 0;
    let shortText = "", longText = "";
    const highlighted: string[] = [];
    const blocks = o.boundary === "lines" ? normalized.split("\n") : normalized.split(/\n[\t ]*\n+/);
    for (const block of blocks) {
      let pending = "";
      const segments = o.boundary === "punctuation"
        ? block.matchAll(/[^.!?。！？]*(?:\.{2,}|[.!?。！？]+|$)/gu)
        : sentenceSegmenter.segment(block);
      const measure = (sentence: string) => {
        const clean = sentence.trim();
        if (!clean) return;
        sentences++;
        let length = 0, previousEnd = -1, previousWord = false;
        let keyword = "";
        const collectKeywords = id === "word-counter" && o.frequency;
        const recordKeyword = () => {
          if (!keyword) return;
          const key = keyword.toLocaleLowerCase(locale);
          if ([...key].length >= o.keywordLength && (!o.common || !common.has(key)))
            counts.set(key, (counts.get(key) ?? 0) + 1);
          keyword = "";
        };
        for (const chunk of chunks(clean, /[ \t\n]/g)) for (const part of wordSegmenter.segment(chunk.text)) {
          if (!part.isWordLike) continue;
          const index = chunk.start + part.index;
          const numeric = /^\p{N}+(?:[.,]\p{N}+)*$/u.test(part.segment);
          const qualifies = o.numbers || !numeric;
          const connector = clean.slice(previousEnd,index);
          const joins = qualifies && previousWord && o.hyphens === "join" && /^[-‐‑]$/u.test(connector);
          if (qualifies && !joins) length++;
          previousEnd = index + part.segment.length;
          previousWord = qualifies;
          if (collectKeywords) {
            if (!joins) recordKeyword();
            if (qualifies) keyword += (joins ? connector : "") + part.segment;
          }
        }
        if (collectKeywords) recordKeyword();
        words += length;
        if (length < shortest) { shortest = length; shortText = clean.slice(0, 500); }
        if (length > longest || !longText) { longest = length; longText = clean.slice(0, 500); }
        if (length > o.long) {
          long++;
          if (highlighted.length < 30) highlighted.push(clean.slice(0, 500));
        }
      };
      for (const token of segments) {
        const chunk = "segment" in token ? token.segment : token[0];
        pending += chunk;
        if ((o.abbreviations && abbreviations.test(pending.trimEnd())) ||
            (!o.ellipsis && /(?:\.{2,}|…)\s*$/u.test(pending))) continue;
        measure(pending);
        pending = "";
      }
      measure(pending);
    }
    const paragraphs = normalized.trim() ? normalized.trim().split(/\n[\t ]*\n+/).length : 0;
    if (id === "sentence-counter") {
      result.stats = { Sentences: sentences, Paragraphs: paragraphs, "Average words": sentences ? +(words / sentences).toFixed(2) : 0,
        Longest: longest, Shortest: Number.isFinite(shortest) ? shortest : 0, "Long sentences": long };
      result.warning = "Sentence detection is approximate. Sentence previews show up to 500 characters and 30 long sentences.";
      result.detail = sentences ? [`Longest: ${longText}`, `Shortest: ${shortText}`,
        ...highlighted.map((s) => `Long sentence: ${s}`)] : [];
    } else {
      let visible = 0;
      for (const segment of graphemes(text,new Intl.Segmenter(locale, { granularity: "grapheme" }))) {
        if (segment.length) visible++;
      }
      result.stats = { Words: words, Characters: visible, Sentences: sentences, Paragraphs: paragraphs,
        Lines: linesOf(text).length, "Reading minutes": +(words / Math.max(1, o.reading)).toFixed(2),
        "Speaking minutes": +(words / Math.max(1, o.speaking)).toFixed(2) };
      if (o.goal > 0) result.stats["Goal progress"] = `${Math.round(words / o.goal * 100)}%`;
      result.frequencies = o.frequency ? top(counts, words) : undefined;
    }
  }
  result.output = Object.entries(result.stats).map(([key, value]) => `${key}: ${value}`).join("\n");
  return result;
}

function top(counts: Map<string, number>, total: number) {
  return [...counts].sort((a,b) => b[1]-a[1]).slice(0,50)
    .map(([value,count]) => ({ value, count, density: total ? +(count / total * 100).toFixed(2) : 0 }));
}
