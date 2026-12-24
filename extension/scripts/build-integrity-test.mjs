import { chromium } from 'playwright';
import { unzipSync } from 'fflate';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const output=resolve('.output/chrome-mv3');
const archive=unzipSync(new Uint8Array(await readFile('zipdrop-extension.zip')));
const manifest=JSON.parse(await readFile(join(output,'manifest.json'),'utf8'));
assert.ok(manifest.host_permissions.includes('https://api.getzipdrop.com/*'));
assert.ok(!manifest.host_permissions.some(x=>/localhost|127\.0\.0\.1/.test(x)));
for(const file of ['hover.js','background.js']){
  assert.equal(sha(archive[file]),sha(await readFile(join(output,file))),file+' differs from the archive');
}
const hover=await readFile(join(output,'hover.js'),'utf8');
assert.ok(hover.includes('CROSS_ORIGIN')&&hover.includes('PAGE_FETCH_FAILED'),'Missing retrieval diagnostics in production hover.js');
await mkdir('.browser-cache',{recursive:true});
const profile=await mkdtemp(join(resolve('.browser-cache'),'build-integrity-'));
let context;
try{
  context=await chromium.launchPersistentContext(profile,{executablePath:process.env.CHROME_PATH,headless:true,
    ignoreDefaultArgs:['--disable-extensions'],args:['--enable-unsafe-extension-debugging']});
  const cdp=await context.browser().newBrowserCDPSession();
  await cdp.send('Extensions.loadUnpacked',{path:output});
  const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
  const loaded=await worker.evaluate(async()=>{
    const data=await (await fetch(chrome.runtime.getURL('hover.js'))).arrayBuffer();
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),b=>b.toString(16).padStart(2,'0')).join('');
  });
  assert.equal(loaded,sha(archive['hover.js']));
  console.log('Production ZIP, unpacked output and Chrome-loaded hover.js match SHA-256:',loaded);
}finally{await context?.close();await rm(profile,{recursive:true,force:true});}
