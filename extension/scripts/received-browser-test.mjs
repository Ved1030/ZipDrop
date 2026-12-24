import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { acceptForTests } from './accept-for-tests.mjs';

const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');
const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 300] >>'];
let pdf='%PDF-1.4\n';const offsets=[0];
objects.forEach((object,i)=>{offsets.push(Buffer.byteLength(pdf));pdf+=(i+1)+' 0 obj\n'+object+'\nendobj\n';});
const xref=Buffer.byteLength(pdf);
pdf+='xref\n0 4\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF';
const fixtures=[
  ['picture.png','image/png',png],
  ['report.pdf','application/pdf',Buffer.from(pdf)],
  ['document.docx','application/vnd.openxmlformats-officedocument.wordprocessingml.document',Buffer.from('document fixture')],
  ['notes.txt','text/plain',Buffer.from('<script>window.__unsafe=true</script>\nHello')],
  ['archive.zip','application/zip',Buffer.from('zip fixture')],
];
const files=fixtures.map(([file_name,mime_type,bytes],i)=>({file_name,mime_type,file_size:bytes.length,file_url:'/download/AB12/'+i}));
const sessions=new Map();let sequence=0,reads=0,forwards=[];
const hash=b=>createHash('sha256').update(b).digest('hex');
const server=createServer(async(req,res)=>{
  const path=new URL(req.url,'http://127.0.0.1').pathname;
  const json=data=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(data));};
  const download=/^\/download\/AB12\/(\d+)$/.exec(path);
  if(download){const f=fixtures[Number(download[1])];if(!f){res.statusCode=404;return res.end();}reads++;res.setHeader('Content-Type',f[1]);res.setHeader('Content-Length',f[2].length);res.end(f[2]);return;}
  if(path==='/api/receive/AB12')return json({type:'files',files});
  const chunks=[];for await(const chunk of req)chunks.push(chunk);const body=Buffer.concat(chunks);
  if(path==='/api/upload-session'&&req.method==='POST'){
    const data=JSON.parse(body);const id=String(++sequence);sessions.set(id,{file:data.files[0],parts:[]});
    return json({sessionId:id,uploadToken:'test'});
  }
  const chunk=/^\/api\/upload-standard-chunk\/(\d+)\/0\/(\d+)$/.exec(path);
  if(chunk){sessions.get(chunk[1]).parts[Number(chunk[2])]=body;return json({ok:true});}
  const final=/^\/api\/upload-finalize\/(\d+)$/.exec(path);
  if(final){const s=sessions.get(final[1]);forwards.push({name:s.file.fileName,hash:hash(Buffer.concat(s.parts))});
    return json({code:'CD34',files:[{file_name:s.file.fileName,file_size:s.file.fileSize,file_url:'/download/CD34/0'}]});}
  if(path.startsWith('/api/upload-session/')&&req.method==='DELETE')return json({ok:true});
  res.statusCode=404;json({error:'Not found'});
});
const profile=await mkdtemp(join(tmpdir(),'zipdrop-received-'));let context;
try{
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(18765,'127.0.0.1',resolve);});
  const extension=resolve('.output/chrome-mv3');
  context=await chromium.launchPersistentContext(profile,{executablePath:process.env.CHROME_PATH,headless:true,
    ignoreDefaultArgs:['--disable-extensions'],args:[`--disable-extensions-except=${extension}`,`--load-extension=${extension}`]});
  await context.route('https://www.getzipdrop.com/**',route=>route.fulfill({contentType:'text/html',body:'Editor handoff verified'}));
  const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker',{timeout:15000});
  await worker.evaluate(()=>{
    const original=chrome.downloads.download.bind(chrome.downloads);
    chrome.downloads.download=(options,...args)=>{globalThis.testDownloadOptions=options;return original(options,...args);};
  });
  await acceptForTests(context,worker);
  const u=new URL(worker.url()),base=u.protocol+'//'+u.host;
  const page=await context.newPage();
  const browserErrors=[];page.on('console',message=>{if(message.type()==='error')browserErrors.push(message.text());});
  const cdp=await context.newCDPSession(page);
  await cdp.send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:profile});
  for(const route of ['popup.html','sidepanel.html']){
    await page.goto(base+'/'+route);
    await page.getByRole('navigation').getByRole('button',{name:'Receive'}).click();
    for(const [i,c] of [...'AB12'].entries())await page.getByLabel('Code character '+(i+1)).fill(c);
    await page.getByRole('button',{name:'Receive',exact:true}).last().click();
    const cards=page.locator('.received-file-card');await cards.last().waitFor();assert.equal(await cards.count(),5);
    const before=reads;
    assert.equal(await cards.nth(4).getByRole('button',{name:'Preview'}).count(),0);
    assert.equal(await cards.nth(4).getByRole('button',{name:/Edit/}).count(),0);
    for(const [i,kind] of ['image','pdf','document','text','other'].entries())assert.equal(await cards.nth(i).getAttribute('data-kind'),kind);
    assert.equal(reads,before,'Displaying cards must not fetch file contents');
    for(const [i,label,path,type] of [[0,'Edit Image','/image-tools/editor',null],[1,'Edit PDF','/editor','pdf'],[2,'Edit Document','/editor','word']]){
      const opened=context.waitForEvent('page');
      await cards.nth(i).getByRole('button',{name:label}).click();
      const tab=await opened;await tab.waitForURL(url=>url.hostname==='www.getzipdrop.com');
      const url=new URL(tab.url());assert.equal(url.pathname,path);assert.equal(url.searchParams.get('filename'),files[i].file_name);
      assert.equal(url.searchParams.get('fileUrl'),'http://127.0.0.1:18765'+files[i].file_url);
      if(type)assert.equal(url.searchParams.get('type'),type);
      await tab.close();
    }
    await cards.nth(0).getByRole('button',{name:'Preview'}).click();
    await cards.nth(0).locator('img').waitFor();
    await page.waitForFunction(()=>{const img=document.querySelector('.received-preview img');return img?.complete&&img.naturalWidth>0;});
    await cards.nth(0).getByRole('button',{name:'Preview'}).click();
    await cards.nth(1).getByRole('button',{name:'Preview'}).click();
    await cards.nth(1).locator('iframe').waitFor();
    assert.match(await cards.nth(1).locator('iframe').getAttribute('src'),/^blob:/);
    await page.waitForTimeout(700);
    if(process.env.RECEIVED_SCREENSHOT)await cards.nth(1).screenshot({path:process.env.RECEIVED_SCREENSHOT});
    assert.deepEqual(browserErrors.filter(message=>/refused to (frame|load)|content security policy/i.test(message)),[]);
    await cards.nth(1).getByRole('button',{name:'Preview'}).click();
    await cards.nth(3).getByRole('button',{name:'Preview'}).click();
    await cards.nth(3).locator('pre').waitFor();
    assert.match(await cards.nth(3).locator('pre').innerText(),/<script>/);
    assert.equal(await page.evaluate(()=>Boolean(window.__unsafe)),false);
    await cards.nth(3).getByRole('button',{name:'Preview'}).click();
    await cards.nth(0).getByRole('button',{name:'Forward'}).click();
    await cards.nth(0).getByText('CD34',{exact:true}).waitFor();
    assert.deepEqual(forwards.at(-1),{name:files[0].file_name,hash:hash(png)});
    const downloadsBefore=await page.evaluate(()=>chrome.downloads.search({}));
    await cards.nth(0).getByRole('button',{name:'Download'}).click();
    const previousIds=new Set(downloadsBefore.map(d=>d.id));let download;
    for(let i=0;i<200;i++){
      const items=await page.evaluate(()=>chrome.downloads.search({}));
      download=items.find(d=>!previousIds.has(d.id));
      if(download&&download.state!=='in_progress')break;
      await new Promise(r=>setTimeout(r,100));
    }
    assert.ok(download,'A native download should start');
    assert.equal(download.state,'complete',JSON.stringify({state:download.state,error:download.error}));
    // Playwright controls the on-disk name; verify the native API's requested
    // filename separately and compare the actual downloaded bytes.
    assert.deepEqual(await worker.evaluate(()=>({filename:globalThis.testDownloadOptions.filename,saveAs:globalThis.testDownloadOptions.saveAs})),{filename:'picture.png',saveAs:false});
    assert.equal(hash(await readFile(download.filename)),hash(png));
    assert.equal(download.url,'http://127.0.0.1:18765/download/AB12/0');
  }
  console.log('Unpacked Chromium, popup and side panel: editor handoffs, image/PDF/text previews, forward SHA-256, native downloads and unsupported actions passed against local mock API.');
}finally{await context?.close();server.close();await rm(profile,{recursive:true,force:true});}
