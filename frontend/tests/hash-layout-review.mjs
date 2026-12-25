import {chromium} from 'playwright';
import {spawn,spawnSync} from 'node:child_process';
import {createServer} from 'node:net';
import {createHash} from 'node:crypto';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {setTimeout as sleep} from 'node:timers/promises';

const port=await new Promise(resolve=>{const s=createServer();s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p));});});
const origin=`http://127.0.0.1:${port}`,url=origin+'/utility-tools/file-hash';
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','dev','--hostname','127.0.0.1','--port',String(port)],{env:{...process.env,ZIPDROP_BUILD_DIR:'.next-hash-review',NEXT_PUBLIC_ZIPDROP_CLOUDFLARE:'0'},stdio:['ignore','pipe','pipe'],windowsHide:true});
let logs='';for(const stream of [server.stdout,server.stderr])stream.on('data',x=>logs=(logs+x).slice(-5000));
let browser;
try{
  let ready=false;for(let i=0;i<100;i++){try{if((await fetch(url,{signal:AbortSignal.timeout(30000)})).ok){ready=true;break;}}catch{}await sleep(500);}
  if(!ready)throw Error(logs);
  const dir=process.env.HASH_REVIEW_DIR||join(tmpdir(),'zipdrop-hash-layout-review');await mkdir(dir,{recursive:true});
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH||(process.platform==='win32'?'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe':undefined),headless:true,args:['--no-proxy-server']});
  const bytes=Buffer.from('ZipDrop hash layout test'),expected=createHash('sha256').update(bytes).digest('hex');
  for(const width of [1920,1440,1280,1024,768,390]){
    const page=await browser.newPage({viewport:{width,height:950}});let errors=0;page.on('pageerror',()=>errors++);
    await page.goto(url,{waitUntil:'domcontentloaded',timeout:120000});
    await page.locator('.zw-page-host[data-active="true"]').waitFor({timeout:120000});
    if(width>=768)await page.locator('.zw-page-settings [aria-label="Tool settings"]').waitFor({timeout:120000});
    await page.waitForTimeout(500);
    if(await page.evaluate(()=>document.documentElement.scrollWidth)>width)throw Error('Initial overflow at '+width);
    await page.screenshot({path:join(dir,`hash-${width}.png`)});
    const chooser=page.waitForEvent('filechooser');await page.getByRole('button',{name:'Choose File',exact:true}).click();
    await (await chooser).setFiles({name:'sample.txt',mimeType:'text/plain',buffer:bytes});
    for(const name of ['SHA-384','SHA-512','SHA-1','MD5'])await page.getByRole('switch',{name}).check();
    await page.getByRole('button',{name:'Generate Hashes'}).click();
    await page.getByRole('heading',{name:'Hashes generated'}).waitFor({timeout:60000});
    await page.getByLabel('Compare with expected hash').fill(expected);
    await page.getByText('SHA-256: Match',{exact:true}).waitFor();
    await page.getByLabel('Compare with expected hash').fill('0'.repeat(64));
    await page.getByText('SHA-256: Mismatch',{exact:true}).waitFor();
    if(await page.evaluate(()=>document.documentElement.scrollWidth)>width||errors)throw Error('Result overflow or runtime failure at '+width);
    if(width===1440||width===390)await page.getByRole('heading',{name:'Hashes generated'}).locator('..').locator('..').locator('..').screenshot({path:join(dir,`hash-results-${width}.png`)});
    console.log('Layout and all five hashes passed:',width);await page.close();
  }
  console.log('Requested alias HTTP status:',(await fetch(origin+'/utility-tools/file-hash-generator')).status);
  console.log('Screenshots:',dir);
}catch(error){console.error(error,logs);process.exitCode=1;}
finally{await browser?.close();if(process.platform==='win32')spawnSync('taskkill',['/PID',String(server.pid),'/T','/F'],{stdio:'ignore',windowsHide:true});else server.kill();}
