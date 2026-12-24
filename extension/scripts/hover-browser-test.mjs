import { chromium } from 'playwright';
import { cp, mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createServer } from 'node:http';
import assert from 'node:assert/strict';

const profile=await mkdtemp(join(tmpdir(),'zipdrop-hover-'));
const requestedFiles=[];
const server=createServer((req,res)=>{if(/\.(pdf|png)$/.test(req.url||''))requestedFiles.push(req.url);res.setHeader('Content-Type','text/html');res.end('<a href="/sample.pdf">Sample PDF</a><button id="dynamic" style="display:block;margin-top:220px">Add</button><script>document.querySelector("#dynamic").onclick=()=>{const a=document.createElement("a");a.href="/later.png";a.textContent="Dynamic image";document.body.append(a)}</script>');});
const extension=join(profile,'extension');
const browserProfile=join(profile,'browser');
let context;
async function launch(){
  const browser=await chromium.launchPersistentContext(browserProfile,{executablePath:process.env.CHROME_PATH,headless:true,
    ignoreDefaultArgs:['--disable-extensions'],args:['--enable-unsafe-extension-debugging']});
  const session=await browser.browser().newBrowserCDPSession();
  await session.send('Extensions.loadUnpacked',{path:extension});
  return browser;
}
async function extensionPage(){
  const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker',{timeout:15000});
  const u=new URL(worker.url()), page=await context.newPage();
  await page.goto(`${u.protocol}//${u.host}/sidepanel.html`);return page;
}
async function hoverTest(origin){
  const page=await context.newPage();await page.goto(origin);
  async function hoverUntilReady(text){
    for(let i=0;i<30;i++){
      await page.mouse.move(500,300);
      await page.getByText(text).hover({force:true});
      if(await page.getByRole('button',{name:'ZipDrop actions'}).count())return;
      await page.waitForTimeout(150);
    }
    await page.getByRole('button',{name:'ZipDrop actions'}).waitFor({timeout:2000});
  }
  await hoverUntilReady('Sample PDF');
  await page.getByRole('button',{name:'ZipDrop actions'}).click();
  assert.equal(await page.getByRole('button',{name:'Convert with ZipDrop'}).count(),1);
  await page.getByRole('button',{name:'Add',exact:true}).click();await hoverUntilReady('Dynamic image');
  await page.reload();await hoverUntilReady('Sample PDF');await page.close();
}
try{
  // An isolated test copy pre-grants host access. The native permission prompt
  // itself is not exercised in headless Chromium.
  await cp(resolve('.output/chrome-mv3'),extension,{recursive:true});
  const manifestPath=join(extension,'manifest.json');
  const manifest=JSON.parse(await readFile(manifestPath,'utf8'));
  manifest.host_permissions.push('https://*/*','http://*/*');
  await writeFile(manifestPath,JSON.stringify(manifest));
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  const origin=`http://127.0.0.1:${server.address().port}`;
  context=await launch();const setup=await extensionPage();
  await setup.getByLabel('I agree to the Privacy Policy.').check();await setup.getByLabel('I agree to the Terms of Use.').check();
  await setup.getByLabel('Enable website hover actions (recommended)').check();
  await setup.getByRole('button',{name:'Agree & Continue'}).click();
  try{await setup.getByRole('navigation').waitFor({timeout:10000});}
  catch(error){console.error('Onboarding state:',await setup.locator('body').innerText());console.error('Permission:',await setup.evaluate(()=>chrome.permissions.getAll()));throw error;}
  assert.equal(await setup.evaluate(()=>chrome.permissions.contains({origins:['https://*/*','http://*/*']})),true);
  await hoverTest(origin);await context.close();context=await launch();
  const settings=await extensionPage();await settings.getByRole('navigation').waitFor();await hoverTest(origin);
  await settings.getByRole('button',{name:'Settings',exact:true}).click();
  const toggle=settings.getByLabel('Enable website hover actions');
  await toggle.click();
  await settings.waitForFunction(()=>Array.from(document.querySelectorAll('label')).some(l=>l.textContent?.includes('Enable website hover actions')&&!l.querySelector('input')?.checked));
  await toggle.click();
  await settings.waitForFunction(()=>Array.from(document.querySelectorAll('label')).some(l=>l.textContent?.includes('Enable website hover actions')&&l.querySelector('input')?.checked));
  await hoverTest(origin);assert.deepEqual(requestedFiles,[]);
  const imagePage=await context.newPage();await imagePage.goto(origin);
  const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aL1cAAAAASUVORK5CYII=';
  await imagePage.evaluate(data=>{
    const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
    const image=document.createElement('img');image.id='blob-image';image.width=120;image.height=120;
    image.src=URL.createObjectURL(new Blob([bytes],{type:'image/png'}));document.body.append(image);
  },png);
  await imagePage.locator('#blob-image').hover();
  await imagePage.getByRole('button',{name:'ZipDrop actions'}).click();
  await imagePage.getByRole('button',{name:'Convert with ZipDrop'}).click();
  const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
  let bytes;
  for(let i=0;i<50&&!bytes;i++){
    bytes=await worker.evaluate(async()=>{
      const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('zipdrop-extension',1);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
      const keys=await new Promise(resolve=>{const r=db.transaction('items').objectStore('items').getAllKeys();r.onsuccess=()=>resolve(r.result);});
      const key=keys.find(k=>typeof k==='string'&&k.startsWith('import:'));
      if(!key){db.close();return undefined;}
      const temp=await new Promise(resolve=>{const r=db.transaction('items').objectStore('items').get(key);r.onsuccess=()=>resolve(r.result);});db.close();
      const dir=await (await navigator.storage.getDirectory()).getDirectoryHandle('zipdrop-extension-imports');
      const file=await (await dir.getFileHandle(temp)).getFile();
      return Array.from(new Uint8Array(await file.arrayBuffer()));
    });
    if(!bytes)await new Promise(r=>setTimeout(r,200));
  }
  assert.deepEqual(Buffer.from(bytes||[]),Buffer.from(png,'base64'));
  await imagePage.close();
  console.log('Unpacked Chromium: onboarding with pre-granted access, restart, new tabs, refresh, dynamic hover and settings toggle passed. No files fetched on hover. Native permission prompts require manual verification.');
}finally{await context?.close();server.close();await rm(profile,{recursive:true,force:true});}
