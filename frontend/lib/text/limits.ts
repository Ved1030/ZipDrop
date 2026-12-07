export const MB = 1_000_000;
export const OUTPUT_LIMIT = 20 * MB;
export const PREVIEW_LIMIT = 24_000;
export const REGEX_TIMEOUT_MS = 3000;
export const limits = {
  general: { soft: 5 * MB, bytes: 20 * MB, units: 20 * MB, lines: 1_000_000 },
  words: { soft: 200_000, bytes: 2 * MB, units: 2 * MB, lines: 200_000 },
  characters: { soft: 400_000, bytes: 5 * MB, units: 5 * MB, lines: 500_000 },
  casing: { soft: 500_000, bytes: 10 * MB, units: 10 * MB, lines: 500_000 },
  dedupe: { soft: 2 * MB, bytes: 10 * MB, units: 10 * MB, lines: 500_000 },
  sort: { soft: MB, bytes: 5 * MB, units: 5 * MB, lines: 300_000 },
  format: { soft: 2 * MB, bytes: 10 * MB, units: 10 * MB, lines: 500_000 },
  regex: { soft: MB, bytes: 5 * MB, units: 5 * MB, lines: 500_000 },
  compare: { soft: 200_000, bytes: MB, units: MB, lines: 20_000 },
};
export type Limit = (typeof limits)[keyof typeof limits];
export function utf8Bytes(text: string) {
  let size = 0;
  for (const unit of text) {
    const cp = unit.codePointAt(0)!;
    size += cp < 128 ? 1 : cp < 2048 ? 2 : cp < 65536 ? 3 : 4;
  }
  return size;
}
export function validateText(text: string, limit: Limit) {
  if (text.length > limit.units || utf8Bytes(text) > limit.bytes)
    throw new Error(`Input exceeds the ${limit.bytes.toLocaleString()} UTF-8 byte or ${limit.units.toLocaleString()} UTF-16 unit limit.`);
  let lines = 1;
  const pattern = /\r\n|[\r\n]/g;
  while (pattern.test(text)) if (++lines > limit.lines)
    throw new Error(`Input exceeds the ${limit.lines.toLocaleString()} line limit.`);
}
