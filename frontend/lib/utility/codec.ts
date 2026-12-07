export const FILE_LIMIT = 5_000_000;
export const BASE64_INPUT_LIMIT = 7_000_000;
export const URL_INPUT_LIMIT = 1_000_000;
export const LIVE_LIMIT = 32_000;
export const PREVIEW_LIMIT = 24_000;
const URL_OUTPUT_LIMIT = 10_000_000;
const QUERY_LIMIT = 20_000;
const DECODE_PASSES = 5;
const encoder = new TextEncoder();
const utf8 = () => new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

export const codecIds = ["base64-encode", "base64-decode", "url-encode", "url-decode"] as const;
export type CodecId = typeof codecIds[number];
export type CodecOptions = {
  mode: "text" | "file" | "full" | "query";
  urlSafe: boolean;
  wrap: boolean;
  dataUri: boolean;
  whitespace: boolean;
  plus: boolean;
  lines: boolean;
  repeat: boolean;
};
export type CodecJob = { id: CodecId; input: string; file?: File; options: CodecOptions };
export type CodecResult = {
  text?: string;
  bytes?: Uint8Array<ArrayBuffer>;
  mime?: string;
  rows?: [string, string][];
  stats: [string, number | string][];
};

export function inputLimit(id: CodecId) {
  if (id === "base64-encode") return FILE_LIMIT;
  return id === "base64-decode" ? BASE64_INPUT_LIMIT : URL_INPUT_LIMIT;
}

function countCharacters(text: string) {
  let count = 0;
  for (const character of text) if (character.length) count++;
  return count;
}

function readUtf8(bytes: Uint8Array) {
  try { return utf8().decode(bytes); }
  catch { throw new Error("These bytes are not valid UTF-8. Use File mode to preserve binary data."); }
}

export async function readTextFile(file: File, limit: number) {
  if (file.size > limit) throw new Error(`Choose a file under or equal to ${limit.toLocaleString()} bytes.`);
  const bytes = await file.arrayBuffer();
  try { return utf8().decode(bytes); }
  catch { throw new Error("The selected file is not valid UTF-8 text."); }
}

function encodeBase64(bytes: Uint8Array, options: CodecOptions, mime: string) {
  const chunks: string[] = [];
  // Divisible by both 3 and the 57 bytes in a wrapped Base64 line.
  const block = 57 * 512;
  for (let offset = 0; offset < bytes.length; offset += block) {
    let encoded = btoa(String.fromCharCode(...bytes.subarray(offset, offset + block)));
    if (options.urlSafe) encoded = encoded.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    chunks.push(options.wrap ? encoded.replace(/.{76}(?=.)/g, "$&\n") : encoded);
  }
  const prefix = options.dataUri && !options.urlSafe && !options.wrap ? `data:${mime};base64,` : "";
  return prefix + chunks.join(options.wrap ? "\n" : "");
}

function decodeBase64(input: string, options: CodecOptions) {
  let payload = options.whitespace ? input.replace(/^[\t\n\r\f ]+/, "") : input;
  if (/^data:/i.test(payload)) {
    const comma = payload.indexOf(",");
    if (comma < 0 || !/^data:(?:[\w!#$&^.+-]+\/[\w!#$&^.+-]+)?(?:;[\w-]+=[\w.+%-]+)*;base64$/i.test(payload.slice(0, comma))) {
      throw new Error("Enter a valid Base64 data URI.");
    }
    payload = payload.slice(comma + 1);
  }
  if (options.whitespace) payload = payload.replace(/[\t\n\r\f ]/g, "");
  const suffix = payload.indexOf("=");
  const padding = suffix < 0 ? 0 : payload.length - suffix;
  const data = suffix < 0 ? payload : payload.slice(0, suffix);
  const urlAlphabet = /[-_]/.test(data);
  if ((urlAlphabet && (!options.urlSafe || /[+/]/.test(data))) || /[^A-Za-z0-9+/_-]/.test(data)) {
    throw new Error("Invalid Base64 characters. Check the alphabet and whitespace options.");
  }
  const remainder = data.length % 4;
  const needed = (4 - remainder) % 4;
  if (remainder === 1 || (padding && (padding !== needed || !/^={1,2}$/.test(payload.slice(suffix)))) ||
      (!padding && needed && (!options.urlSafe || /[+/]/.test(data)))) {
    throw new Error("Invalid Base64 padding.");
  }
  const standard = urlAlphabet ? data.replace(/-/g, "+").replace(/_/g, "/") : data;
  if (remainder) {
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    if (alphabet.indexOf(standard.at(-1) ?? "") % (remainder === 2 ? 16 : 4)) {
      throw new Error("Invalid Base64 padding bits.");
    }
  }
  const size = Math.floor(standard.length * 3 / 4);
  if (size > FILE_LIMIT) throw new Error("Decoded data exceeds 5,000,000 bytes.");
  const bytes = new Uint8Array(size);
  for (let offset = 0, cursor = 0; offset < standard.length; offset += 32768) {
    const part = atob(standard.slice(offset, offset + 32768) + (offset + 32768 >= standard.length ? "=".repeat(needed) : ""));
    for (let index = 0; index < part.length; index++) bytes[cursor++] = part.charCodeAt(index);
  }
  return bytes;
}

export function rasterMime(bytes: Uint8Array): string | undefined {
  const begins = (...signature: number[]) => signature.every((byte, index) => byte === bytes[index]);
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));
  if (begins(137,80,78,71,13,10,26,10)) return "image/png";
  if (begins(255,216,255)) return "image/jpeg";
  if (["GIF87a","GIF89a"].includes(ascii(0,6))) return "image/gif";
  if (ascii(0,4) === "RIFF" && ascii(8,12) === "WEBP") return "image/webp";
}

function decodePercent(value: string, options: CodecOptions) {
  let current = options.plus ? value.replace(/\+/g, " ") : value;
  for (let pass = 0; pass < (options.repeat ? DECODE_PASSES : 1); pass++) {
    const invalid = /%(?![\da-f]{2})/i.exec(current);
    if (invalid) throw new Error(`Malformed percent escape at character ${invalid.index + 1}.`);
    try { current = decodeURIComponent(current); }
    catch { throw new Error("Percent escapes do not form valid UTF-8."); }
    if (!/%[\da-f]{2}/i.test(current)) return current;
  }
  if (options.repeat && /%[\da-f]{2}/i.test(current)) throw new Error("The input needs more than five decoding passes.");
  return current;
}

function queryRows(input: string, options: CodecOptions): [string, string][] {
  const withoutFragment = input.split("#", 1)[0];
  const question = withoutFragment.indexOf("?");
  const isUrl = /^(?:[a-z][a-z\d+.-]*:\/\/|\/\/)/i.test(withoutFragment);
  const query = isUrl || withoutFragment.startsWith("/") || question === 0
    ? question < 0 ? "" : withoutFragment.slice(question + 1) : withoutFragment;
  if (!query) return [];
  const parts = query.split("&", QUERY_LIMIT + 1);
  if (parts.length > QUERY_LIMIT) throw new Error("Process up to 20,000 query parameters at a time.");
  return parts.filter(Boolean).map((part, index) => {
    const equal = part.indexOf("=");
    try {
      return [decodePercent(equal < 0 ? part : part.slice(0, equal), options),
        decodePercent(equal < 0 ? "" : part.slice(equal + 1), options)];
    } catch (error) {
      throw new Error(`Query parameter ${index + 1}: ${(error as Error).message}`);
    }
  });
}

export async function processCodec({id, input, file, options}: CodecJob): Promise<CodecResult> {
  const limit = inputLimit(id);
  if (input.length > limit || (file && file.size > limit)) throw new Error(`Input exceeds ${limit.toLocaleString()} bytes.`);
  const inputBytes = file ? file.size : encoder.encode(input).length;
  if (inputBytes > limit) throw new Error(`Input exceeds ${limit.toLocaleString()} bytes.`);
  if (id === "base64-encode") {
    const bytes = file ? new Uint8Array(await file.arrayBuffer()) : encoder.encode(input);
    const declaredMime = file && /^[\w!#$&^.+-]+\/[\w!#$&^.+-]+$/.test(file.type) ? file.type : "application/octet-stream";
    const mime = file ? rasterMime(bytes) ?? declaredMime : "text/plain;charset=utf-8";
    const text = encodeBase64(bytes, options, mime);
    const ratio = bytes.length ? 100 * (text.length - bytes.length) / bytes.length : 0;
    return { text, stats: [["Input bytes", bytes.length], ["Output characters", text.length],
      ["Size change", `${ratio > 0 ? "+" : ""}${ratio.toFixed(1)}%`]] };
  }
  if (id === "base64-decode") {
    const bytes = decodeBase64(input, options);
    const stats: CodecResult["stats"] = [["Input characters", countCharacters(input)], ["Output bytes", bytes.length], ["Valid", "Yes"]];
    return options.mode === "file" ? { bytes, mime: rasterMime(bytes), stats } : { text: readUtf8(bytes), stats };
  }
  if (id === "url-decode" && options.mode === "query") {
    const rows = queryRows(input, options);
    const text = JSON.stringify(rows, null, 2);
    if (encoder.encode(text).length > URL_OUTPUT_LIMIT) throw new Error("Output exceeds 10,000,000 bytes.");
    return { rows, text,
      stats: [["Input characters", countCharacters(input)], ["Parameters", rows.length], ["Valid", "Yes"]] };
  }
  let text: string;
  if (id === "url-encode") {
    const encode = (value: string) => {
      if (options.mode === "full") return encodeURI(value);
      const encoded = encodeURIComponent(value);
      return options.plus ? encoded.replace(/[!'()~]/g, character =>
        `%${character.charCodeAt(0).toString(16).toUpperCase()}`).replace(/%20/g, "+") : encoded;
    };
    try {
      text = options.lines ? input.split(/(\r\n|\n|\r)/).map((line, i) => i % 2 ? line : encode(line)).join("") : encode(input);
    } catch { throw new Error("Input contains an incomplete Unicode character."); }
  } else text = decodePercent(input, options);
  const outputBytes = encoder.encode(text).length;
  if (outputBytes > URL_OUTPUT_LIMIT) throw new Error("Output exceeds 10,000,000 bytes.");
  return { text, stats: [["Input characters", countCharacters(input)], ["Output characters", countCharacters(text)],
    ["Output bytes", outputBytes]] };
}
