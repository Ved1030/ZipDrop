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
  return chromium.launchPersistentContext(browserProfile,{executablePath:process.env.CHROME_PATH,headless:true,
    ignoreDefaultArgs:['--disable-extensions'],args:[`--disable-extensions-except=${extension}`,`--load-extension=${extension}`]});
}
async function extensionPage(){
  const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker',{timeout:15000});
  const u=new URL(worker.url()), page=await context.newPage();
  await page.goto(`${u.protocol}//${u.host}/sidepanel.html`);return page;
}
async function hoverTest(origin){
  const page=await context.newPage();await page.goto(origin);
  await page.getByText('Sample PDF').hover({force:true});await page.getByRole('button',{name:'ZipDrop ▾'}).waitFor({timeout:8000});
  await page.getByRole('button',{name:'ZipDrop ▾'}).click();
  assert.equal(await page.getByRole('button',{name:'Convert with ZipDrop'}).count(),1);
  await page.getByRole('button',{name:'Add',exact:true}).click();await page.getByText('Dynamic image').hover({force:true});
  await page.getByRole('button',{name:'ZipDrop ▾'}).waitFor();await page.reload();
  await page.getByText('Sample PDF').hover({force:true});await page.getByRole('button',{name:'ZipDrop ▾'}).waitFor();await page.close();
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
  await settings.getByLabel('Enable website hover actions').uncheck();
  await settings.getByLabel('Enable website hover actions').check();
  await hoverTest(origin);assert.deepEqual(requestedFiles,[]);
  console.log('Unpacked Chromium: onboarding with pre-granted access, restart, new tabs, refresh, dynamic hover and settings toggle passed. No files fetched on hover. Native permission prompts require manual verification.');
}finally{await context?.close();server.close();await rm(profile,{recursive:true,force:true});}
