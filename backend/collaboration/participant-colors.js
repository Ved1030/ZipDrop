// Colors are assigned once and stored with the membership. Use OKLab distance
// and WCAG contrast against white so labels remain readable.
const palette = ['#008080', '#2563eb', '#9333ea', '#b45309', '#be185d', '#15803d'];
function rgb(hex) {
  return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
}
function linear(x) { return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }
function lab(hex) {
  const [r,g,b] = rgb(hex).map(linear);
  const l = Math.cbrt(0.4122214708*r + 0.5363325363*g + 0.0514459929*b);
  const m = Math.cbrt(0.2119034982*r + 0.6806995451*g + 0.1073969566*b);
  const s = Math.cbrt(0.0883024619*r + 0.2817188376*g + 0.6299787005*b);
  return [0.2104542553*l + 0.793617785*m - 0.0040720468*s,
    1.9779984951*l - 2.428592205*m + 0.4505937099*s,
    0.0259040371*l + 0.7827717662*m - 0.808675766*s];
}
function distance(a,b) { return Math.hypot(...lab(a).map((v,i) => v-lab(b)[i])); }
function contrast(hex) {
  const [r,g,b] = rgb(hex).map(linear);
  return 1.05 / (0.2126*r + 0.7152*g + 0.0722*b + 0.05);
}
function hsl(h,s,l) {
  const a = s * Math.min(l, 1-l);
  return '#' + [0,8,4].map(n => {
    const k = (n + h/30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k-3, 9-k, 1))))
      .toString(16).padStart(2,'0');
  }).join('');
}
const candidates = [...palette];
for (let h=0; h<360; h+=5) for (const l of [0.26,0.33,0.40,0.46])
  for (const s of [0.45,0.7,0.9]) candidates.push(hsl(h,s,l));
const usable = [...new Set(candidates)].filter(c => contrast(c) >= 4.5);
function allocateColor(occupied) {
  if (!occupied.length) return palette[0];
  const first = palette.find(c => occupied.every(other => distance(c,other) >= 0.10));
  if (first) return first;
  let best, score = 0;
  for (const c of usable) {
    const separation = Math.min(...occupied.map(other => distance(c,other)));
    if (separation > score) { best = c; score = separation; }
  }
  return score >= 0.045 ? best : null;
}
module.exports = { allocateColor, distance, contrast };
