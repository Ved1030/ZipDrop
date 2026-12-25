import {chromium} from 'playwright';
import {spawn,spawnSync} from 'node:child_process';
import {createServer} from 'node:net';
import {mkdir,mkdtemp,writeFile,rm} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {setTimeout as sleep} from 'node:timers/promises';
import {PDFDocument} from 'pdf-lib';

const before=process.argv.includes('--before');
const routes=process.env.UTILITY_ROUTES?process.env.UTILITY_ROUTES.split(','):process.argv.includes('--codec-only')?['base64-encode','base64-decode','url-encode','url-decode']:['file-type','metadata','base64-encode','base64-decode','url-encode','url-decode'];
const port=await new Promise(resolve=>{const s=createServer();s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p));});});
const origin=`http://127.0.0.1:${port}`;
const temp=await mkdtemp(join(tmpdir(),'zipdrop-utility-font-'));
const mock=join(temp,'font.cjs');
const font=resolve('public/fonts/editor/inter/Inter-opsz-wght.woff2').replace(/\\/g,'/').replace(/^[A-Za-z]:/,'');
const css=`/* latin */\n@font-face { font-family:'Inter'; font-style:normal; font-weight:100 900; font-display:swap; src:url(${font}) format('woff2'); }`;
await writeFile(mock,`module.exports=new Proxy({}, {get(_target,key){return typeof key==='string' && key.startsWith('https://fonts.googleapis.com/') ? ${JSON.stringify(css)} : undefined;}});`);
const production=process.env.UTILITY_PRODUCTION==='1';
const server=spawn(process.execPath,['node_modules/next/dist/bin/next',production?'start':'dev','--hostname','127.0.0.1','--port',String(port)],{env:{...process.env,ZIPDROP_BUILD_DIR:production?'.next-utility-final-build':`.next-utility-review-${process.pid}`,NEXT_FONT_GOOGLE_MOCKED_RESPONSES:mock,NEXT_PUBLIC_ZIPDROP_CLOUDFLARE:'0'},stdio:['ignore','pipe','pipe'],windowsHide:true});
let logs='';for(const stream of [server.stdout,server.stderr])stream.on('data',x=>logs=(logs+x).slice(-5000));
let browser;
try {
  let ready=false;for(let i=0;i<100;i++){try{if((await fetch(origin+'/utility-tools/file-type',{signal:AbortSignal.timeout(60000)})).ok){ready=true;break;}}catch{}await sleep(500);}
  if(!ready)throw Error(logs);
  const dir=join(process.env.UTILITY_REVIEW_DIR||join(tmpdir(),'zipdrop-utility-review'),before?'before':'after');await mkdir(dir,{recursive:true});
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH||(process.platform==='win32'?'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe':undefined),headless:true,args:['--no-proxy-server']});
  const document=await PDFDocument.create();document.addPage();document.setTitle('Layout test');
  const pdf=Buffer.from(await document.save({useObjectStreams:false}));
  for(const route of routes) for(const width of before?[1440,390]:process.env.UTILITY_WIDTH?[Number(process.env.UTILITY_WIDTH)]:[1920,1440,1280,1024,768,390]) {
    const page=await browser.newPage({viewport:{width,height:950}});let errors=0;page.on('pageerror',()=>errors++);
    await page.goto(origin+'/utility-tools/'+route,{waitUntil:'domcontentloaded',timeout:120000});
    await page.locator('.zw-page-host[data-active="true"]').waitFor({timeout:120000});
    if(width>=768)await page.locator('.zw-page-settings [aria-label="Tool settings"]').waitFor({timeout:120000});
    await page.waitForTimeout(350);
    if(before)await page.addStyleTag({content:'nextjs-portal { display:none !important; }'});
    if(width===1440||width===390)await page.screenshot({path:join(dir,`${route}-${width}.png`),fullPage:true});
    if(await page.evaluate(()=>document.documentElement.scrollWidth)>width||errors)throw Error(`Initial overflow/runtime error: ${route} ${width}`);
    if(!before) {
      if(route==='file-type'||route==='metadata') {
        for(const [label,dialog] of [['Google Drive','Import from Google Drive'],['From URL','Import from URL']]) {
          await page.getByRole('button',{name:label,exact:true}).click();
          await page.getByRole('dialog',{name:dialog}).waitFor();
          await page.getByRole('button',{name:'Close import dialog'}).click();
        }
        const chooser=page.waitForEvent('filechooser');await page.getByRole('button',{name:'Choose File',exact:true}).click();
        await (await chooser).setFiles({name:'long-file-name-'.repeat(5)+'.pdf',mimeType:'application/pdf',buffer:pdf});
        await page.getByRole('button',{name:route==='file-type'?'Detect type':'Read metadata',exact:true}).click();
        try { await page.getByRole('heading',{name:route==='file-type'?'File type detected':'Metadata',exact:true}).waitFor({timeout:15000}); }
        catch(error) {
          await page.screenshot({path:join(dir,`${route}-${width}-failure.png`),fullPage:true});
          console.error(await page.locator('h2').evaluateAll(nodes=>nodes.map(n=>({text:n.textContent,rect:n.getBoundingClientRect().toJSON(),parent:n.parentElement?.outerHTML.slice(0,300)}))),await page.locator('[role="alert"]').allTextContents());
          throw error;
        }
        if(route==='file-type') {
          await page.getByRole('switch',{name:'Show header bytes'}).uncheck();
          await page.getByRole('switch',{name:'Show header bytes'}).check();
        } else {
          await page.getByRole('switch',{name:'Show raw field names'}).check();
        }
      } else {
        const input=page.locator('#utility-input');
        await input.fill(route==='base64-decode'?'SGVsbG8=':route==='url-decode'?'hello%20world':'Hello world');
        await page.getByRole('textbox',{name:'Output',exact:true}).waitFor();
        await page.waitForFunction(()=>{const o=document.querySelector('textarea[aria-label="Output"]');return o&&o.value.length>0;},{},{timeout:60000});
        const expected={'base64-encode':'SGVsbG8gd29ybGQ=','base64-decode':'Hello','url-encode':'Hello%20world','url-decode':'hello world'}[route];
        if(await page.getByRole('textbox',{name:'Output',exact:true}).inputValue()!==expected)throw Error(`Unexpected output: ${route}`);
        if(width===1440||width===390)await page.screenshot({path:join(dir,`${route}-${width}-success.png`),fullPage:true});
        if(route==='url-decode') {
          await input.fill('%ZZ');
          await page.getByRole('alert').waitFor({timeout:60000});
          await page.getByText('Split query string',{exact:true}).click();
          await input.fill('a=1&a=2&long='+('x'.repeat(500)));
          await page.getByRole('table',{name:'Query parameters'}).waitFor({timeout:60000});
          const rows=await page.getByRole('table',{name:'Query parameters'}).locator('tbody tr').allTextContents();
          if(rows[0]!=='a1'||rows[1]!=='a2')throw Error('Duplicate query parameters changed');
          await page.getByText('Advanced options',{exact:true}).click();
          await page.getByRole('switch',{name:/Decode repeatedly/}).check();
        } else {
          if(route==='url-encode') {
            await page.getByRole('radio',{name:/^Encode full URL/}).check();
            await input.fill('https://example.com/a b');
            await page.waitForFunction(()=>document.querySelector('textarea[aria-label="Output"]')?.value==='https://example.com/a%20b');
            await page.getByRole('radio',{name:/^Encode text/}).check();
          }
          await input.fill('x'.repeat(width===390?100000:2000));
          if(width===390&&route!=='base64-decode') {
            await page.getByText(/Preview limited to 24,000 characters/).waitFor({timeout:60000});
          }
        }
        if(route==='base64-decode') {await input.fill('%%%invalid');await page.getByRole('alert').waitFor({timeout:60000});}
        if(route==='base64-encode'||route==='base64-decode') {
          await page.getByRole('radio',{name:/^File/}).check();
          if(route==='base64-encode') {
            const chooser=page.waitForEvent('filechooser');await page.getByRole('button',{name:'Choose File',exact:true}).click();
            await (await chooser).setFiles({name:'sample.txt',mimeType:'text/plain',buffer:Buffer.from('Hello')});
          } else {
            await input.fill('SGVsbG8=');
            await page.getByRole('button',{name:'Download file',exact:true}).waitFor({timeout:60000});
          }
          await page.getByRole('radio',{name:/^Text/}).check();
        }
      }
      if(width>=768) {
        await page.getByRole('button',{name:'Collapse tool settings'}).click();
        await page.getByRole('button',{name:'Expand tool settings'}).click();
      }
      if(await page.evaluate(()=>document.documentElement.scrollWidth)>width||errors)throw Error(`Result overflow/runtime error: ${route} ${width}`);
      if(width===1440||width===390)await page.screenshot({path:join(dir,`${route}-${width}-result.png`),fullPage:true});
    }
    console.log(before?'Captured':'Passed',route,width);await page.close();
  }
  console.log('Screenshots:',dir);
} catch(error){console.error(error,logs);process.exitCode=1;}
finally {
  await browser?.close();
  if(process.platform==='win32')spawnSync('taskkill',['/PID',String(server.pid),'/T','/F'],{stdio:'ignore',windowsHide:true});else server.kill();
  server.stdout?.destroy();server.stderr?.destroy();server.unref();
  await rm(temp,{recursive:true,force:true});
}
