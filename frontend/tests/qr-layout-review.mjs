import {chromium} from 'playwright';
import {spawn,spawnSync} from 'node:child_process';
import {createServer} from 'node:net';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {setTimeout as sleep} from 'node:timers/promises';

const port=await new Promise(resolve=>{const s=createServer();s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p));});});
const url=`http://127.0.0.1:${port}/utility-tools/qr-generator`;
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','dev','--hostname','127.0.0.1','--port',String(port)],{env:{...process.env,ZIPDROP_BUILD_DIR:'.next-qr-review',NEXT_PUBLIC_ZIPDROP_CLOUDFLARE:'0'},stdio:['ignore','pipe','pipe'],windowsHide:true});
let logs='';for(const stream of [server.stdout,server.stderr])stream.on('data',x=>logs=(logs+x).slice(-5000));
let browser;
try{
  let ready=false;for(let i=0;i<100;i++){try{if((await fetch(url,{signal:AbortSignal.timeout(30000)})).ok){ready=true;break;}}catch{}await sleep(500);}
  if(!ready)throw Error(logs);
  const dir=process.env.QR_REVIEW_DIR||join(tmpdir(),'zipdrop-qr-layout-review');await mkdir(dir,{recursive:true});
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH||(process.platform==='win32'?'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe':undefined),headless:true,args:['--no-proxy-server']});
  for(const width of [1920,1440,1280,1024,768,390]){
    const page=await browser.newPage({viewport:{width,height:950}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(url,{waitUntil:'domcontentloaded',timeout:120000});await page.getByRole('button',{name:'Customize',exact:true}).waitFor({timeout:120000});
    await page.locator('.zw-page-host[data-active="true"]').waitFor({timeout:120000});
    if(width>=768)await page.locator('.zw-page-settings [aria-label="Tool settings"]').waitFor({timeout:120000});
    await page.waitForTimeout(500);
    const info=await page.evaluate(()=>({document:document.documentElement.scrollWidth,settings:document.querySelector('[aria-label="Tool settings"]')?.getBoundingClientRect().width,preview:document.querySelector('[aria-label="QR code preview"]')?.getBoundingClientRect().width}));
    await page.screenshot({path:join(dir,`qr-${width}.png`)});
    await page.getByRole('button',{name:'1024 px'}).click();await page.getByRole('button',{name:'Rounded pattern',exact:true}).click();
    await page.getByText('More options',{exact:true}).click();await page.getByRole('button',{name:'Preview',exact:true}).click();await page.getByRole('button',{name:'Customize',exact:true}).click();
    await page.getByRole('textbox',{name:'URL',exact:true}).fill('https://example.com');
    await page.getByAltText('Generated QR code').waitFor({timeout:30000});
    if(width===1440||width===390)await page.getByLabel('QR code preview',{exact:true}).screenshot({path:join(dir,`qr-preview-${width}.png`)});
    if(width===1440)await page.getByRole('complementary',{name:'Tool settings',exact:true}).screenshot({path:join(dir,'qr-settings-1440.png')});
    console.log(JSON.stringify({width,...info,errors}));if(info.document>width||errors.length)throw Error('Layout or runtime error at '+width);await page.close();
  }
  console.log('Screenshots:',dir);
}catch(error){console.error(error,logs);process.exitCode=1;}
finally{await browser?.close();if(process.platform==='win32')spawnSync('taskkill',['/PID',String(server.pid),'/T','/F'],{stdio:'ignore',windowsHide:true});else server.kill();}
