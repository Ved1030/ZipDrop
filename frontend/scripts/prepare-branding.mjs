import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const [iconSource, wordmarkSource] = process.argv.slice(2);
if (!iconSource || !wordmarkSource) throw new Error('Provide the icon and wordmark image paths.');
const output = path.resolve('public/branding');
await mkdir(output, { recursive: true });

async function removeBackground(source, removeInterior = false) {
  const { data, info } = await sharp(source).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const seen = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0, tail = 0;
  function visit(x, y) {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const p = y * width + x;
    if (seen[p]) return;
    seen[p] = 1;
    const i = p * 4;
    const rgb = [data[i], data[i+1], data[i+2]];
    if (Math.min(...rgb) < 222 || Math.max(...rgb) - Math.min(...rgb) > 15) return;
    data[i+3] = 0;
    queue[tail++] = p;
  }
  for (let x = 0; x < width; x++) { visit(x, 0); visit(x, height-1); }
  for (let y = 0; y < height; y++) { visit(0, y); visit(width-1, y); }
  while (head < tail) {
    const p = queue[head++], x = p % width, y = Math.floor(p / width);
    visit(x-1,y); visit(x+1,y); visit(x,y-1); visit(x,y+1);
  }
  if (removeInterior) {
    for (let i = 0; i < data.length; i += 4) {
      const rgb = [data[i], data[i+1], data[i+2]];
      if (Math.min(...rgb) >= 222 && Math.max(...rgb) - Math.min(...rgb) <= 15) data[i+3] = 0;
    }
  }
  let left = width, top = height, right = 0, bottom = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (data[(y*width+x)*4+3]) { left = Math.min(left,x); right = Math.max(right,x); top = Math.min(top,y); bottom = Math.max(bottom,y); }
  }
  return sharp(data, { raw: { width, height, channels: 4 } }).extract({ left, top, width: right-left+1, height: bottom-top+1 }).png().toBuffer();
}
const icon = await removeBackground(iconSource);
const wordmark = await removeBackground(wordmarkSource, true);
await writeFile(path.join(output, 'zipdrop-icon.png'), icon);
await writeFile(path.join(output, 'zipdrop-wordmark.png'), wordmark);
await sharp(icon).webp({ quality: 94 }).toFile(path.join(output, 'zipdrop-icon.webp'));
await sharp(wordmark).webp({ quality: 96 }).toFile(path.join(output, 'zipdrop-wordmark.webp'));
await writeFile('public/zipdrop-logo.png', wordmark);
await sharp(wordmark).webp({ quality: 96 }).toFile('public/zipdrop-logo.webp');
// Retain the existing social banner and its copy, replacing its wordmark area.
const banner = await sharp('public/og-image.png').ensureAlpha().raw().toBuffer({ resolveWithObject: true });
if (banner.info.width === 1200 && banner.info.height === 630) {
  for (let y = 105; y < 340; y++) for (let x = 230; x < 975; x++) {
    const row = y * 1200 * 4, at = row + x * 4, t = (x - 230) / 745;
    for (let c = 0; c < 3; c++) banner.data[at+c] = Math.round(banner.data[row+229*4+c]*(1-t) + banner.data[row+975*4+c]*t);
  }
  const mark = await sharp(wordmark).resize({ width: 680, height: 190, fit: 'inside' }).png().toBuffer();
  const meta = await sharp(mark).metadata();
  const result = await sharp(banner.data, { raw: { width: 1200, height: 630, channels: 4 } })
    .composite([{ input: mark, left: Math.round((1200-meta.width)/2), top: Math.round(220-meta.height/2) }]).png().toBuffer();
  await writeFile('public/og-image.png', result);
}
const icoImages = [];
for (const size of [16,32,48,96,180,192,512]) {
  const png = await sharp(icon).resize(Math.round(size * .94), Math.round(size * .94), { fit: 'contain', background: '#00000000' })
    .extend({ top: Math.floor((size-Math.round(size*.94))/2), bottom: Math.ceil((size-Math.round(size*.94))/2), left: Math.floor((size-Math.round(size*.94))/2), right: Math.ceil((size-Math.round(size*.94))/2), background: '#00000000' }).png().toBuffer();
  const name = size === 180 ? 'apple-touch-icon.png' : size <= 96 ? `favicon-${size}x${size}.png` : `icon-${size}x${size}.png`;
  await writeFile(path.resolve('public', name), png);
  if (size === 512 || size === 192 || size === 96) await writeFile(path.join(output, `zipdrop-icon-${size}.png`), png);
  if (size <= 48) icoImages.push({ size, png });
}
const header = Buffer.alloc(6 + 16 * icoImages.length);
header.writeUInt16LE(1, 2); header.writeUInt16LE(icoImages.length, 4);
let offset = header.length;
icoImages.forEach(({size,png}, i) => {
  const p = 6 + i*16;
  header[p] = size; header[p+1] = size; header.writeUInt16LE(1,p+4); header.writeUInt16LE(32,p+6);
  header.writeUInt32LE(png.length,p+8); header.writeUInt32LE(offset,p+12); offset += png.length;
});
const ico = Buffer.concat([header, ...icoImages.map(i => i.png)]);
await writeFile('app/favicon.ico', ico);
await writeFile('public/favicon.ico', ico);
