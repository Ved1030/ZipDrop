import { limits } from "../lib/text/limits";
import type { ToolId } from "../lib/text/types";

export const textRoot = "/conversion/text-tools";
const specs = [
  ["word-counter", "word-counter", "Word Counter", "Count words, paragraphs and reading time in your browser.", "Use the word goal to check a draft against its brief.", "Text Analysis", "words"],
  ["character-counter", "character-counter", "Character Counter", "Measure visible characters, UTF-16 units and UTF-8 bytes.", "Use graphemes for visible emoji and UTF-8 bytes for storage limits.", "Text Analysis", "characters"],
  ["sentence-counter", "sentence-counter", "Sentence Counter", "Count sentences and identify long sentences in a draft.", "Review abbreviations and ellipses when the count looks unexpected.", "Text Analysis", "words"],
  ["case-converter", "case-converter", "Case Converter", "Convert text to title case, camelCase and ten other styles.", "Preserve acronyms when capitalizing prose.", "Text Formatting", "casing"],
  ["remove-extra-spaces", "remove-spaces", "Remove Extra Spaces", "Clean up spaces, tabs and blank lines in copied text.", "Preserve indentation when cleaning lists or code.", "Text Formatting", "general"],
  ["remove-duplicate-lines", "remove-duplicates", "Remove Duplicate Lines", "Remove repeated lines or extract the lines that repeat.", "Trim before comparison to catch lines with invisible leading spaces.", "Text Formatting", "dedupe"],
  ["text-formatter", "formatter", "Text Formatter", "Join, split, number and clean text with reusable formatting presets.", "Use Clean PDF text for prose with hard line breaks.", "Text Formatting", "format"],
  ["text-sorter", "sorter", "Text Sorter", "Sort lines, words and delimited values by alphabet, number or length.", "Natural sort orders item2 before item10.", "Text Formatting", "sort"],
  ["text-compare", "compare", "Text Compare", "Compare two drafts and export a unified text diff.", "Ignore whitespace to focus on changes to the words.", "Text Comparison", "compare"],
  ["find-replace", "find-replace", "Find and Replace", "Find and replace literal text or regular expressions locally.", "Use literal mode when searching for punctuation such as a period.", "Text Utilities", "general"],
] as const satisfies readonly (readonly [ToolId, string, string, string, string, string, keyof typeof limits])[];

export const textTools = specs.map(([id, slug, title, description, tip, category, limit]) => ({
  id, slug, title, description, tip, category, limit: limits[limit], status: "live" as const,
  href: `${textRoot}/${slug}`, seoTitle: title,
  recommendedTools: specs.filter(([other]) => other !== id)
    .sort((a, b) => Number(b[5] === category) - Number(a[5] === category))
    .slice(0, 6).map(([other]) => other),
}));
export type TextTool = (typeof textTools)[number];
