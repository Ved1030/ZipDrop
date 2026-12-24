import { acceptForTests } from './accept-for-tests.mjs';
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import assert from 'node:assert/strict';
import { twoPagePdf } from './attachment-fixtures.mjs';

await mkdir('.browser-cache',{recursive:true});
const profile=await mkdtemp(join(resolve('.browser-cache'),'context-flow-'));
const requests=[];
const server=createServer(async(req,res)=>{
  const chunks=[];for await(const chunk of req)chunks.push(chunk);
  requests.push(req.url);
  if(req.url==='/example.pdf'){
    res.setHeader('Content-Type','application/pdf');
    res.setHeader('Content-Disposition','attachment; filename="original.pdf"');res.end(twoPagePdf());
  }else if(req.url==='/download?id=1'){
    res.setHeader('Content-Type','text/html');res.end('<html>Sign in required</html>');
  }else if(req.url==='/api/upload'){
    res.setHeader('Content-Type','application/json');res.end(JSON.stringify({code:'AB12',files:[{file_name:'original.pdf',file_size:13,file_url:'/download/AB12/0'}]}));
  }else if(req.url==='/convert/pdf-to-text'){
    res.setHeader('Content-Type','text/plain');res.end('Local conversion fixture');
  }else if(req.url==='/compress/pdf'){
    res.setHeader('Content-Type','application/pdf');res.end('%PDF-1.4 compressed fixture');
  }else{res.statusCode=404;res.end();}
});
let context;
try{
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(18765,'127.0.0.1',resolve);});
  const extension=resolve('.output/chrome-mv3');
  context=await chromium.launchPersistentContext(profile,{executablePath:process.env.CHROME_PATH,headless:true,ignoreDefaultArgs:['--disable-extensions'],
    args:['--enable-unsafe-extension-debugging']});
  const cdp=await context.browser().newBrowserCDPSession();
  await cdp.send('Extensions.loadUnpacked',{path:extension});
  const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
  await acceptForTests(context,worker);
  const ids=['zipdrop','zipdrop-attachments'];
  const titles=['Share','Convert','Compress'];
  await worker.evaluate(async({ids,titles})=>{
    for(const id of ids){
      await chrome.contextMenus.update(id,{title:'ZipDrop'});
      for(const title of titles)await chrome.contextMenus.update(id+'-'+title.toLowerCase(),{title:title+' with ZipDrop'});
    }
  },{ids,titles});
  const base=worker.url().split('/background.js')[0];
  const page=await context.newPage();await page.goto(base+'/sidepanel.html');
  async function handoff(action,url){
    await page.evaluate(async({action,url})=>{
      const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('zipdrop-extension',1);r.onupgradeneeded=()=>r.result.createObjectStore('items');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
      await new Promise((resolve,reject)=>{
        const tx=db.transaction('items','readwrite');
        tx.objectStore('items').put({action,url,context:true,created:Date.now()},'pending');
        tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);
      });db.close();
    },{action,url});
  }
  for(const action of ['share','convert','compress']){
    await handoff(action,'http://127.0.0.1:18765/example.pdf');
    if(action==='convert')await page.locator('.orbit-input[title="original.pdf"]').waitFor({timeout:15000});
    else await page.getByText('original.pdf',{exact:true}).waitFor({timeout:15000});
    if(action==='convert'){
      await page.getByRole('button',{name:'TXT',exact:true}).click();
      await page.getByText('Conversion complete',{exact:true}).waitFor({timeout:15000});
    }else{
      await page.getByRole('button',{name:action==='share'?'Upload & Share':'Compress',exact:true}).last().click();
      try{await page.getByText('Complete',{exact:true}).waitFor({timeout:15000});}
      catch(error){console.error('Workflow diagnostic:',action,await page.locator('body').innerText(),requests);throw error;}
    }
    await page.getByRole('button',{name:action==='convert'?'Convert another file':'Reset',exact:true}).click();
  }
  await handoff('share','http://127.0.0.1:18765/download?id=1');
  await page.getByRole('alert').filter({hasText:'web page or sign-in'}).waitFor({timeout:15000});
  assert.ok(['/api/upload','/convert/pdf-to-text','/compress/pdf'].every(url=>requests.includes(url)));
  console.log('Chrome registered all menu IDs; simulated context handoffs, local share/conversion/compression and inaccessible-file fallback passed.');
}finally{
  await context?.close();server.close();await rm(profile,{recursive:true,force:true});
}
