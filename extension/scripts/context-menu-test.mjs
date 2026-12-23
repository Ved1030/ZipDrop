import { acceptForTests } from './accept-for-tests.mjs';
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { resolve, join } from 'node:path';

await mkdir('.browser-cache',{recursive:true});
const profile=await mkdtemp(join(resolve('.browser-cache'),'context-'));
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aL1cAAAAASUVORK5CYII=','base64');
const server=createServer((req,res)=>{
  if(req.url==='/example.pdf'){
    res.setHeader('Content-Type','application/pdf');res.setHeader('Content-Disposition','attachment; filename="example.pdf"');res.end('%PDF-1.4\nLocal test file');
  }else if(req.url==='/example.png'){
    res.setHeader('Content-Type','image/png');res.end(png);
  }else if(req.url?.startsWith('/download')){
    res.setHeader('Content-Type','text/html');res.end('<html><form>Sign in required</form></html>');
  }else{
    res.setHeader('Content-Type','text/html');res.end('<h1>ZipDrop local context menu test</h1><p><a href="/example.pdf">PDF attachment</a></p><p><img src="/example.png" alt="PNG image" width="120" height="120"></p><p><a href="/download?id=1">Inaccessible attachment</a></p>');
  }
});
let context;
try{
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(18765,'127.0.0.1',resolve);});
  const extension=resolve('.output/chrome-mv3');
  context=await chromium.launchPersistentContext(profile,{channel:'chromium',headless:false,ignoreDefaultArgs:['--disable-extensions'],
    args:[`--disable-extensions-except=${extension}`,`--load-extension=${extension}`,'--host-resolver-rules=MAP api.getzipdrop.com 127.0.0.1']});
  const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
  await acceptForTests(context,worker);
  worker.on('console',message=>console.log('Worker:',message.type(),message.text()));
  const page=await context.newPage();await page.goto('http://127.0.0.1:18765/');
  console.log('Local Chrome context-menu fixture ready. Close this test browser window when finished.');
  await context.waitForEvent('close',{timeout:300000}).catch(()=>undefined);
}finally{
  await context?.close();server.close();await rm(profile,{recursive:true,force:true});
}
