import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';

const css = (await readFile(new URL('../app/globals.css', import.meta.url), 'utf8')).replace(/@import[^;]+;/g, '');
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage();
const results = [];
for (const width of [320, 360, 375, 390, 412, 430, 480, 600, 768, 820, 1024, 1280, 1440, 1920]) {
  await page.setViewportSize({ width, height: 900 });
  await page.setContent(`<style>${css}</style><section class="share-receive-layout"><div class="glass-card share-panel-card share-upload-card"><div class="upload-sources"><button>Files</button><button>Folder</button><button>Google Drive</button><button>From URL</button></div></div><div class="glass-card share-panel-card share-receive-card"><div class="receive-code-grid" style="display:flex;gap:10px">${'<div class="receive-code-digit" style="flex:0 1 68px;height:68px;min-width:0"></div>'.repeat(4)}</div></div></section><main class="zd-tool-shell"><div class="zd-tool-container"><div class="zd-tool-workspace zd-tool-workspace--settings"><section class="zd-tool-card zd-tool-upload-card">Upload</section><aside class="zd-tool-card zd-tool-control-card"><div class="zd-tool-settings">Settings</div><div class="zd-tool-action">Action</div></aside><div class="zd-tool-result-card">Result</div></div></div></main>`);
  results.push(await page.evaluate(() => {
    const [a,b] = [...document.querySelectorAll('.share-panel-card')].map(el => el.getBoundingClientRect());
    const [u,s] = [...document.querySelectorAll('.zd-tool-upload-card,.zd-tool-control-card')].map(el => el.getBoundingClientRect());
    return { width: innerWidth, shareStacked: b.top >= a.bottom, shareEqualWidth: Math.abs(a.width-b.width)<1, toolsStacked: s.top >= u.bottom, overflow: document.documentElement.scrollWidth-innerWidth };
  }));
}
console.log(JSON.stringify(results, null, 2));
await browser.close();
