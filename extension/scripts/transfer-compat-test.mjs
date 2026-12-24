// Requires a ZIPDROP_TEST_BUILD=1 extension build. Uses only an isolated
// localhost backend, synthetic data and a disposable browser profile.
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {mkdtemp,rm,readFile,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {randomBytes,createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {acceptForTests} from './accept-for-tests.mjs';
const root=await mkdtemp(join(tmpdir(),'zipdrop-compat-')), base='http://127.0.0.1:18765';
const largeBytes=Number(process.env.ZIPDROP_LARGE_BYTES||96*1024*1024);
assert.ok(Number.isSafeInteger(largeBytes)&&largeBytes>0&&largeBytes<=1000000000);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const sha=b=>createHash('sha256').update(b).digest('hex');
let output='',context,frontend;
const child=spawn(process.execPath,['server.js'],{cwd:resolve('../backend'),windowsHide:true,env:{
  ...process.env,NODE_ENV:'test',DOTENV_CONFIG_PATH:join(root,'no-env'),PORT:'18765',
  REQUIRE_DURABLE_STORE:'false',MONGO_URI:'invalid',ENABLE_TEST_ENDPOINTS:'true',STORAGE_ROOT:join(root,'storage'),
  ENCRYPTION_MASTER_KEY:randomBytes(32).toString('base64'),MIN_FREE_DISK_BYTES:'0',STORAGE_QUOTA:String(Math.max(500000000,largeBytes*3)),
},stdio:['ignore','pipe','pipe']});
child.stdout.on('data',d=>output=(output+d).slice(-8000));
child.stderr.on('data',d=>output=(output+d).slice(-8000));
async function json(path,options){
  const response=await fetch(base+path,options);
  const body=await response.json();assert.ok(response.ok,JSON.stringify(body));return body;
}
try{
  let ready=false;
  for(let i=0;i<150;i++){try{if((await fetch(base+'/health')).ok){ready=true;break;}}catch{}await sleep(100);}
  assert.ok(ready,'Backend startup failed: '+output);
  const extension=resolve('.output/chrome-mv3');
  context=await chromium.launchPersistentContext(join(root,'profile'),{
    executablePath:process.env.CHROME_PATH,headless:true,acceptDownloads:true,downloadsPath:root,
    ignoreDefaultArgs:['--disable-extensions'],args:[`--disable-extensions-except=${extension}`,`--load-extension=${extension}`],
  });
  const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker',{timeout:15000});
  await acceptForTests(context,worker);
  const url=new URL(worker.url()), page=await context.newPage();
  await page.goto(url.protocol+'//'+url.host+'/sidepanel.html');
  const bytes=Buffer.from('Cross-client synthetic file');
  await page.locator('input[type=file]:not([webkitdirectory])').setInputFiles({name:'extension.txt',mimeType:'text/plain',buffer:bytes});
  await page.getByRole('button',{name:'Share',exact:true}).last().click();
  const code=await page.locator('.code').innerText({timeout:20000});
  const received=await json('/api/receive/'+code);
  const download=await fetch(base+received.files[0].file_url);
  assert.equal(sha(Buffer.from(await download.arrayBuffer())),sha(bytes));
  const form=new FormData();form.append('files',new Blob([bytes],{type:'text/plain'}),'website.txt');
  const website=await json('/api/upload',{method:'POST',body:form});
  await page.getByRole('button',{name:'Receive',exact:true}).first().click();
  for(let i=0;i<4;i++)await page.getByLabel('Code character '+(i+1)).fill(website.code[i]);
  await page.getByRole('button',{name:'Receive',exact:true}).last().click();
  await page.getByText('website.txt',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Save as'}).click();
  let saved;
  for(let i=0;i<200;i++){
    saved=await worker.evaluate(async code=>(await chrome.downloads.search({})).find(d=>d.url.includes('/download/'+code+'/0')&&d.state==='complete'),website.code);
    if(saved)break;await sleep(100);
  }
  if(!saved)console.log('Local download states:',await worker.evaluate(async()=>(await chrome.downloads.search({})).map(({state,error,bytesReceived,filename})=>({state,error,bytesReceived,filename}))));
  assert.ok(saved,'Extension download did not complete');assert.equal(sha(await readFile(saved.filename)),sha(bytes));
  if(process.env.ZIPDROP_WEBSITE_UI_TEST==='1'){
    frontend=spawn(process.execPath,[resolve('../frontend/node_modules/next/dist/bin/next'),'start','-p','18766','-H','127.0.0.1'],
      {cwd:resolve('../frontend'),windowsHide:true,stdio:'ignore'});
    const web='http://127.0.0.1:18766';
    let started=false;
    for(let i=0;i<150;i++){try{if((await fetch(web)).ok){started=true;break;}}catch{}await sleep(200);}
    assert.ok(started,'Isolated website did not start');
    await context.route('**/*',async route=>{
      const u=new URL(route.request().url());
      if(u.origin===web||u.origin===base||u.protocol==='chrome-extension:')return route.continue();
      if(u.hostname==='api.getzipdrop.com'||(u.hostname==='localhost'&&u.port==='5000')){
        const response=await route.fetch({url:base+u.pathname+u.search});
        return route.fulfill({response});
      }
      return route.abort();
    });
    const site=await context.newPage();await site.goto(web);
    await site.locator('input[type=file]:not([webkitdirectory])').first().setInputFiles({name:'site-ui.txt',mimeType:'text/plain',buffer:bytes});
    await site.getByRole('button',{name:/Upload & Share/}).click();
    await site.locator('[aria-label="Share code"]').waitFor({timeout:20000});
    const siteCode=(await site.locator('[aria-label="Share code"]').innerText()).replace(/\s/g,'');
    assert.match(siteCode,/^[A-Z0-9]{4}$/);
    const siteRecord=await json('/api/receive/'+siteCode);
    assert.equal(sha(Buffer.from(await (await fetch(base+siteRecord.files[0].file_url)).arrayBuffer())),sha(bytes));
    await page.getByRole('button',{name:'Receive',exact:true}).first().click();
    for(let i=0;i<4;i++)await page.getByLabel('Code character '+(i+1)).fill(siteCode[i]);
    await page.getByRole('button',{name:'Receive',exact:true}).last().click();
    await page.getByText('site-ui.txt',{exact:true}).waitFor();
    for(let i=0;i<4;i++)await site.getByLabel('Share code character '+(i+1)+' of 4').fill(code[i]);
    await site.getByRole('button',{name:'Receive',exact:true}).click();
    await site.getByText('extension.txt',{exact:true}).waitFor({timeout:20000});
    await json('/test/delete-share/'+siteCode,{method:'POST'});
    console.log('Actual website and extension UI exchanged share codes.');
  }
  // Exercise native browser download using the same server-stored share.
  const native=await context.newPage();await native.goto(base+'/health');
  const event=native.waitForEvent('download');
  await native.evaluate(path=>{const a=document.createElement('a');a.href=path;a.download='website.txt';document.body.append(a);a.click();},received.files[0].file_url);
  const nativeFile=await event;assert.equal(sha(await readFile(await nativeFile.path())),sha(bytes));
  // Upload and verify a server-encrypted file using the standard chunk API.
  const chunk=randomBytes(4*1024*1024), count=Math.ceil(largeBytes/chunk.length), hash=createHash('sha256');
  const session=await json('/api/upload-session',{method:'POST',headers:{'Content-Type':'application/x-zipdrop-standard-session+json'},
    body:JSON.stringify({transport:'standard',files:[{fileName:'large.bin',fileSize:largeBytes,mimeType:'application/octet-stream',chunkSize:chunk.length,chunkCount:count}]})});
  for(let i=0;i<count;i++){
    const part=chunk.subarray(0,Math.min(chunk.length,largeBytes-i*chunk.length));
    hash.update(part);
    await json('/api/upload-standard-chunk/'+session.sessionId+'/0/'+i,{method:'POST',headers:{'Content-Type':'application/octet-stream','X-Upload-Token':session.uploadToken},body:part});
  }
  const large=await json('/api/upload-finalize/'+session.sessionId,{method:'POST',headers:{'Content-Type':'application/json','X-Upload-Token':session.uploadToken},body:'{"transport":"standard"}'});
  const response=await fetch(base+large.files[0].file_url);assert.equal(response.status,200);
  const resultHash=createHash('sha256');let size=0;
  for await(const part of response.body){resultHash.update(part);size+=part.length;}
  assert.equal(size,largeBytes);assert.equal(resultHash.digest('hex'),hash.digest('hex'));
  for(const shareCode of [code,website.code,large.code]){
    await json('/test/delete-share/'+shareCode,{method:'POST'});
    assert.equal((await fetch(base+'/download/'+shareCode+'/0')).status,404);
  }
  const health=await json('/health/concurrency');
  assert.equal(health.downloads.active,0);assert.equal(health.downloads.queued,0);
  console.log('Cross-client browser/extension shares, native download, encrypted SHA-256 for '+size+' bytes, deletion and idle slots passed.');
  console.log('Temporary files remaining:',(await readdir(join(root,'storage','partial')).catch(()=>[])).length);
}finally{
  await context?.close();
  if(frontend){frontend.kill();await new Promise(r=>frontend.exitCode!==null?r():frontend.once('exit',r));}
  child.kill();
  await new Promise(r=>child.exitCode!==null?r():child.once('exit',r));
  await rm(root,{recursive:true,force:true});
}
