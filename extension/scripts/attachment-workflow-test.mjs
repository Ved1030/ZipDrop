import { acceptForTests } from './accept-for-tests.mjs';
import { twoPagePdf, png, zip, docx } from './attachment-fixtures.mjs';
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import assert from 'node:assert/strict';

// Local authenticated fixture only. No requests to production or real Gmail.
const fixtures={
  pdf:{name:'Two pages.pdf',mime:'application/pdf',bytes:twoPagePdf()},
  docx:{name:'Document.docx',mime:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',bytes:docx},
  png:{name:'Original.png',mime:'image/png',bytes:png},
  zip:{name:'Archive.zip',mime:'application/zip',bytes:zip},
};
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
await mkdir('.browser-cache',{recursive:true});
const dir=await mkdtemp(join(resolve('.browser-cache'),'integrity-'));
const extension=join(dir,'extension');
const uploaded=new Map();
let uploadCount=0;
let context,thumb=Buffer.from('UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA','base64');
const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://127.0.0.1:18765');
  const key=url.searchParams.get('case')||'pdf';
  const fixture=fixtures[key==='cross'?'pdf':key]||fixtures.pdf;
  if(url.pathname==='/'){
    res.setHeader('Set-Cookie','fixture_session=authorized; HttpOnly; SameSite=Lax; Path=/');
    res.setHeader('Content-Type','text/html');
    const source=key==='cross'?'http://localhost:18765/file?case=pdf&amp;public=1':'http://127.0.0.1:18765/file?case='+key;
    const metadata=key==='missing'?'':' download_url="'+fixture.mime+':'+fixture.name+':'+source+'" data-file-size="'+fixture.bytes.length+'"';
    res.end('<div id="attachment"'+metadata+' style="margin:100px;padding:20px;width:350px">'+
      '<div><span><img id="thumbnail" width="160" height="100" src="/thumb.webp"></span></div>'+
      '<div><span>'+fixture.name+'</span></div></div>');
  }else if(url.pathname==='/thumb.webp'){
    res.setHeader('Content-Type','image/webp');res.end(thumb);
  }else if(url.pathname==='/file'){
    if(!url.searchParams.has('public')&&!req.headers.cookie?.includes('fixture_session=authorized')){res.writeHead(403);res.end();return;}
    if(key==='wrong'){res.setHeader('Content-Type','image/webp');res.end(thumb);return;}
    if(key==='html'){res.setHeader('Content-Type','text/html');res.end('<html>Sign in</html>');return;}
    res.setHeader('Content-Type',fixture.mime);
    res.setHeader('Content-Disposition','attachment; filename="'+fixture.name+'"');
    res.end(key==='truncated'?fixture.bytes.subarray(0,100):fixture.bytes);
  }else if(url.pathname==='/api/upload'){
    const chunks=[];for await(const chunk of req)chunks.push(chunk);
    const form=await new Response(Buffer.concat(chunks),{headers:{'content-type':req.headers['content-type']}}).formData();
    const file=form.get('files'),bytes=Buffer.from(await file.arrayBuffer());
    const original=Object.values(fixtures).find(f=>f.name===file.name);
    assert.ok(original,'Unexpected file: '+file.name);
    assert.equal(sha(bytes),sha(original.bytes),'Uploaded bytes differ');
    assert.equal(file.type,original.mime);
    uploaded.set(file.name,bytes);
    uploadCount++;
    res.setHeader('Content-Type','application/json');
    res.end(JSON.stringify({code:'AB12',files:[{file_name:file.name,file_size:file.size,file_url:'/download/AB12/0'}]}));
  }else if(url.pathname==='/api/receive/AB12'){
    res.setHeader('Content-Type','application/json');
    res.end(JSON.stringify({type:'files',files:[{file_name:fixtures.pdf.name,file_size:fixtures.pdf.bytes.length,file_url:'/download/AB12/0',mime_type:'application/pdf'}]}));
  }else if(url.pathname==='/download/AB12/0'){
    res.setHeader('Content-Type','application/pdf');res.end(uploaded.get(fixtures.pdf.name));
  }else{res.writeHead(404);res.end();}
});
try{
  await cp(resolve('.output/chrome-mv3'),extension,{recursive:true});
  const manifestPath=join(extension,'manifest.json'),manifest=JSON.parse(await readFile(manifestPath,'utf8'));
  assert.ok(manifest.host_permissions.includes('http://127.0.0.1/*'),'Use a ZIPDROP_TEST_BUILD=1 build.');
  manifest.host_permissions.push('http://*/*');
  await writeFile(manifestPath,JSON.stringify(manifest));
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(18765,'127.0.0.1',resolve);});
  context=await chromium.launchPersistentContext(join(dir,'profile'),{executablePath:process.env.CHROME_PATH,headless:true,
    ignoreDefaultArgs:['--disable-extensions'],args:['--enable-unsafe-extension-debugging']});
  const cdp=await context.browser().newBrowserCDPSession();
  await cdp.send('Extensions.loadUnpacked',{path:extension});
  const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
  await acceptForTests(context,worker);
  await worker.evaluate(()=>chrome.storage.local.set({hoverEnabled:true,hoverConfigured:true}));
  for(let i=0;i<100;i++){
    if(await worker.evaluate(async()=>Boolean((await chrome.storage.local.get('hoverActive')).hoverActive)))break;
    await new Promise(r=>setTimeout(r,100));
  }
  assert.equal(await worker.evaluate(async()=>Boolean((await chrome.storage.local.get('hoverActive')).hoverActive)),true);
  const page=await context.newPage();
  for(const key of ['pdf','docx','png','zip','cross','wrong','html','truncated','missing']){
    await page.goto('http://127.0.0.1:18765/?case='+key);
    const resolved=await worker.evaluate(async({key})=>{
      const tabs=await chrome.tabs.query({});
      const tab=tabs.find(t=>t.url==='http://127.0.0.1:18765/?case='+key);
      if(!tab?.id)throw new Error('Fixture tab not found.');
      return chrome.tabs.sendMessage(tab.id,{type:'get-context-target',srcUrl:'http://127.0.0.1:18765/thumb.webp'});
    },{key});
    assert.equal(resolved.found,true);
    if(key==='missing')assert.equal(resolved.url,undefined);
    else assert.equal(resolved.url,key==='cross'?'http://localhost:18765/file?case=pdf&public=1':'http://127.0.0.1:18765/file?case='+key);
    if(key==='cross'){
      const reply=await worker.evaluate(async()=>{
        const tab=(await chrome.tabs.query({})).find(t=>t.url==='http://127.0.0.1:18765/?case=cross');
        return chrome.tabs.sendMessage(tab.id,{type:'retrieve-context-file',url:'http://localhost:18765/file?case=pdf&public=1',token:'test',jobId:crypto.randomUUID()});
      });
      assert.deepEqual(reply,{ok:false,failure:{code:'CROSS_ORIGIN',stage:'routing'}});
    }
    await page.locator('#thumbnail').hover();
    await page.getByRole('button',{name:'ZipDrop actions'}).click();
    await page.getByRole('button',{name:'Share with ZipDrop (uploads file)'}).click();
    if(fixtures[key]||key==='cross'){
      const expected=['pdf','docx','png','zip','cross'].indexOf(key)+1;
      for(let i=0;i<150&&uploadCount<expected;i++)await new Promise(r=>setTimeout(r,100));
      assert.equal(uploadCount,expected,'No original upload for '+key);
    }else{
      await page.waitForTimeout(1200);
      assert.equal(uploadCount,5,'Invalid attachment was uploaded: '+key);
    }
  }
  const panel=await context.newPage();
  await panel.goto(worker.url().split('/background.js')[0]+'/sidepanel.html');
  await panel.getByRole('button',{name:'Receive',exact:true}).first().click();
  await panel.getByLabel('Code character 1').fill('AB12');
  await panel.getByRole('button',{name:'Receive',exact:true}).last().click();
  await panel.getByText(fixtures.pdf.name,{exact:true}).waitFor({timeout:10000});
  const received=await panel.evaluate(async()=>Array.from(new Uint8Array(await (await fetch('http://127.0.0.1:18765/download/AB12/0')).arrayBuffer())));
  assert.equal(sha(Buffer.from(received)),sha(fixtures.pdf.bytes));
  assert.match(Buffer.from(received).toString(),/\/Type \/Pages .*\/Count 2/);
  console.log('Chrome local authenticated fixtures: original PDF (2 pages), DOCX, PNG and ZIP preserved; SHA-256 round trip matched. Wrong MIME, HTML, truncated and missing originals rejected.');
}finally{await context?.close();server.close();await rm(dir,{recursive:true,force:true});}
