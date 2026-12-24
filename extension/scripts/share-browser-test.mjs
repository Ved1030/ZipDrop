import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { acceptForTests } from './accept-for-tests.mjs';

const profile=await mkdtemp(join(resolve('.browser-cache'),'share-'));
const sessions=new Map();let sequence=0,received=[],delay=false,aborted=0,chunkStarted=false;
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const server=createServer(async(req,res)=>{
  const path=new URL(req.url,'http://127.0.0.1').pathname;
  const chunks=[];for await(const chunk of req)chunks.push(chunk);
  const bytes=Buffer.concat(chunks);
  const json=data=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(data));};
  if(path==='/api/upload'&&req.method==='POST'){
    const form=await new Response(bytes,{headers:{'Content-Type':req.headers['content-type']}}).formData();
    received=await Promise.all(form.getAll('files').map(async(f,i)=>({file_name:f.name,file_size:f.size,file_url:`/download/AB12/${i}`,hash:hash(Buffer.from(await f.arrayBuffer()))})));
    return json({code:'AB12',files:received});
  }
  if(path==='/api/upload-session'&&req.method==='POST'){
    const data=JSON.parse(bytes);const id=String(++sequence);
    sessions.set(id,{files:data.files,parts:data.files.map(()=>[])});
    return json({sessionId:id,uploadToken:'test',files:data.files.map((f,index)=>({index,chunkCount:f.chunkCount}))});
  }
  const chunk=/^\/api\/upload-standard-chunk\/(\d+)\/(\d+)\/(\d+)$/.exec(path);
  if(chunk){chunkStarted=true;if(delay)await new Promise(r=>setTimeout(r,1500));
    sessions.get(chunk[1])?.parts[Number(chunk[2])]?.push(bytes);return json({success:true});}
  const finalize=/^\/api\/upload-finalize\/(\d+)$/.exec(path);
  if(finalize){const s=sessions.get(finalize[1]);received=s.files.map((f,i)=>({file_name:f.fileName,file_size:f.fileSize,file_url:`/download/AB12/${i}`,hash:hash(Buffer.concat(s.parts[i]))}));
    return json({code:'AB12',files:received});}
  if(path.startsWith('/api/upload-session/')&&req.method==='DELETE'){aborted++;return json({ok:true});}
  if(path==='/api/receive/AB12')return json({type:'files',files:received});
  res.statusCode=404;json({error:'Not found'});
});
let context;
try{
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(18765,'127.0.0.1',resolve);});
  const extension=resolve('.output/chrome-mv3');
  context=await chromium.launchPersistentContext(profile,{executablePath:process.env.CHROME_PATH,headless:true,ignoreDefaultArgs:['--disable-extensions'],args:[`--disable-extensions-except=${extension}`,`--load-extension=${extension}`]});
  const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker',{timeout:15000});
  await acceptForTests(context,worker);
  const url=new URL(worker.url()),base=url.protocol+'//'+url.host;
  const page=await context.newPage();
  const files=[{name:'first.pdf',mimeType:'application/pdf',buffer:Buffer.from('first')},{name:'second.txt',mimeType:'text/plain',buffer:Buffer.from('second')}];
  for(const route of ['popup.html','sidepanel.html']){
    await page.goto(base+'/'+route);
    await page.locator('input[type=file]:not([webkitdirectory])').setInputFiles(files);
    await page.getByText('2 files selected').waitFor();
    await page.getByRole('button',{name:'Remove first.pdf'}).click();
    await page.locator('input[type=file]:not([webkitdirectory])').setInputFiles(files[0]);
    await page.getByText('2 files selected').waitFor();
    await page.getByRole('button',{name:'Upload & Share'}).click();
    await page.getByText('AB12',{exact:true}).waitFor({timeout:20000});
    assert.deepEqual(received.map(f=>f.hash),[hash(files[1].buffer),hash(files[0].buffer)]);
    await page.getByRole('navigation').getByRole('button',{name:'Receive'}).click();
    for(const [i,c] of [...'AB12'].entries())await page.getByLabel('Code character '+(i+1)).fill(c);
    await page.getByRole('button',{name:'Receive',exact:true}).last().click();
    await page.getByText('Received files').waitFor();
    assert.equal(await page.getByText('first.pdf',{exact:true}).count(),1);
    assert.equal(await page.getByText('second.txt',{exact:true}).count(),1);
  }
  await page.getByRole('navigation').getByRole('button',{name:'Share'}).click();
  await page.evaluate(()=>{const data=new DataTransfer();data.items.add(new File(['drop1'],'drop1.txt'));data.items.add(new File(['drop2'],'drop2.txt'));document.querySelector('section').dispatchEvent(new DragEvent('drop',{bubbles:true,dataTransfer:data}));});
  await page.getByText('2 files selected').waitFor();
  await page.getByRole('button',{name:'Clear All'}).click();
  await page.locator('input[type=file]:not([webkitdirectory])').setInputFiles(files[0]);
  await page.getByRole('button',{name:'Upload & Share'}).click();
  await page.getByText('AB12',{exact:true}).waitFor({timeout:20000});
  assert.equal(received[0].hash,hash(files[0].buffer));
  await page.getByRole('button',{name:'Reset',exact:true}).click();
  await page.locator('input[type=file]:not([webkitdirectory])').setInputFiles(files);
  delay=true;chunkStarted=false;await page.getByRole('button',{name:'Upload & Share'}).click();
  await page.getByRole('button',{name:'Cancel',exact:true}).waitFor();
  for(let i=0;i<100&&!chunkStarted;i++)await new Promise(r=>setTimeout(r,50));
  await page.getByRole('button',{name:'Cancel',exact:true}).click();
  for(let i=0;i<100&&!aborted;i++)await new Promise(r=>setTimeout(r,50));
  assert.ok(aborted>0);console.log('Unpacked Chromium with local mock API: multi-select, add/remove, drop, clear, one-code upload/receive, SHA-256 and cancellation passed.');
}finally{await context?.close();server.close();await rm(profile,{recursive:true,force:true});}
