import {chromium} from '../node_modules/playwright/index.mjs';
import {PDFDocument} from '../node_modules/pdf-lib/cjs/index.js';
import {Document,Packer,Paragraph} from '../node_modules/docx/dist/index.mjs';
import {unzipSync,strFromU8} from '../node_modules/fflate/esm/index.mjs';
import {spawn,spawnSync} from 'node:child_process';
import {createServer} from 'node:net';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomBytes} from 'node:crypto';
import {deflateSync} from 'node:zlib';
import {setTimeout as sleep} from 'node:timers/promises';
import assert from 'node:assert/strict';

process.chdir(fileURLToPath(new URL('../..',import.meta.url)));
const root=await mkdtemp(join(tmpdir(),'zipdrop-sessions-'));
async function freePort(){return new Promise((resolve,reject)=>{const server=createServer();server.once('error',reject);server.listen(0,'127.0.0.1',()=>{const port=server.address().port;server.close(error=>error?reject(error):resolve(port));});});}
const apiPort=await freePort();
let webPort=await freePort();while(webPort===apiPort)webPort=await freePort();
const api='http://127.0.0.1:'+apiPort,web='http://127.0.0.1:'+webPort;
const children=[];let context,output='';
function pngFixture(){
  const crc=b=>{let c=0xffffffff;for(const x of b){c^=x;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return(c^0xffffffff)>>>0;};
  const chunk=(type,data)=>{const tag=Buffer.from(type),n=Buffer.alloc(4),sum=Buffer.alloc(4);n.writeUInt32BE(data.length);sum.writeUInt32BE(crc(Buffer.concat([tag,data])));return Buffer.concat([n,tag,data,sum]);};
  const header=Buffer.alloc(13);header.writeUInt32BE(2,0);header.writeUInt32BE(2,4);header[8]=8;header[9]=6;
  const pixels=Buffer.from([0,255,0,0,255,0,255,0,255,0,0,0,255,255,255,255,0,255]);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))]);
}
function start(args,cwd,env){const p=spawn(process.execPath,args,{cwd,windowsHide:true,env:{...process.env,...env},stdio:['ignore','pipe','pipe']});children.push(p);for(const s of [p.stdout,p.stderr])s.on('data',v=>output=(output+v).slice(-6000));}
async function ready(url){for(let i=0;i<180;i++){try{if((await fetch(url,{signal:AbortSignal.timeout(15000)})).ok)return;}catch{}await sleep(500);}throw Error('Service unavailable '+output);}
async function upload(name,mime,bytes){const f=new FormData();f.append('files',new Blob([bytes],{type:mime}),name);const r=await fetch(api+'/upload',{method:'POST',body:f});const d=await r.json();assert.equal(r.status,200,JSON.stringify(d));return d.code;}
const flushWarnings=[];
const launch=async()=>{
  const ctx=await chromium.launchPersistentContext(join(root,'profile'),{executablePath:process.env.CHROME_PATH||(process.platform==='win32'?'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe':undefined),headless:true,viewport:{width:1440,height:1000},acceptDownloads:true});
  ctx.on('page',page=>page.on('console',message=>{if(message.text().includes('flushSync was called from inside a lifecycle method'))flushWarnings.push(message.text());}));
  return ctx;
};
async function record(page,id){return page.evaluate(async id=>new Promise((resolve,reject)=>{
  const r=indexedDB.open('zipdrop-editing-sessions');r.onerror=()=>reject(r.error);
  r.onsuccess=()=>{const db=r.result,tx=db.transaction(['sessions','parts']);
    const q=tx.objectStore('sessions').get(id),p=tx.objectStore('parts').getAll(IDBKeyRange.bound([id,''],[id,'\uffff']));
    tx.oncomplete=()=>{const s=q.result;if(!s){resolve(null);db.close();return;}
      const fields={};for(const part of p.result){if(part.key==='draft:$value')s.draft=part.value;else if(part.key.startsWith('draft:'))fields[part.key.slice(6)]=part.value;}
      if(Object.keys(fields).length)s.draft=fields;
      resolve({id:s.id,revision:s.revision,draft:s.draft,kind:s.kind});db.close();};
    tx.onerror=()=>reject(tx.error);
  };
}),id);}
async function waitSaved(page,id,minimum=2,contains){for(let i=0;i<100;i++){const r=await record(page,id).catch(()=>null);if(r?.revision>=minimum&&r.draft&&(!contains||JSON.stringify(r.draft).includes(contains)))return r;await sleep(300);}throw Error('Draft did not save '+id+' '+JSON.stringify({revision:(await record(page,id))?.revision,content:(await record(page,id))?.draft?.content?.slice(0,500),status:await page.locator('.zd-save-status').first().getAttribute('title').catch(()=>null),label:await page.locator('.zd-save-status').first().innerText().catch(()=>null)}));}
async function seedDrafts(page,id){
  return page.evaluate(async id=>new Promise((resolve,reject)=>{
    const r=indexedDB.open('zipdrop-editing-sessions');r.onerror=()=>reject(r.error);r.onsuccess=()=>{
      const db=r.result,tx=db.transaction('sessions','readwrite'),store=tx.objectStore('sessions'),get=store.get(id);
      const old=crypto.randomUUID(),fresh=crypto.randomUUID();
      get.onsuccess=()=>{const s=get.result;store.put({...s,id:old,filename:'expired-test.docx',savedAt:Date.now()-8*86400000});store.put({...s,id:fresh,filename:'delete-test.docx'});};
      tx.oncomplete=()=>{db.close();resolve({old,fresh});};tx.onerror=()=>reject(tx.error);
    };
  }),id);
}
async function edit(page,kind,phrase){if(kind==='word'){const ed=page.locator('[contenteditable="true"]').first();await ed.click();await page.keyboard.press('Control+End');await page.keyboard.type(phrase);}else if(kind==='pdf'){await page.getByRole('button',{name:'Add Text',exact:true}).first().click();await page.getByLabel('PDF document pages').locator('[data-overlay-page] svg').first().click({position:{x:75,y:75},force:true});await page.getByLabel('Added PDF text').fill(phrase);await page.getByLabel('Added PDF text').press('Control+Enter');}else{await page.getByRole('button',{name:'Crop & Rotate'}).first().click();await page.getByRole('button',{name:/\+90/}).first().click();}}
async function download(page,kind){if(kind==='image')await page.locator('select').filter({has:page.locator('option[value="png"]')}).selectOption('png');let pending=page.waitForEvent('download',{timeout:30000});if(kind==='word'){await page.getByRole('button',{name:'Download',exact:true}).first().click();await page.getByRole('menuitem',{name:'Download as DOCX'}).click();}else if(kind==='pdf'){await page.getByRole('button',{name:'Download PDF',exact:true}).click();await page.getByRole('menuitem',{name:'Download PDF',exact:true}).click();}else await page.getByRole('button',{name:/Download Image/}).first().click();return readFile(await (await pending).path());}
async function assertDocument(bytes,kind,phrase){
  if(kind==='word')assert.ok(strFromU8(unzipSync(bytes)['word/document.xml']).includes(phrase));
  if(kind==='pdf'){
    assert.equal((await PDFDocument.load(bytes)).getPageCount(),1);
    const pdfjs=await import('../node_modules/pdfjs-dist/legacy/build/pdf.mjs');
    const loading=pdfjs.getDocument({data:new Uint8Array(bytes),useSystemFonts:true});
    try{const doc=await loading.promise;const text=(await (await doc.getPage(1)).getTextContent()).items.map(i=>i.str||'').join(' ');assert.ok(text.includes(phrase),text);}
    finally{await loading.destroy();}
  }
}
try{
  start(['server.js'],resolve('backend'),{NODE_ENV:'test',DOTENV_CONFIG_PATH:join(root,'absent'),ENABLE_TEST_ENDPOINTS:'true',REQUIRE_DURABLE_STORE:'false',MONGO_URI:'invalid',PORT:String(apiPort),STORAGE_ROOT:root,MIN_FREE_DISK_BYTES:'0',STORAGE_QUOTA:'10000000000',SHARE_EXPIRY_MS:'30000',ENCRYPTION_MASTER_KEY:randomBytes(32).toString('base64')});
  await ready(api+'/health');
  start([resolve('frontend/node_modules/next/dist/bin/next'),'dev','--hostname','127.0.0.1','--port',String(webPort)],resolve('frontend'),{NODE_ENV:'development',NEXT_PUBLIC_API_URL:api,NEXT_PUBLIC_ZIPDROP_CLOUDFLARE:'0',ZIPDROP_BUILD_DIR:'.next-session-regression'});
  await ready(web+'/editor');await ready(web+'/image-tools/editor');
  const pdf=await PDFDocument.create();pdf.addPage([400,500]).drawText('Original PDF');
  const doc=await Packer.toBuffer(new Document({sections:[{children:[new Paragraph('Original Word')]}]}));
  const png=pngFixture();
  const fixtures=[['word','draft.docx','application/vnd.openxmlformats-officedocument.wordprocessingml.document',doc],['pdf','draft.pdf','application/pdf',await pdf.save()],['image','draft.png','image/png',png]];
  context=await launch();const sessions=[];
  for(const [kind,name,mime,bytes] of fixtures){
    const code=await upload(name,mime,bytes);const source=api+'/download/'+code+'/0';
    const proxied=await fetch(web+'/api/proxy-file?'+new URLSearchParams({url:source,filename:name}));
    if(!proxied.ok)throw Error('Proxy preflight '+proxied.status+': '+await proxied.text());
    await proxied.arrayBuffer();
    const page=await context.newPage();
    const params=new URLSearchParams({fileUrl:source,filename:name,code});if(kind!=='image')params.set('type',kind);
    page.on('pageerror',e=>console.error('PAGE ERROR:',e.message));
    page.on('response',r=>{if(r.status()>=400)console.error('HTTP',r.status(),new URL(r.url()).pathname);});
    await page.goto(web+(kind==='image'?'/image-tools/editor':'/editor')+'?'+params,{timeout:120000});
    if(kind==='word')await page.locator('[contenteditable="true"]').first().waitFor({timeout:45000});
    else if(kind==='pdf')await page.getByRole('button',{name:'Add Text',exact:true}).first().waitFor({timeout:90000});
    else await page.locator('canvas').first().waitFor({timeout:90000});
    const id=new URL(page.url()).searchParams.get('session');assert.ok(id);
    await edit(page,kind,' saved edit');await waitSaved(page,id,2,kind==='image'?undefined:'saved edit');
    const canvas=kind==='image'?await page.locator('canvas').first().evaluate(c=>c.toDataURL()):null;
    console.log(kind,'import and saved edit',id);sessions.push({kind,name,mime,code,source,page,id,canvas});
  }
  if(process.argv.includes('--flush-only')){
    for(const s of sessions){
      const restored=await context.newPage();
      await restored.goto(web+(s.kind==='image'?'/image-tools/editor':'/editor')+'?session='+s.id,{timeout:120000});
      if(s.kind==='word')await restored.getByText('Original Word saved edit',{exact:false}).first().waitFor({timeout:90000});
      else if(s.kind==='pdf')await restored.getByText('Recovered your latest local PDF edits',{exact:false}).waitFor({timeout:90000});
      else await restored.locator('canvas').first().waitFor({timeout:90000});
      await restored.close();
    }
    await sleep(1000);
    assert.deepEqual(flushWarnings,[],'Editor emitted a flushSync lifecycle warning');
    console.log('Import and draft restore passed without flushSync lifecycle warnings');
  }else{
  await sleep(32000);
  for(const s of sessions)assert.ok([404,410].includes((await fetch(s.source)).status),'Source did not expire');
  await context.close();context=await launch();
  for(const s of sessions){
    const page=await context.newPage();await page.goto(web+(s.kind==='image'?'/image-tools/editor':'/editor')+'?session='+s.id,{timeout:120000});s.page=page;
    if(s.kind==='word'){await page.getByText('Original Word saved edit',{exact:false}).first().waitFor({timeout:90000});}
    else if(s.kind==='pdf'){await page.getByText('Recovered your latest local PDF edits',{exact:false}).waitFor({timeout:90000});const r=await record(page,s.id);assert.ok(JSON.stringify(r.draft).includes('saved edit'));assert.ok((await page.locator('[data-object-model]').getAttribute('data-object-model')).includes('saved edit'));}
    else {await page.locator('canvas').first().waitFor({timeout:90000});const r=await record(page,s.id);assert.equal(r.draft.snapshot.rotation,90);assert.equal(await page.locator('canvas').first().evaluate(c=>c.toDataURL()),s.canvas);}
    assert.equal(new URL(page.url()).searchParams.get('session'),s.id,'Restart must resume the same session');
    await page.reload({waitUntil:'domcontentloaded',timeout:90000});
    if(s.kind==='word')await page.getByText('Original Word saved edit',{exact:false}).first().waitFor({timeout:90000});
    else if(s.kind==='pdf')await page.getByText('Recovered your latest local PDF edits',{exact:false}).waitFor({timeout:90000});
    else await page.locator('canvas').first().waitFor({timeout:90000});
    await edit(page,s.kind,' after expiry');await sleep(1800);
    const bytes=await download(page,s.kind);assert.ok(bytes.length);
    if(s.kind!=='image')await assertDocument(bytes,s.kind,'after expiry');
    else{
      assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
      const pixels=await page.evaluate(async data=>{
        const bitmap=await createImageBitmap(new Blob([new Uint8Array(data)],{type:'image/png'}));
        const canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height;
        const ctx=canvas.getContext('2d');ctx.drawImage(bitmap,0,0);bitmap.close();
        return Array.from(ctx.getImageData(0,0,canvas.width,canvas.height).data);
      },Array.from(bytes));
      assert.deepEqual(pixels,[255,255,0,255, 0,0,255,255, 0,255,0,255, 255,0,0,255]);
      await waitSaved(page,s.id,1,'"format":"png"');
      await page.reload({waitUntil:'domcontentloaded',timeout:90000});
      const format=page.locator('select').filter({has:page.locator('option[value="png"]')});
      await format.waitFor({timeout:90000});
      await page.waitForFunction(()=>Array.from(document.querySelectorAll('select')).some(s=>s.value==='png'),null,{timeout:90000});
      assert.equal(await format.inputValue(),'png');
    }
    console.log(s.kind,'restart, reload, edit and export passed',bytes.length);
    const copy=await context.newPage();await copy.goto(page.url());
    await copy.waitForFunction(id=>new URL(location.href).searchParams.get('session')!==id,s.id,{timeout:30000});
    const copyId=new URL(copy.url()).searchParams.get('session');assert.notEqual(copyId,s.id,'Expected isolated tab');
    if(s.kind==='word')await copy.getByText('Original Word saved edit after expiry',{exact:false}).first().waitFor({timeout:30000});
    else if(s.kind==='pdf')await copy.getByText('Recovered your latest local PDF edits',{exact:false}).waitFor({timeout:30000});
    else await copy.getByText('Saved locally',{exact:true}).waitFor({timeout:30000});
    await sleep(2500);
    const original=await record(page,s.id),copyBefore=await record(copy,copyId);
    await edit(copy,s.kind,' isolated copy');
    let changed=await waitSaved(copy,copyId,1,s.kind==='image'?undefined:'isolated copy');
    if(s.kind==='image'){
      for(let i=0;i<100&&changed.draft.snapshot.rotation===original.draft.snapshot.rotation;i++){
        await sleep(300);changed=await record(copy,copyId);
      }
    }
    if(s.kind==='image')assert.notEqual(changed.draft.snapshot.rotation,original.draft.snapshot.rotation);
    else {assert.ok(JSON.stringify(changed.draft).includes('isolated copy'));assert.ok(!JSON.stringify((await record(page,s.id)).draft).includes('isolated copy'));}
    await copy.close();
    if(s.kind==='word'||s.kind==='pdf'){
      await page.getByRole('button',{name:s.kind==='word'?'Share edited copy':'Share Edited',exact:s.kind==='word'?false:true}).first().click();
      const response=page.waitForResponse(r=>r.url().includes(s.kind==='word'?'/api/share-edited':'/api/send')&&r.request().method()==='POST');
      await page.getByRole('button',{name:s.kind==='word'?'Share':'Share PDF',exact:true}).last().click();
      if(s.kind==='word')await page.getByText('Shared Successfully',{exact:true}).waitFor({timeout:60000});
      else await page.getByText('Shared successfully.',{exact:true}).waitFor({timeout:60000});
      const result=await (await response).json();assert.match(result.code,/^[A-Z0-9]{4}$/);assert.notEqual(result.code,s.code);
      const shared=await fetch(api+'/download/'+result.code+'/0');assert.equal(shared.status,200);
      await assertDocument(new Uint8Array(await shared.arrayBuffer()),s.kind,'after expiry');
      if(s.kind==='word')await page.getByRole('button',{name:'Done',exact:true}).click();
      console.log(s.kind,'native share succeeded with a fresh code');
    }
  }
  const word=sessions[0],image=sessions[2],before=await record(image.page,image.id);
  await image.page.evaluate(()=>{IDBObjectStore.prototype.put=function(){throw new DOMException('Test quota','QuotaExceededError');};});
  await image.page.getByRole('button',{name:'Crop & Rotate'}).first().click();
  await image.page.getByRole('button',{name:/\+90/}).first().click();
  await image.page.getByText('Unable to save locally',{exact:true}).waitFor({timeout:15000});
  assert.equal((await record(image.page,image.id)).revision,before.revision,'Failed write must preserve the last saved revision');
  await image.page.reload({waitUntil:'domcontentloaded'});
  await image.page.locator('canvas').first().waitFor({timeout:90000});
  console.log('Quota failure preserves last saved revision');
  const seeded=await seedDrafts(word.page,word.id);
  await word.page.getByRole('button',{name:'Local drafts'}).click();
  await word.page.getByText('delete-test.docx',{exact:false}).waitFor();
  assert.equal(await record(word.page,seeded.old),null,'Expired draft should be cleaned');
  word.page.once('dialog',d=>d.accept());
  await word.page.getByRole('listitem').filter({hasText:'delete-test.docx'}).getByRole('button',{name:'Delete'}).click();
  for(let i=0;i<30&&await record(word.page,seeded.fresh);i++)await sleep(100);
  assert.equal(await record(word.page,seeded.fresh),null);
  await word.page.getByRole('button',{name:'Close',exact:true}).last().click();
  console.log('Retention cleanup and individual deletion passed');
  const cdp=await context.newCDPSession(image.page);
  const crashed=image.page.waitForEvent('crash',{timeout:10000});
  void cdp.send('Page.crash').catch(()=>undefined);
  await crashed;
  const recovered=await context.newPage();
  await recovered.goto(web+'/image-tools/editor?session='+image.id);
  await recovered.getByText('Saved locally',{exact:true}).waitFor({timeout:30000});
  assert.equal((await record(recovered,image.id)).draft.snapshot.rotation,before.draft.snapshot.rotation);
  console.log('Chrome renderer crash recovery passed');
  await recovered.getByRole('button',{name:'Local drafts'}).click();
  recovered.once('dialog',d=>d.accept());
  await recovered.getByRole('button',{name:'Clear all drafts'}).click();
  for(let i=0;i<30&&await record(recovered,image.id);i++)await sleep(100);
  assert.equal(await record(recovered,image.id),null);
  console.log('Clear all drafts passed');
  assert.deepEqual(flushWarnings,[],'Editor emitted a flushSync lifecycle warning');
  console.log('All session lifecycle tests passed');
  }
}catch(e){console.error('SESSION TEST FAILED:',e.stack||e.message);if(flushWarnings.length)console.error('FLUSHSYNC WARNINGS:',flushWarnings);for(const p of context?.pages()||[])console.error('PAGE:',(await p.locator('body').innerText().catch(()=>'' )).slice(0,1500));console.error('SERVER:',output);process.exitCode=1;}
finally{await context?.close();for(const p of children){if(p.exitCode!==null)continue;if(process.platform==='win32')spawnSync('taskkill',['/PID',String(p.pid),'/T','/F'],{windowsHide:true,stdio:'ignore'});else p.kill();}await sleep(1000);await rm(root,{recursive:true,force:true,maxRetries:5}).catch(()=>{});}
