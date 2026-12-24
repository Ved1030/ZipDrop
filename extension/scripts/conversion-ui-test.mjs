import { acceptForTests } from './accept-for-tests.mjs';
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import assert from 'node:assert/strict';

await mkdir('.browser-cache',{recursive:true});
const profile=await mkdtemp(join(resolve('.browser-cache'),'conversion-'));
const downloads=join(profile,'downloads');
await mkdir(join(profile,'Default'),{recursive:true});
await mkdir(downloads);
await writeFile(join(profile,'Default','Preferences'),JSON.stringify({download:{default_directory:downloads,prompt_for_download:false}}));
let context;
const requests=[];
const server=createServer(async(req,res)=>{
  const chunks=[];
  for await(const chunk of req)chunks.push(chunk);
  const body=Buffer.concat(chunks);
  requests.push({url:req.url,body});
  if(req.url==='/api/receive/AB12'){
    res.setHeader('Content-Type','application/json');
    res.end(JSON.stringify({type:'files',files:[{file_name:'received.pdf',file_size:5,file_url:'/download/AB12/0'}]}));
  }else if(req.url==='/convert/pdf-to-text'){
    res.setHeader('Content-Type','text/plain');res.setHeader('Content-Disposition','attachment; filename="converted.txt"');res.end('Actual mock conversion output');
  }else if(req.url==='/convert/pdf-to-word'){
    res.setHeader('Content-Type','application/vnd.openxmlformats-officedocument.wordprocessingml.document');res.end('Mock Word output');
  }else{res.statusCode=404;res.end();}
});
try{
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(18765,'127.0.0.1',resolve);});
  const extension=resolve('.output/chrome-mv3');
  context=await chromium.launchPersistentContext(profile,{channel:'chromium',headless:true,
    ignoreDefaultArgs:['--disable-extensions'],args:[`--disable-extensions-except=${extension}`,`--load-extension=${extension}`,'--host-resolver-rules=MAP api.getzipdrop.com 127.0.0.1']});
  const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
  await acceptForTests(context,worker);
  const base=worker.url().split('/background.js')[0];
  const page=await context.newPage();
  const cdp=await context.newCDPSession(page);
  await cdp.send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:downloads,eventsEnabled:true});
  for(const [path,width] of [['popup.html',350],['sidepanel.html',500]]){
    await page.setViewportSize({width,height:850});await page.goto(base+'/'+path);
    await page.getByRole('button',{name:'Receive',exact:true}).first().click();
    const submit=page.getByRole('button',{name:'Receive',exact:true}).last();
    assert.equal(await submit.isDisabled(),true);
    await page.getByLabel('Code character 1').pressSequentially('a');
    assert.equal(await page.getByLabel('Code character 2').evaluate(el=>el===document.activeElement),true);
    await page.getByLabel('Code character 2').press('Backspace');
    assert.equal(await page.getByLabel('Code character 1').evaluate(el=>el===document.activeElement),true);
    await page.getByLabel('Code character 1').evaluate(el=>{
      const data=new DataTransfer();data.setData('text','ab12');
      el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}));
    });
    assert.equal(await submit.isEnabled(),true);
    await page.getByLabel('Code character 4').press('Enter');
    await page.getByText('received.pdf',{exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  }
  await page.goto(base+'/popup.html');
  await page.getByRole('button',{name:'Convert',exact:true}).click();
  await page.locator('input[type=file]:not([webkitdirectory])').setInputFiles({name:'image.png',mimeType:'image/png',buffer:Buffer.from('png')});
  assert.equal(await page.locator('.orbit-target').count(),3);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.goto(base+'/sidepanel.html');
  await page.setViewportSize({width:500,height:850});
  await page.getByRole('button',{name:'Convert',exact:true}).click();
  await page.locator('input[type=file]:not([webkitdirectory])').setInputFiles({name:'example.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-test')});
  assert.equal(await page.locator('.orbit-target').count(),8);
  await page.screenshot({path:'.browser-cache/conversion-ui.png',fullPage:true});
  await page.getByRole('button',{name:'DOCX',exact:true}).click();
  await page.getByLabel('Conversion mode').selectOption('visual-fidelity');
  await page.locator('.orbit-input').dragTo(page.getByRole('button',{name:'TXT',exact:true}));
  await page.getByText('converted.txt',{exact:true}).waitFor({timeout:20000});
  const request=requests.find(r=>r.url==='/convert/pdf-to-text');
  assert.ok(request?.body.includes(Buffer.from('%PDF-test')));
  assert.equal(requests.filter(r=>r.url==='/convert/pdf-to-text').length,1);
  await page.getByRole('button',{name:'Download',exact:true}).click();
  let item;
  for(let i=0;i<50;i++){
    item=(await worker.evaluate(()=>chrome.downloads.search({}))).find(d=>d.byExtensionName==='ZipDrop'&&d.mime==='text/plain'&&d.state==='complete');
    if(item)break;
    await new Promise(resolve=>setTimeout(resolve,200));
  }
  if(!item)console.error('Download diagnostics:',await worker.evaluate(()=>chrome.downloads.search({})),await page.locator('body').innerText());
  assert.ok(item,'Chrome download must complete');
  assert.ok(resolve(item.filename).startsWith(resolve(downloads)),'Download must stay inside the test profile');
  assert.equal(await readFile(item.filename,'utf8'),'Actual mock conversion output');
  await page.getByRole('button',{name:'DOCX',exact:true}).click();
  await page.getByLabel('Conversion mode').selectOption('visual-fidelity');
  await page.getByRole('button',{name:'Convert',exact:true}).last().click();
  await page.getByText('example.docx',{exact:true}).waitFor({timeout:20000});
  assert.ok(requests.find(r=>r.url==='/convert/pdf-to-word')?.body.includes(Buffer.from('visual-fidelity')));
  console.log('Chrome receive, paste, keyboard, radial selection, drag conversion and downloaded mock output passed.');
}finally{
  await context?.close();server.close();await rm(profile,{recursive:true,force:true});
}
