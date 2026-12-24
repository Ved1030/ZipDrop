import { acceptForTests } from './accept-for-tests.mjs';
import { chromium } from 'playwright';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';

await mkdir(join(process.cwd(),'.browser-cache'),{recursive:true});
const profile=await mkdtemp(join(process.cwd(),'.browser-cache','profile-'));
const extension=resolve('.output/chrome-mv3');
let context;
const server=createServer((req,res)=>{
  req.resume();
  const path=new URL(req.url||'/','http://127.0.0.1').pathname;
  if(path==='/api/receive/AB12'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({type:'files',files:[{file_name:'example.pdf',file_size:5,file_url:'/download/AB12/0'}]}));}
  else if(path==='/api/upload'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({code:'AB12',files:[{file_name:'example.pdf',file_url:'/download/AB12/0',file_size:5}]}));}
  else if(path==='/convert/pdf-to-word'){res.setHeader('Content-Type','application/vnd.openxmlformats-officedocument.wordprocessingml.document');res.end('docx output');}
  else{res.statusCode=404;res.end();}
});
try {
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(18765,'127.0.0.1',resolve);});
  context=await chromium.launchPersistentContext(profile,{
    executablePath:process.env.CHROME_PATH || undefined,channel:process.env.CHROME_PATH?undefined:'chromium',headless:true,
    ignoreDefaultArgs:['--disable-extensions'],
    args:[`--disable-extensions-except=${extension}`,`--load-extension=${extension}`,'--host-resolver-rules=MAP api.getzipdrop.com 127.0.0.1'],
  });
  // The test build targets the local mock server; production DNS is blocked.
  const worker=context.serviceWorkers()[0] || await context.waitForEvent('serviceworker',{timeout:15000});
  await acceptForTests(context,worker);
  const workerUrl=new URL(worker.url());
  const base=workerUrl.protocol+'//'+workerUrl.host;
  const page=await context.newPage();
  page.on('pageerror',e=>console.error('Page error:',e.message));
  for(const width of [350,500,800]){
    await page.setViewportSize({width,height:800});
    await page.goto(base+'/sidepanel.html');
    await page.getByRole('button',{name:'Convert',exact:true}).click();
    await page.locator('input[type=file]:not([webkitdirectory])').setInputFiles({name:'example.pdf',mimeType:'application/pdf',buffer:Buffer.from('test!')});
    await page.getByRole('button',{name:'DOCX',exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await page.getByRole('button',{name:'Receive',exact:true}).first().click();
    await page.getByLabel('Code character 1').fill('A');
    await page.getByLabel('Code character 2').fill('B');
    await page.getByLabel('Code character 3').fill('1');
    await page.getByLabel('Code character 4').fill('2');
    await page.getByRole('button',{name:'Receive',exact:true}).last().click();
    await page.getByText('example.pdf',{exact:true}).waitFor();
  }
  await page.goto(base+'/popup.html');
  await page.getByRole('button',{name:'Share',exact:true}).waitFor();
  await page.goto(base+'/sidepanel.html');
  await page.locator('input[type=file]:not([webkitdirectory])').setInputFiles({name:'example.pdf',mimeType:'application/pdf',buffer:Buffer.from('test!')});
  await page.getByRole('button',{name:'Share',exact:true}).last().click();
  try { await page.getByText('AB12',{exact:true}).waitFor({timeout:20000}); }
  catch(error){console.error('Share UI:',await page.locator('body').innerText());console.error('Operation:',await page.evaluate(async()=>{
    const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('zipdrop-extension');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
    return await new Promise(resolve=>{const r=db.transaction('items').objectStore('items').getAllKeys();r.onsuccess=()=>{db.close();resolve(r.result);};});
  }));throw error;}
  await page.getByRole('button',{name:'Convert',exact:true}).click();
  await page.locator('input[type=file]:not([webkitdirectory])').setInputFiles({name:'example.pdf',mimeType:'application/pdf',buffer:Buffer.from('test!')});
  await page.getByRole('button',{name:'DOCX',exact:true}).click();
  await page.getByRole('button',{name:'Convert',exact:true}).last().click();
  await page.getByRole('button',{name:'Save As',exact:true}).waitFor({timeout:20000});
  console.log('Extension UI and mocked receive checks passed at 350, 500 and 800 px.');
} finally {
  await context?.close();server.close();await rm(profile,{recursive:true,force:true});
}
