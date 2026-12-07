export const defaults = {
  locale: "", hyphens: "join", numbers: true, reading: 225, speaking: 130, goal: 0,
  frequency: false, common: true, keywordLength: 3, limit: 0,
  boundary: "unicode", abbreviations: true, ellipsis: true, long: 25,
  casing: "title", acronyms: true, smallWords: true, perLine: false,
  collapse: true, trim: true, blank: "collapse", tabs: true, tabWidth: 4,
  nbsp: true, zeroWidth: false, punctuation: true, indent: false, join: false,
  sensitive: false, ignoreBlank: false, occurrence: "first", duplicates: "remove", sortLines: false,
  order: "natural", items: "lines", sortSeparator: "same", delimiter: ",", empty: true, dedupe: false,
  operation: "join", separator: ", ", prefix: "", suffix: "", start: 1, width: 72,
  splitBy: "lines", joinSeparator: "custom",
  quotes: false, strip: false, smart: false, emoji: false,
  search: "", replacement: "", whole: false, regex: false, multiline: false, dotAll: false,
  preserveCase: false, rules: "",
  granularity: "line", ignoreSpace: false, ignoreEol: true, context: 3, onlyChanges: false,
  eol: "LF",
};
export type Options = typeof defaults;
export type ToolId = "word-counter" | "character-counter" | "sentence-counter" | "case-converter"
  | "remove-extra-spaces" | "remove-duplicate-lines" | "text-sorter" | "text-formatter"
  | "find-replace" | "text-compare";
export type Input = { text: string; modified?: string; action?: "all" | "next"; index?: number };
export type Span = { start: number; end: number };
export type DiffRow = { kind: "same" | "add" | "remove" | "change"; before?: string; after?: string };
export type Result = {
  output: string;
  stats: Record<string, number | string>;
  warning?: string;
  frequencies?: { value: string; count: number; density: number }[];
  detail?: string[];
  matches?: Span[];
  rows?: DiffRow[];
};
