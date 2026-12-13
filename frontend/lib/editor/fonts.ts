import manifest from "../../public/fonts/editor/manifest.json";

export const WORD_FONT_MAP: Record<string, string> = {
  Calibri: "Carlito", Cambria: "Caladea", Arial: "Liberation Sans",
  "Times New Roman": "Liberation Serif", "Courier New": "Liberation Mono",
};
export const EDITOR_FONTS = ["Carlito", "Caladea", "Liberation Sans", "Liberation Serif", "Liberation Mono", "Inter", "Roboto", "Open Sans", "Lato", "Montserrat", "Noto Sans", "Noto Serif", "JetBrains Mono", "Noto Sans Devanagari"];
const ids: Record<string,string> = { "Open Sans":"opensans", "JetBrains Mono":"jetbrainsmono", "Noto Sans":"notosans", "Noto Serif":"notoserif", "Noto Sans Devanagari":"notosansdevanagari", "Liberation Sans":"liberationsans", "Liberation Serif":"liberationserif", "Liberation Mono":"liberationmono" };
export function originalFont(value: unknown): string {
  return typeof value === "string" ? value.split(",")[0].trim().replace(/^['"]|['"]$/g, "") || "Calibri" : "Calibri";
}
export function resolvedFont(value: string): string {
  const original = originalFont(value);
  const alias = Object.keys(WORD_FONT_MAP).find(name => name.toLowerCase() === original.toLowerCase());
  return alias ? WORD_FONT_MAP[alias] : EDITOR_FONTS.find(name => name.toLowerCase() === original.toLowerCase()) || "Noto Sans";
}
export function fontStack(value: string): string {
  const original=originalFont(value), resolved=resolvedFont(value);
  const generic=/Mono|Courier/i.test(original) ? "monospace" : /Serif|Cambria|Times/i.test(original) ? "serif" : "sans-serif";
  return [...new Set([original,resolved,"Noto Sans","Noto Sans Devanagari"])].map(name => JSON.stringify(name)).join(", ")+", "+generic;
}
export function fontPixels(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const match=String(value).trim().match(/^(\d+(?:\.\d+)?)(px|pt)?$/);
  if (!match) return null;
  const px=Number(match[1])*(match[2]==="pt" ? 96/72 : 1);
  return px>0 && px<=2184 ? px : null;
}

const bytes = new Map<string,Promise<ArrayBuffer>>();
const loaded = new Map<string,Promise<void>>();
let notification: number | undefined;
/** Register original Word family aliases without changing document attributes. */
export function loadEditorFont(value: string, bold=false, italic=false): Promise<void> {
  if (typeof document === "undefined") return Promise.resolve();
  const name=originalFont(value), resolved=resolvedFont(name);
  const record=manifest.find(r => r.id === (ids[resolved] || resolved.toLowerCase()));
  const faces=record?.faces.filter(f => f.style===(italic ? "italic" : "normal"));
  const face=faces?.find(f => f.weight.includes(" ") || Number(f.weight)===(bold ? 700 : 400)) || faces?.[0];
  if (!face) return Promise.resolve(); // Devanagari upstream has no italic face.
  const key=name+face.url;
  let task=loaded.get(key);
  if (!task) {
    task=(async()=>{
      let data=bytes.get(face.url);
      if (!data) {
        data=fetch(face.url).then(response=>{if(!response.ok)throw new Error("Font unavailable: "+resolved);return response.arrayBuffer();});
        bytes.set(face.url,data);
      }
      const font=new FontFace(name,await data,{style:face.style,weight:face.weight,display:"swap"});
      await font.load(); document.fonts.add(font);
      if (notification===undefined) notification=requestAnimationFrame(()=>{
        notification=undefined; window.dispatchEvent(new Event("zipdrop:editor-fonts-loaded"));
      });
    })().catch(error=>{console.warn("Local editor font could not load",resolved,error instanceof Error ? error.message : "Unknown error");});
    loaded.set(key,task);
  }
  return task;
}
