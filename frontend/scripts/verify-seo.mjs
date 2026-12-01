const BASE = "http://localhost:3000";
const sm = await (await fetch(BASE + "/sitemap.xml")).text();
const urls = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
const rows = [];
const titleMap = new Map();
const descMap = new Map();
for (const p of urls) {
  const res = await fetch(BASE + p);
  const html = await res.text();
  const title = (html.match(/<title>([^<]*)<\/title>/) || [])[1] || "";
  const desc = (html.match(/<meta name="description" content="([^"]*)"/) || [])[1] || "";
  const canon = (html.match(/<link rel="canonical" href="([^"]*)"/) || [])[1] || "";
  const h1 = (html.match(/<h1[\s>]/g) || []).length;
  const noindex = /<meta name="robots" content="[^"]*noindex/.test(html);
  const flags = [];
  if (res.status !== 200) flags.push("status " + res.status);
  if (!title) flags.push("no title"); else if (title.length > 60) flags.push("title " + title.length);
  if (!desc) flags.push("no description"); else if (desc.length > 155) flags.push("desc " + desc.length);
  if (!canon.startsWith("https://www.getzipdrop.com")) flags.push("bad canonical");
  if (h1 !== 1) flags.push("h1 x" + h1);
  if (noindex) flags.push("NOINDEX");
  rows.push({ path: p, titleLen: title.length, descLen: desc.length, h1, flags: flags.join(", ") });
  if (title) { if (!titleMap.has(title)) titleMap.set(title, []); titleMap.get(title).push(p); }
  if (desc) { if (!descMap.has(desc)) descMap.set(desc, []); descMap.get(desc).push(p); }
}
console.table(rows);
const dupTitles = [...titleMap.entries()].filter(([,v]) => v.length > 1);
const dupDescs = [...descMap.entries()].filter(([,v]) => v.length > 1);
console.log("Duplicate titles:", dupTitles.length ? dupTitles.map(([t,ps]) => t + " -> " + ps.join(", ")).join(" | ") : "none");
console.log("Duplicate descriptions:", dupDescs.length ? dupDescs.map(([d,ps]) => ps.join(", ")).join(" | ") : "none");
console.log("Pages with flags:", rows.filter((r) => r.flags).length, "of", rows.length);
