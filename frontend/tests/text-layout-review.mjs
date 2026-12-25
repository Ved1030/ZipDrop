import { chromium } from 'playwright';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdir, mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';

const routes = process.env.TEXT_ROUTES?.split(',') ?? ['word-counter','character-counter','sentence-counter','case-converter','remove-spaces',
  'remove-duplicates','formatter','sorter','compare','find-replace'];
const before = process.argv.includes('--before');
const port = await new Promise(resolvePort => {
  const server = createServer();
  server.listen(0,'127.0.0.1',()=>{const value=server.address().port;server.close(()=>resolvePort(value));});
});
const origin = `http://127.0.0.1:${port}`;
const temp = await mkdtemp(join(tmpdir(),'zipdrop-text-review-'));
const mock = join(temp,'font.cjs');
const font = resolve('public/fonts/editor/inter/Inter-opsz-wght.woff2');
const css = `/* latin */\n@font-face { font-family:'Inter'; font-style:normal; font-weight:100 900; font-display:swap; src: url(/zipdrop-review-inter.woff2) format('woff2'); }`;
await writeFile(mock,`const fs=require('node:fs'); const read=fs.readFileSync; fs.readFileSync=function(path,...args){return read.call(this,path==='/zipdrop-review-inter.woff2'?${JSON.stringify(font)}:path,...args);}; module.exports=new Proxy({}, {get(_target,key){return typeof key==='string' && key.startsWith('https://fonts.googleapis.com/') ? ${JSON.stringify(css)} : undefined;}});`);
const production = process.env.TEXT_PRODUCTION === '1';
const server = spawn(process.execPath,['node_modules/next/dist/bin/next',production?'start':'dev','--hostname','127.0.0.1','--port',String(port)], {
  env:{...process.env,ZIPDROP_BUILD_DIR:production?'.next-text-final-build':`.next-text-review-${process.pid}`,
    NEXT_FONT_GOOGLE_MOCKED_RESPONSES:mock,NEXT_PUBLIC_ZIPDROP_CLOUDFLARE:'0'},
  stdio:['ignore','pipe','pipe'],windowsHide:true,
});
let logs='';
for (const stream of [server.stdout,server.stderr]) stream.on('data',data=>{logs=(logs+data).slice(-6000);});
let browser;
try {
  let ready=false;
  for(let i=0;i<120;i++) {
    try {if((await fetch(origin+'/text-tools/word-counter',{signal:AbortSignal.timeout(60000)})).ok){ready=true;break;}} catch {}
    await sleep(500);
  }
  if(!ready) throw Error(logs);
  const dir=join(process.env.TEXT_REVIEW_DIR || join(tmpdir(),'zipdrop-text-screenshots'),before?'before':'after');
  await mkdir(dir,{recursive:true});
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH || (process.platform==='win32'?'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe':undefined),headless:true,args:['--no-proxy-server']});
  for (const route of routes) for (const width of process.env.TEXT_WIDTHS?.split(',').map(Number) ?? (before?[1440,390]:[1920,1440,1280,1024,768,390])) {
    const context=await browser.newContext({viewport:{width,height:900},acceptDownloads:true,permissions:['clipboard-read','clipboard-write']});
    const page=await context.newPage();
    const errors=[];page.on('pageerror',error=>errors.push(error.message));
    await page.goto(`${origin}/text-tools/${route}`,{waitUntil:'networkidle',timeout:120000});
    const inputs=page.locator('textarea[id^="text-input-"]');
    await inputs.first().waitFor();
    const check=async label=>{
      const overflow=await page.evaluate(()=>({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));
      if(overflow.scroll>overflow.width+1 || errors.length) {
        const offenders=await page.evaluate(()=>[...document.querySelectorAll('body *')].map(el=>({tag:el.tagName,cls:el.className,right:Math.round(el.getBoundingClientRect().right),text:el.textContent?.slice(0,60)})).filter(el=>el.right>document.documentElement.clientWidth+2).slice(0,12));
        throw Error(`${route} ${width} ${label}: ${JSON.stringify({overflow,errors,offenders})}`);
      }
    };
    await check('empty');
    if(width===1440 || width===390) await page.screenshot({path:join(dir,`${route}-${width}-empty.png`),fullPage:true});
    await inputs.first().fill('A useful draft. A useful draft.\nA second line with café and emoji 🙂.');
    if(route==='compare') await inputs.nth(1).fill('A useful draft.\nA revised second line.');
    await page.waitForTimeout(1200);
    if(route==='find-replace') {
      await page.getByLabel('Find',{exact:true}).fill('useful');
      await page.getByLabel('Replace with',{exact:true}).fill('helpful');
      await page.waitForTimeout(1000);
    }
    const more=page.locator('summary').filter({hasText:'More options'});
    if(await more.count()) await more.first().click();
    await check('populated');
    if(width===1440 || width===390) await page.screenshot({path:join(dir,`${route}-${width}-result.png`),fullPage:true});
    const download=page.getByRole('button',{name:/^Download/}).first();
    if(await download.count()) {
      const event=page.waitForEvent('download');await download.click();const file=await event;
      if(!(await readFile(await file.path())).length) throw Error(`Empty download: ${route}`);
    }
    const copy=page.getByRole('button',{name:/^Copy/}).first();
    if(await copy.count() && await copy.isEnabled()) {
      await copy.click();
      if(!(await page.evaluate(()=>navigator.clipboard.readText())).length) throw Error(`Empty clipboard: ${route}`);
    }
    if(process.env.TEXT_EXTRA === '1') {
      const settings=page.locator('aside[aria-label="Tool settings"]');
      const select=settings.locator('select').first();
      if(await select.count()) {
        const values=await select.locator('option').evaluateAll(options=>options.map(option=>option.value));
        await select.selectOption(values.at(-1));
      }
      const toggle=settings.getByRole('switch').first();
      if(await toggle.count()) await toggle.click();
      if(route==='case-converter') {
        await settings.getByRole('radio',{name:/^UPPERCASE/}).check();
        await page.waitForFunction(()=>document.querySelector('textarea[aria-label="Output"]')?.value.startsWith('A USEFUL DRAFT.'));
      }
      if(route==='find-replace') {
        await settings.getByRole('switch',{name:'Regular expression'}).check();
        await settings.getByLabel('Find',{exact:true}).fill('[');
        await page.getByRole('alert').first().waitFor();
      }
      await check('changed settings');
    }
    if(width>=768) {
      const collapse=page.getByRole('button',{name:'Collapse tool settings'});
      await collapse.click();await page.getByRole('button',{name:'Expand tool settings'}).click();
    }
    if(width===390 || width===1440) {
      await inputs.first().fill('Longword'.repeat(3000));await page.waitForTimeout(1000);await check('long');
      for(const zoom of [1.25,1.5]) {
        await page.evaluate(z=>{document.documentElement.style.zoom=String(z);},zoom);await check(`zoom ${zoom}`);
      }
      await page.evaluate(()=>{document.documentElement.style.zoom='';});
      const upload=page.locator('input[type=file]').first();
      await upload.setInputFiles({name:'invalid.txt',mimeType:'text/plain',buffer:Buffer.from([0xff])});
      await page.getByRole('alert').first().waitFor();await check('invalid UTF-8');
    }
    console.log('Passed',route,width);
    await context.close();
  }
  console.log('Screenshots',dir);
} catch(error) {console.error(error,logs);process.exitCode=1;}
finally {
  await browser?.close();
  if(process.platform==='win32') spawnSync('taskkill',['/PID',String(server.pid),'/T','/F'],{stdio:'ignore',windowsHide:true});
  else server.kill();
  server.stdout?.destroy();server.stderr?.destroy();server.unref();
  await rm(temp,{recursive:true,force:true});
}
