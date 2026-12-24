import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';
import {acceptForTests} from './accept-for-tests.mjs';

const root=await mkdtemp(join(tmpdir(),'zipdrop-browser-download-'));
const hits=new Map(), data=Buffer.from('ZipDrop synthetic download fixture');
const server=createServer((req,res)=>{
  const path=new URL(req.url,'http://127.0.0.1').pathname;
  const n=(hits.get(path)||0)+1;hits.set(path,n);
  if(path==='/download/AB12/0'&&n<=2){
    res.writeHead(503,{'Content-Type':'application/json','Retry-After':'1'});
    res.end(JSON.stringify({code:'DOWNLOAD_CONCURRENCY_LIMIT'}));return;
  }
  if(path==='/missing'){res.writeHead(404);res.end();return;}
  if(path==='/'){res.setHeader('Content-Type','text/html');res.end('<a href="/native" download="fixture.bin">Download</a>');return;}
  if(path==='/native'&&n<=2){res.writeHead(503,{'Retry-After':'1'});res.end();return;}
  res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Length':data.length,'Content-Disposition':'attachment; filename="fixture.bin"'});res.end(data);
});
let context;
try{
  await new Promise((r,j)=>{server.once('error',j);server.listen(18765,'127.0.0.1',r);});
  const extension=resolve('.output/chrome-mv3');
  context=await chromium.launchPersistentContext(join(root,'profile'),{
    executablePath:process.env.CHROME_PATH,headless:true,acceptDownloads:true,downloadsPath:root,
    ignoreDefaultArgs:['--disable-extensions'],args:[`--disable-extensions-except=${extension}`,`--load-extension=${extension}`],
  });
  const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker',{timeout:15000});
  await acceptForTests(context,worker);
  const page=await context.newPage(), base=new URL(worker.url());
  await page.goto(base.protocol+'//'+base.host+'/sidepanel.html');
  const native=await worker.evaluate(async()=>{
    const id=await chrome.downloads.download({url:'http://127.0.0.1:18765/native',filename:'native.bin',saveAs:false});
    return id;
  });
  async function state(id){
    for(let i=0;i<150;i++){
      const item=await worker.evaluate(async id=>(await chrome.downloads.search({id}))[0],id);
      if(item?.state==='interrupted'||item?.state==='complete')return item;
      await new Promise(r=>setTimeout(r,100));
    }
    throw new Error('Download did not settle');
  }
  const failed=await state(native);
  assert.equal(failed.state,'interrupted');assert.equal(failed.bytesReceived,0);
  console.log('Native extension download on 503:',failed.error,'bytes:',failed.bytesReceived);
  const missing=await worker.evaluate(async()=>chrome.downloads.download({url:'http://127.0.0.1:18765/missing',saveAs:false}));
  console.log('Native extension download on 404:',(await state(missing)).error);
  // Exercise the actual extension message and retry workflow.
  const result=await page.evaluate(async()=>chrome.runtime.sendMessage({
    type:'start-shared-download',url:'http://127.0.0.1:18765/download/AB12/0',filename:'fixture.bin',
  }));
  assert.equal(result.ok,true);
  let completed;
  for(let i=0;i<500;i++){
    completed=await worker.evaluate(async()=>(await chrome.downloads.search({})).find(d=>d.url.endsWith('/download/AB12/0')&&d.state==='complete'));
    if(completed)break;
    await new Promise(r=>setTimeout(r,100));
  }
  assert.ok(completed,'Retried download should complete');
  assert.deepEqual(await readFile(completed.filename),data);
  assert.equal(hits.get('/download/AB12/0'),3);
  const tab=await context.newPage();await tab.goto('http://127.0.0.1:18765/');
  await tab.getByRole('link',{name:'Download'}).click();
  await new Promise(r=>setTimeout(r,2200));
  assert.equal(hits.get('/native'),2); // native browser navigation makes one additional attempt
  console.log('Extension bounded retry completed with matching bytes; native browser request count:',hits.get('/native'));
}finally{await context?.close();server.close();await rm(root,{recursive:true,force:true});}
