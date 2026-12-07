import type { Options, ToolId } from "../../lib/text/types";

type Mode = { key: keyof Options; cards: readonly (readonly [string, string, string])[] };

export const modes: Partial<Record<ToolId, Mode>> = {
  "case-converter": { key: "casing", cards: [
    ["upper", "UPPERCASE", "Make every letter capital."],
    ["lower", "lowercase", "Make every letter small."],
    ["sentence", "Sentence case", "Capitalize the beginning of each sentence."],
    ["title", "Title Case", "Capitalize each main word."],
  ] },
  "remove-extra-spaces": { key: "join", cards: [
    ["false", "Clean spaces", "Tidy whitespace and keep line breaks."],
    ["true", "Clean and join lines", "Merge the text into one paragraph."],
  ] },
  "remove-duplicate-lines": { key: "duplicates", cards: [
    ["remove", "Remove duplicates", "Keep one copy of each line."],
    ["unique", "Keep only unique lines", "Drop every line that repeats."],
    ["repeated", "Show only duplicates", "List the lines that repeat."],
  ] },
  "text-sorter": { key: "order", cards: [
    ["asc", "A to Z", "Alphabetical order."], ["desc", "Z to A", "Reverse alphabetical order."],
    ["natural", "Natural", "Put item2 before item10."],
  ] },
  "text-formatter": { key: "operation", cards: [
    ["join", "Comma-separated list", "Split and join items with your chosen separator."],
    ["number", "Number lines", "Add a number before each line."],
    ["pdf", "Clean PDF text", "Fix hard line breaks in pasted text."],
  ] },
  "text-compare": { key: "granularity", cards: [
    ["line", "Line", "Compare entire lines."], ["word", "Word", "Highlight changed words."],
    ["character", "Character", "Highlight changed visible characters."],
  ] },
};

export const essentials: Record<ToolId, readonly (keyof Options)[]> = {
  "word-counter": ["hyphens", "numbers", "frequency", "reading"],
  "character-counter": ["limit", "frequency"],
  "sentence-counter": ["abbreviations", "ellipsis", "long", "boundary"],
  "case-converter": ["smallWords", "acronyms"],
  "remove-extra-spaces": ["trim", "blank", "punctuation", "tabs"],
  "remove-duplicate-lines": ["sensitive", "trim", "ignoreBlank", "occurrence"],
  "text-sorter": ["sensitive", "trim", "empty", "items", "delimiter", "sortSeparator", "separator"],
  "text-formatter": ["splitBy", "joinSeparator", "separator", "delimiter", "start", "width", "smart"],
  "text-compare": ["ignoreSpace", "sensitive", "onlyChanges"],
  "find-replace": ["search", "replacement", "sensitive", "whole", "regex"],
};

export function relevant(key: keyof Options, o: Options) {
  if (key === "smallWords") return o.casing === "title";
  if (key === "acronyms") return ["sentence","title","capitalize","camel","pascal"].includes(o.casing);
  if (key === "tabWidth") return o.tabs;
  if (key === "keywordLength" || key === "common") return o.frequency;
  if (key === "multiline" || key === "dotAll") return o.regex;
  return true;
}
