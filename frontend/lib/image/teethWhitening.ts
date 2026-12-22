export type WhiteningPoint = { x: number; y: number };
export type TeethStroke = { points: WhiteningPoint[]; intensity: number; softness: number; size: number; erase: boolean; normalized?: boolean; sizeFraction?: number; pending?: boolean };

const clamp = (n: number) => Math.max(0, Math.min(1, n));
const smooth = (lo: number, hi: number, n: number) => {
  const t = clamp((n - lo) / (hi - lo));
  return t * t * (3 - 2 * t);
};

export function whitenPixel(r: number, g: number, b: number, coverage: number): [number, number, number] {
  const red = r / 255, green = g / 255, blue = b / 255;
  const max = Math.max(red, green, blue), min = Math.min(red, green, blue), delta = max - min;
  const light = (max + min) / 2;
  const sat = delta === 0 ? 0 : delta / (1 - Math.abs(2 * light - 1));
  let hue = 0;
  if (delta) {
    if (max === red) hue = 60 * (((green - blue) / delta) % 6);
    else if (max === green) hue = 60 * ((blue - red) / delta + 2);
    else hue = 60 * ((red - green) / delta + 4);
    if (hue < 0) hue += 360;
  }
  // Warm ivory and yellow are eligible. Strong reds, dark gaps and saturated
  // skin tones receive less correction. The painted mask remains the boundary.
  const yellow = smooth(20, 36, hue) * (1 - smooth(65, 90, hue)) * smooth(.08, .20, sat);
  const neutral = 1 - smooth(.025, .12, sat);
  const skinProtection = 1 - smooth(.48, .82, sat) * (1 - smooth(30, 48, hue));
  const weight = clamp(coverage) * Math.max(yellow, neutral * .12) * skinProtection * smooth(.20, .50, light);
  if (!weight) return [r, g, b];
  const s = sat * (1 - .85 * weight);
  const l = light + (1 - light) * .32 * weight;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs((hue / 60) % 2 - 1));
  const m = l - c / 2;
  const rgb = hue < 60 ? [c,x,0] : hue < 120 ? [x,c,0] : hue < 180 ? [0,c,x] : hue < 240 ? [0,x,c] : hue < 300 ? [x,0,c] : [c,0,x];
  return rgb.map(v => Math.round(clamp(v + m) * 255)) as [number, number, number];
}

/** Render from the freshly drawn source using grayscale mask coverage. */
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
    m.globalCompositeOperation = s.erase ? 'multiply' : 'lighten';
    const stamp = (px: number, py: number) => {
      const x = px - left, y = py - top;
      const inner = s.radius * (1 - Math.max(.001, clamp(s.softness / 100)));
      const gradient = m.createRadialGradient(x, y, inner, x, y, s.radius);
      const value = s.erase ? 0 : Math.round(255 * clamp(s.intensity / 100));
      gradient.addColorStop(0, `rgb(${value},${value},${value})`);
      gradient.addColorStop(1, s.erase ? '#fff' : '#000');
      m.fillStyle = gradient; m.beginPath(); m.arc(x, y, s.radius, 0, Math.PI * 2); m.fill();
    };
    stamp(s.points[0].x, s.points[0].y);
    for (let i = 1; i < s.points.length; i++) {
      const a = s.points[i-1], b = s.points[i];
      const steps = Math.max(1, Math.ceil(Math.hypot(b.x-a.x,b.y-a.y) / Math.max(1,s.radius / 4)));
      for (let n = 1; n <= steps; n++) stamp(a.x+(b.x-a.x)*n/steps, a.y+(b.y-a.y)*n/steps);
    }
  }
  const pixels = ctx.getImageData(left, top, w, h), alpha = m.getImageData(0, 0, w, h).data;
  for (let i = 0; i < pixels.data.length; i += 4) {
    if (!alpha[i] || !pixels.data[i+3]) continue;
    const [r,g,b] = whitenPixel(pixels.data[i], pixels.data[i+1], pixels.data[i+2], alpha[i]/255);
    pixels.data[i] = r; pixels.data[i+1] = g; pixels.data[i+2] = b;
  }
  ctx.putImageData(pixels, left, top);
  mask.width = mask.height = 0;
}
