import {chromium} from 'playwright';
import {spawn,spawnSync} from 'node:child_process';
import {createServer} from 'node:net';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {setTimeout as sleep} from 'node:timers/promises';

const port=await new Promise(resolve=>{const s=createServer();s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p));});});
const url=`http://127.0.0.1:${port}/utility-tools/password-generator`;
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','dev','--hostname','127.0.0.1','--port',String(port)],{env:{...process.env,ZIPDROP_BUILD_DIR:'.next-password-review',NEXT_PUBLIC_ZIPDROP_CLOUDFLARE:'0'},stdio:['ignore','pipe','pipe'],windowsHide:true});
let logs='';for(const stream of [server.stdout,server.stderr])stream.on('data',x=>logs=(logs+x).slice(-5000));
let browser;
try{
  let ready=false;for(let i=0;i<100;i++){try{if((await fetch(url,{signal:AbortSignal.timeout(30000)})).ok){ready=true;break;}}catch{}await sleep(500);}
  if(!ready)throw Error(logs);
  const dir=process.env.PASSWORD_REVIEW_DIR||join(tmpdir(),'zipdrop-password-layout-review');await mkdir(dir,{recursive:true});
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH||(process.platform==='win32'?'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe':undefined),headless:true,args:['--no-proxy-server']});
  for(const width of [1920,1440,1280,1024,768,390]){
    const page=await browser.newPage({viewport:{width,height:950}});let errors=0;page.on('pageerror',()=>errors++);
    await page.goto(url,{waitUntil:'domcontentloaded',timeout:120000});
    await page.locator('.zw-page-host[data-active="true"]').waitFor({timeout:120000});
    if(width>=768)await page.locator('.zw-page-settings [aria-label="Tool settings"]').waitFor({timeout:120000});
    await page.waitForTimeout(500);
    if(await page.evaluate(()=>document.documentElement.scrollWidth)>width)throw Error('Horizontal overflow at '+width);
    // Capture only the empty state. Generated secrets are never written to screenshots or logs.
    await page.screenshot({path:join(dir,`password-${width}.png`)});
    if(width===1440)await page.getByRole('complementary',{name:'Tool settings',exact:true}).screenshot({path:join(dir,'password-settings-1440.png')});
    await page.getByLabel('Number to generate').selectOption('10');
    await page.getByRole('spinbutton',{name:'Password length'}).fill('128');
    await page.getByRole('button',{name:'Generate',exact:true}).click();
    await page.getByRole('meter',{name:'Estimated password entropy'}).waitFor();
    if(await page.getByRole('heading',{name:'More results'}).locator('..').locator('ol li').count()!==9)throw Error('Incorrect result count');
    await page.getByText('Passphrase',{exact:true}).click();
    await page.getByRole('spinbutton',{name:'Word count'}).fill('12');
    await page.getByRole('button',{name:'Generate',exact:true}).click();
    await page.getByRole('meter',{name:'Estimated password entropy'}).waitFor();
    if(await page.getByRole('heading',{name:'More results'}).locator('..').locator('ol li').count()!==9||errors)throw Error('Passphrase or runtime failure');
    if(await page.evaluate(()=>document.documentElement.scrollWidth)>width)throw Error('Result overflow at '+width);
    console.log('Viewport and both modes passed:',width);await page.close();
  }
  console.log('Empty-state screenshots:',dir);
}catch(error){console.error(error,logs);process.exitCode=1;}
finally{await browser?.close();if(process.platform==='win32')spawnSync('taskkill',['/PID',String(server.pid),'/T','/F'],{stdio:'ignore',windowsHide:true});else server.kill();}
