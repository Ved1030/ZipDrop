import type { QrInput } from "./qr";

export type UrlMode = "website" | "facebook" | "instagram" | "review" | "apps" | "video" | "pdf" | "images" | "mp3" | "file";

const platforms: Partial<Record<UrlMode, readonly string[]>> = {
  facebook: ["facebook.com"],
  instagram: ["instagram.com"],
  apps: ["apps.apple.com", "play.google.com"],
};

export function normalizeUrl(value: string, mode: UrlMode = "website") {
  const input = value.trim();
  if (!input || /[\s\\\u0000-\u001f\u007f]/u.test(input)) throw new Error("Enter a valid website URL.");
  const candidate = /^https?:\/\//i.test(input) ? input : `https://${input}`;
  if (!/^https?:\/\//i.test(input) && /^[\w+.-]+:/.test(input) && !/^[^/:]+:\d+(?:[/?#]|$)/.test(input)) {
    throw new Error("Only HTTP and HTTPS links are supported.");
  }
  let url: URL;
  try { url = new URL(candidate); } catch { throw new Error("Enter a valid website URL."); }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || (!url.hostname.includes(".") && !(mode === "file" && url.hostname === "localhost"))) {
    throw new Error("Enter a valid HTTP or HTTPS URL without credentials.");
  }
  const hosts = platforms[mode];
  if (hosts && !hosts.some(host => url.hostname === host || (mode !== "apps" && url.hostname === "www." + host))) {
    throw new Error(`Enter a link from ${hosts.join(" or ")}.`);
  }
  return url.href;
}

export function normalizePhone(value: string) {
  const phone = value.trim().replace(/[ ().-]/g, "").replace(/^00/, "+");
  if (!/^\+[1-9]\d{6,14}$/.test(phone)) throw new Error("Enter an international phone number with its country code, such as +14155552671.");
  return phone;
}

function escapeStructured(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/\r\n?|\n/g, "\\n").replace(/[,;]/g, "\\$&");
}

function foldLines(lines: string[]) {
  const encoder = new TextEncoder();
  return lines.map(line => {
    let result = "";
    let bytes = 0;
    for (const character of line) {
      const length = encoder.encode(character).length;
      if (bytes + length > 75) { result += "\r\n "; bytes = 1; }
      result += character;
      bytes += length;
    }
    return result;
  }).join("\r\n") + "\r\n";
}

function calendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) throw new Error("Enter a valid event date and time.");
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) throw new Error("Enter a valid event date and time.");
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
}

type AdditionalInput = Exclude<QrInput, {mode: UrlMode | "text" | "wifi" | "email"}>;

export function formatAdditionalPayload(input: AdditionalInput) {
  if (input.mode === "sms" || input.mode === "whatsapp") {
    const phone = normalizePhone(input.phone);
    const message = encodeURIComponent(input.message);
    return input.mode === "sms"
      ? `sms:${phone}${message ? `?body=${message}` : ""}`
      : `https://wa.me/${phone.slice(1)}${message ? `?text=${message}` : ""}`;
  }
  if (input.mode === "vcard") {
    const name = input.name.trim();
    const email = input.email.trim();
    if (!name) throw new Error("Enter a contact name.");
    if (email && !/^[^\s@,:;]+@[^\s@,:;]+\.[^\s@,:;]+$/.test(email)) throw new Error("Enter a valid contact email address.");
    return foldLines(["BEGIN:VCARD", "VERSION:3.0", `N:${escapeStructured(name)};;;;`, `FN:${escapeStructured(name)}`,
      input.phone && `TEL;TYPE=CELL:${normalizePhone(input.phone)}`, email && `EMAIL:${escapeStructured(email)}`,
      input.company && `ORG:${escapeStructured(input.company)}`, input.title && `TITLE:${escapeStructured(input.title)}`,
      input.website && `URL:${normalizeUrl(input.website)}`, "END:VCARD"].filter(Boolean));
  }
  if (input.mode !== "event") throw new Error("Choose a supported QR type.");
  if (!input.title.trim()) throw new Error("Enter an event title.");
  const start = calendarDate(input.start);
  const end = calendarDate(input.end);
  if (end <= start) throw new Error("The event must end after it starts.");
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  return foldLines(["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//ZipDrop//QR Event//EN", "BEGIN:VEVENT",
    `UID:${crypto.randomUUID()}@getzipdrop.com`, `DTSTAMP:${stamp}`, `DTSTART:${start}`, `DTEND:${end}`,
    `SUMMARY:${escapeStructured(input.title)}`, input.location && `LOCATION:${escapeStructured(input.location)}`,
    input.description && `DESCRIPTION:${escapeStructured(input.description)}`, "END:VEVENT", "END:VCALENDAR"].filter(Boolean));
}
