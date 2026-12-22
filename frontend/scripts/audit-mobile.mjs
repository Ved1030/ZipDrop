// Audit the prerendered Next.js output in Chrome without a running server.
import { chromium } from 'playwright';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve('.next/server/app');
async function htmlFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(entries.map(entry => entry.isDirectory()
    ? htmlFiles(path.join(dir, entry.name))
    : entry.name.endsWith('.html') ? [path.join(dir, entry.name)] : []));
  return nested.flat();
}
const routes = new Map((await htmlFiles(root)).filter(file => !file.includes('_not-found')).map(file => {
  const route = '/' + path.relative(root, file).replaceAll('\\', '/').replace(/\.html$/, '').replace(/(^|\/)index$/, '');
  return [route || '/', file];
}));
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage();
await page.route('**/*', async route => {
  const url = new URL(route.request().url());
  if (url.hostname !== 'zipdrop.test') return route.abort();
  let file = routes.get(url.pathname);
  if (!file && url.pathname.startsWith('/_next/static/')) file = path.join('.next', url.pathname.slice('/_next/'.length));
  if (!file) return route.abort();
  try {
    const body = await readFile(file);
    const ext = path.extname(file);
    await route.fulfill({ body, contentType: ({ '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript', '.json': 'application/json' })[ext] || 'application/octet-stream' });
  } catch { await route.abort(); }
});
const failures = [];
let visits = 0;
for (const width of [320, 360, 375, 390, 412, 430, 480, 600, 768, 820, 1024, 1280, 1440, 1920]) {
  await page.setViewportSize({ width, height: 900 });
  const paths = width === 390 ? [...routes.keys()] : ['/', '/pdf/merge', '/conversion/pdf-to-word', '/text-tools/word-counter'];
  for (const route of paths) {
    try {
      await page.goto('http://zipdrop.test' + route, { waitUntil: 'domcontentloaded', timeout: 15000 });
      visits++;
      const result = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth - innerWidth,
        outside: [...document.querySelectorAll('main *')].filter(el => {
          const rect = el.getBoundingClientRect();
          return rect.width > 0 && (rect.left < -2 || rect.right > innerWidth + 2) && getComputedStyle(el).position !== 'fixed';
        }).slice(0, 3).map(el => `${el.tagName}.${String(el.className).slice(0, 60)}`),
      }));
      if (result.overflow > 1 || result.outside.length) failures.push({ width, route, ...result });
    } catch (error) { failures.push({ width, route, error: String(error).slice(0, 100) }); }
  }
}
console.log(JSON.stringify({ routes: routes.size, visits, failures }, null, 2));
await browser.close();
