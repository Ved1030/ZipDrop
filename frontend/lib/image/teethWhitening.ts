export type WhiteningPoint = { x: number; y: number };
export type TeethStroke = { points: WhiteningPoint[]; intensity: number; softness: number; size: number; erase: boolean; normalized?: boolean; sizeFraction?: number; pending?: boolean };

const smooth = (low: number, high: number, value: number) => {
  const t = Math.max(0, Math.min(1, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
};

/** Colour correction within a manual mask. Preserve alpha and luminance variation. */
export function whitenPixel(r: number, g: number, b: number, coverage: number): [number, number, number] {
  const y = .2126 * r + .7152 * g + .0722 * b;
  const chroma = Math.max(r, g, b) - Math.min(r, g, b);
  const redness = Math.max(0, r - g) / Math.max(1, r - b);
  const naturalHue = chroma < 18 || (r >= g - 8 && b <= g + 8);
  const toothColour = !naturalHue ? 0 : chroma < 18 ? 1 : 1 - smooth(.24, .46, redness);
  const strength = Math.max(0, Math.min(1, coverage)) * toothColour * smooth(35, 100, y);
  if (!strength) return [r, g, b];
  const yellow = Math.max(0, Math.min(r, g) - b);
  const red = r - yellow * .06, green = g + Math.max(0, r - g) * .2, blue = b + yellow * .9;
  const correctedY = .2126 * red + .7152 * green + .0722 * blue;
  const lift = (255 - correctedY) * (.08 + .16 * smooth(0, 120, yellow));
  return [red, green, blue].map((v, i) => Math.max(0, Math.min(255,
    [r, g, b][i] + (v * .65 + correctedY * .35 + lift - [r, g, b][i]) * strength))) as [number, number, number];
}

/** Work only in the painted bounding region, after the original image is rendered. */
export function paintTeethWhitening(ctx: CanvasRenderingContext2D, width: number, height: number, strokes: TeethStroke[]) {
  const paths = strokes.filter(s => s.points.length).map(s => ({ ...s,
    radius: Math.max(.5, s.normalized ? (s.sizeFraction ?? s.size / width) * width / 2 : s.size / 2),
    points: s.points.map(p => s.normalized ? { x: p.x * width, y: p.y * height } : p),
  }));
  if (!paths.length) return;
  let left = width, top = height, right = 0, bottom = 0;
  for (const s of paths) for (const p of s.points) {
    left = Math.min(left, p.x - s.radius - 1); top = Math.min(top, p.y - s.radius - 1);
    right = Math.max(right, p.x + s.radius + 1); bottom = Math.max(bottom, p.y + s.radius + 1);
  }
  left = Math.max(0, Math.floor(left)); top = Math.max(0, Math.floor(top));
  right = Math.min(width, Math.ceil(right)); bottom = Math.min(height, Math.ceil(bottom));
  const w = right - left, h = bottom - top;
  if (w <= 0 || h <= 0) return;
  const mask = document.createElement('canvas'); mask.width = w; mask.height = h;
  const m = mask.getContext('2d', { willReadFrequently: true });
  if (!m) return;
  m.fillStyle = '#000'; m.fillRect(0, 0, w, h);
  for (const s of paths) {
    const intensity = Math.max(0, Math.min(1, s.intensity / 100));
    m.globalCompositeOperation = s.erase ? 'multiply' : 'lighten';
    const stamp = (x: number, y: number) => {
      x -= left; y -= top;
      const hardRadius = s.radius * (1 - Math.max(.001, Math.min(1, s.softness / 100)));
      const grad = m.createRadialGradient(x, y, hardRadius, x, y, s.radius);
      const value = s.erase ? 0 : Math.round(255 * intensity);
      grad.addColorStop(0, `rgb(${value},${value},${value})`);
      grad.addColorStop(1, s.erase ? '#fff' : '#000');
      m.fillStyle = grad; m.beginPath(); m.arc(x, y, s.radius, 0, Math.PI * 2); m.fill();
    };
    stamp(s.points[0].x, s.points[0].y);
    for (let i = 1; i < s.points.length; i++) {
      const a = s.points[i - 1], b = s.points[i];
      const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / Math.max(1, s.radius / 4)));
      for (let n = 1; n <= steps; n++) stamp(a.x + (b.x - a.x) * n / steps, a.y + (b.y - a.y) * n / steps);
    }
  }
  const pixels = ctx.getImageData(left, top, w, h), coverage = m.getImageData(0, 0, w, h).data;
  for (let i = 0; i < pixels.data.length; i += 4) {
    if (!coverage[i] || !pixels.data[i + 3]) continue;
    const [r, g, b] = whitenPixel(pixels.data[i], pixels.data[i + 1], pixels.data[i + 2], coverage[i] / 255);
    pixels.data[i] = r; pixels.data[i + 1] = g; pixels.data[i + 2] = b;
  }
  ctx.putImageData(pixels, left, top);
  mask.width = mask.height = 0;
}
