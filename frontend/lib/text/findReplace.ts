import { OUTPUT_LIMIT, PREVIEW_LIMIT } from "./limits";
import type { Input, Options, Result, Span } from "./types";

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function preserve(replacement: string, match: string) {
  if (match === match.toUpperCase() && match !== match.toLowerCase()) return replacement.toUpperCase();
  if (match === match.toLowerCase()) return replacement.toLowerCase();
  if (/^\p{Lu}/u.test(match)) return replacement.replace(/^[\s\S]/u, (c) => c.toUpperCase());
  return replacement;
}

function replaceRule(text: string, search: string, replacement: string, o: Options, action?: Input["action"], index = 0) {
  const matches: Span[] = [];
  let count = 0, last = 0, units = 0, replaced = 0;
  const chunks: string[] = [];
  const append = (s: string) => {
    units += s.length;
    if (units > OUTPUT_LIMIT) throw new Error("Replacement would exceed the output safety limit.");
    chunks.push(s);
  };
  if (!search) return { output: text, matches, count, replaced };
  if (search.length > 2000 || replacement.length > 10_000) throw new Error("Search and replacement fields exceed their length limits.");
  let pattern = o.regex ? search : escapeRegex(search);
  if (o.whole) pattern = `(?<![\\p{L}\\p{M}\\p{N}_])(?:${pattern})(?![\\p{L}\\p{M}\\p{N}_])`;
  let regex: RegExp;
  try {
    regex = new RegExp(pattern, "gu" + (o.sensitive ? "" : "i") +
      (o.regex && o.multiline ? "m" : "") + (o.regex && o.dotAll ? "s" : ""));
  } catch { throw new Error("Invalid regular expression. Check the pattern and flags."); }
  for (const match of text.matchAll(regex)) {
    if (count >= 500_000) throw new Error("This pattern matches more than 500,000 positions. Use a more specific search or less text.");
    const from = match.index!, end = from + match[0].length;
    if (matches.length < 1000 && from < PREVIEW_LIMIT) matches.push({ start: from, end });
    if (action === "all" || (action === "next" && count === index)) {
      append(text.slice(last, from));
      replaced++;
      // Expand captures incrementally so repeated prefix/suffix references
      // cannot allocate an excessive intermediate replacement.
      const literal = o.regex ? replacement : o.preserveCase ? preserve(replacement, match[0]) : replacement;
      if (!o.regex) append(literal);
      else {
        let pos = 0;
        const caseMatch = (value: string) => o.preserveCase ? preserve(value, match[0]) : value;
        for (const token of literal.matchAll(/\$(\$|&|`|'|<[^>]*>|\d{1,2})/g)) {
          const at = token.index!, key = token[1];
          append(caseMatch(literal.slice(pos, at)));
          if (key === "$") append("$");
          else if (key === "&") append(match[0]);
          else if (key === "`") append(text.slice(0,from));
          else if (key === "'") append(text.slice(end));
          else if (key.startsWith("<")) append(match.groups ? match.groups[key.slice(1,-1)] ?? "" : token[0]);
          else if (+key > 0 && +key < match.length) append(match[+key] ?? "");
          else if (key.length === 2 && +key[0] > 0 && +key[0] < match.length) append((match[+key[0]] ?? "") + key[1]);
          else append(token[0]);
          pos = at + token[0].length;
        }
        append(caseMatch(literal.slice(pos)));
      }
      last = end;
    }
    count++;
  }
  if (replaced) append(text.slice(last));
  return { output: replaced ? chunks.join("") : text, matches, count, replaced };
}

export function findReplace(input: Input, o: Options): Result {
  const primary = replaceRule(input.text, o.search, o.replacement, o, input.action, input.index);
  let { output, replaced } = primary;
  if (input.action === "all" && o.rules.trim()) {
    if (o.rules.length > 40_000) throw new Error("The replacement rules are too long.");
    const rules = o.rules.split(/\r?\n/).filter(Boolean);
    if (rules.length > 20) throw new Error("Use at most 20 replacement rules.");
    for (const rule of rules) {
      const at = rule.indexOf("\t");
      if (at <= 0) throw new Error("Enter one search and replacement per line, separated by a tab.");
      const next = replaceRule(output, rule.slice(0, at), rule.slice(at+1), o, "all");
      output = next.output;
      replaced += next.replaced;
    }
  }
  return { output, matches: primary.matches, stats: { Matches: primary.count, Replaced: replaced },
    warning: primary.count > primary.matches.length ? "Match navigation is limited to the first 1,000 matches in the preview. Replace All applies to the entire input." : undefined };
}
