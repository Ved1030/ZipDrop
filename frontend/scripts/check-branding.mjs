import { chromium } from 'playwright';
import { readFile, mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage();
const root = path.resolve('.next/server/app');
async function findPages(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  return (await Promise.all(entries.map(entry => entry.isDirectory() ? findPages(path.join(dir, entry.name)) : entry.name.endsWith('.html') ? [path.join(dir, entry.name)] : []))).flat();
}
const pages = new Map((await findPages(root)).filter(file => !file.includes('_not-found')).map(file => [('/' + path.relative(root, file).replaceAll('\\', '/').replace(/\.html$/, '').replace(/(^|\/)index$/, '')) || '/', file]));
await page.route('**/*', async route => {
  const url = new URL(route.request().url());
  if (url.hostname !== 'zipdrop.test') return route.abort();
  let file;
  if (pages.has(url.pathname)) file = pages.get(url.pathname);
  else if (url.pathname.startsWith('/_next/static/')) file = '.next/' + url.pathname.slice(7);
  else if (url.pathname === '/_next/image') file = 'public' + new URL(url.searchParams.get('url'), 'http://zipdrop.test').pathname;
  else file = 'public' + url.pathname;
  try {
    const body = await readFile(path.resolve(file));
    const type = ({ '.html':'text/html', '.css':'text/css', '.js':'application/javascript', '.webp':'image/webp', '.png':'image/png', '.ico':'image/x-icon' })[path.extname(file)];
    await route.fulfill({ body, contentType: type });
  } catch { await route.abort(); }
});
await mkdir('branding-screenshots', { recursive: true });
const results = [];
for (const width of [320, 375, 390, 430, 768, 1024, 1440, 1920]) {
  await page.setViewportSize({ width, height: 900 });
  await page.goto('http://zipdrop.test/', { waitUntil: 'networkidle' });
  results.push(await page.evaluate(() => ({ width: innerWidth, overflow: document.documentElement.scrollWidth-innerWidth,
    logos: [...document.querySelectorAll('img[alt="ZipDrop"]')].map(img => ({ loaded: img.complete && img.naturalWidth > 0, src: img.currentSrc })),
    icons: [...document.querySelectorAll('link[rel="icon"]')].map(link => link.getAttribute('href')) })));
  if ([390, 1440].includes(width)) await page.screenshot({ path: `branding-screenshots/home-${width}.png`, fullPage: false });
}
await page.setViewportSize({ width: 390, height: 900 });
const failures = [];
for (const route of pages.keys()) {
  try {
    await page.goto('http://zipdrop.test' + route, { waitUntil: 'domcontentloaded' });
    const check = await page.evaluate(async () => {
      const logos = [...document.querySelectorAll('img[alt="ZipDrop"]')];
      await Promise.all(logos.map(img => { img.loading = 'eager'; return img.decode().catch(() => undefined); }));
      return { overflow: document.documentElement.scrollWidth - innerWidth, broken: logos.filter(img => !img.naturalWidth).length,
        old: [...document.querySelectorAll('img')].some(img => /\/zipdrop-logo\.(webp|png)/.test(img.currentSrc || img.src)) };
    });
    if (check.overflow > 1 || check.old || check.broken) failures.push({ route, ...check });
  } catch { failures.push({ route, error: 'Page failed to load' }); }
}
console.log(JSON.stringify({ routes: pages.size, failures }));
console.log(JSON.stringify(results, null, 2));
await browser.close();
