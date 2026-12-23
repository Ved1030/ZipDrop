import { acceptForTests } from './accept-for-tests.mjs';
import { chromium } from 'playwright';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { access } from 'node:fs/promises';

await mkdir('.browser-cache',{recursive:true});
const profile=await mkdtemp(join(resolve('.browser-cache'),'panel-'));
const extension=resolve('.output/chrome-mv3');
let context;
let server;
try {
  const manifest=JSON.parse(await (await import('node:fs/promises')).readFile(join(extension,'manifest.json'),'utf8'));
  assert.ok(manifest.permissions.includes('sidePanel'));
  await access(join(extension,manifest.side_panel.default_path));
  context=await chromium.launchPersistentContext(profile,{
    channel:'chromium',headless:true,ignoreDefaultArgs:['--disable-extensions'],
    args:[`--disable-extensions-except=${extension}`,`--load-extension=${extension}`],
  });
  const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
  await acceptForTests(context,worker);
  worker.on('console',message=>console.log('Worker:',message.type(),message.text()));
  const base=worker.url().split('/background.js')[0];
  const probe=await context.newPage();
  const session=await context.newCDPSession(probe);
  await worker.evaluate(()=>chrome.action.openPopup());
  await new Promise(resolve=>setTimeout(resolve,500));
  const targets=async()=> (await session.send('Target.getTargets')).targetInfos;
  const popup=(await targets()).find(t=>t.url===base+'/popup.html');
  assert.ok(popup,'Chrome toolbar popup must be open');
  async function attach(targetId){
  const {sessionId}=await session.send('Target.attachToTarget',{targetId,flatten:false});
  let sequence=0;
  return async function evaluate(expression,userGesture=false){
    const id=++sequence;
    const response=new Promise((resolve,reject)=>{
      const listener=event=>{
        if(event.sessionId!==sessionId)return;
        const message=JSON.parse(event.message);
        if(message.id!==id)return;
        session.off('Target.receivedMessageFromTarget',listener);
        if(message.error)reject(new Error(message.error.message));else resolve(message.result);
      };
      session.on('Target.receivedMessageFromTarget',listener);
    });
    await session.send('Target.sendMessageToTarget',{sessionId,message:JSON.stringify({id,method:'Runtime.evaluate',params:{expression,userGesture,returnByValue:true,awaitPromise:true}})});
    const result=await response;
    if(result.exceptionDetails)throw new Error(result.exceptionDetails.text);
    return result.result.value;
  };
  }
  const evaluate=await attach(popup.targetId);
  let reference;
  for(const mode of ['Share','Receive','Convert','Compress']){
    await evaluate(`Array.from(document.querySelectorAll('nav button')).find(b=>b.textContent===${JSON.stringify(mode)}).click()`,true);
    await new Promise(resolve=>setTimeout(resolve,250));
    const layout=await evaluate(`(()=>{const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}};return {mode:${JSON.stringify(mode)},viewport:innerWidth,root:rect(document.querySelector('.popup')),nav:Array.from(document.querySelectorAll('nav button')).map(rect),panel:rect(Array.from(document.querySelectorAll('button')).find(b=>b.textContent.includes('Open side panel'))),card:rect(document.querySelector('section'))}})()`);
    if(!reference)reference=layout;
    assert.equal(layout.viewport,reference.viewport);
    assert.equal(layout.root.width,reference.root.width);
    assert.equal(layout.card.x,reference.card.x);
    assert.equal(layout.card.width,reference.card.width);
    assert.equal(layout.panel.x,reference.panel.x);
    assert.equal(layout.panel.width,reference.panel.width);
    assert.ok(layout.nav.every(button=>button.y===layout.nav[0].y));
    assert.ok(layout.nav.every(button=>button.x+button.width<=layout.root.width));
  }
  console.log('All four Chrome popup tabs retain '+reference.root.width+'px width and a single navigation row.');
  await evaluate("Array.from(document.querySelectorAll('nav button')).find(b=>b.textContent==='Share').click()",true);
  await evaluate(`(()=>{const input=document.querySelector('input[type=file]');const dt=new DataTransfer();dt.items.add(new File(['%PDF-test'],'panel-test.pdf',{type:'application/pdf'}));input.files=dt.files;input.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  await evaluate(`Array.from(document.querySelectorAll('button')).find(b=>b.textContent.includes('Open side panel')).click()`,true);
  await new Promise(resolve=>setTimeout(resolve,1000));
  const panel=(await targets()).find(t=>t.url===base+'/sidepanel.html');
  assert.ok(panel,'Chrome must open the side panel');
  const panelEvaluate=await attach(panel.targetId);
  const waitForText=async text=>{
    for(let i=0;i<30;i++){
      if((await panelEvaluate('document.body.innerText')).includes(text))return;
      await new Promise(resolve=>setTimeout(resolve,200));
    }
    throw new Error('Side panel did not receive: '+text);
  };
  await waitForText('panel-test.pdf');
  for(const mode of ['Receive','Convert','Compress','Share']){
    let opened=false;
    for(let attempt=0;attempt<5&&!opened;attempt++){
      try{await worker.evaluate(()=>chrome.action.openPopup());opened=true;}
      catch{await new Promise(resolve=>setTimeout(resolve,300));}
    }
    assert.ok(opened,'Chrome must reopen the toolbar popup');
    let next;
    for(let i=0;i<30&&!next;i++){
      next=(await targets()).find(t=>t.url===base+'/popup.html');
      if(!next)await new Promise(resolve=>setTimeout(resolve,100));
    }
    assert.ok(next,'Chrome toolbar popup must reopen');
    const popupEvaluate=await attach(next.targetId);
    for(let i=0;i<30;i++){
      const ready=await popupEvaluate(`Boolean(Array.from(document.querySelectorAll('button')).find(b=>b.textContent.includes('Open side panel')&&!b.disabled))`);
      if(ready)break;
      await new Promise(resolve=>setTimeout(resolve,100));
    }
    await popupEvaluate(`Array.from(document.querySelectorAll('nav button')).find(b=>b.textContent===${JSON.stringify(mode)}).click()`,true);
    await popupEvaluate(`Array.from(document.querySelectorAll('button')).find(b=>b.textContent.includes('Open side panel')).click()`,true).catch(()=>undefined);
    let restored=false;
    for(let i=0;i<30&&!restored;i++){
      restored=(await panelEvaluate("document.querySelector('nav button.active')?.textContent"))===mode;
      if(!restored)await new Promise(resolve=>setTimeout(resolve,200));
    }
    assert.ok(restored,'Side panel did not restore '+mode);
  }
  const contexts=await worker.evaluate(()=>chrome.runtime.getContexts({contextTypes:[chrome.runtime.ContextType.SIDE_PANEL]}));
  assert.ok(contexts.length,'Chrome must report an active side panel context');
  const options=await worker.evaluate(()=>chrome.sidePanel.getOptions({}));
  assert.equal(options.enabled,true,'The global side panel must be enabled');
  if(process.env.ZIPDROP_PANEL_WEB_TEST==='1'){
    server=createServer((_req,res)=>{res.setHeader('Content-Type','text/html');res.end('<a href="/example.pdf">Example PDF</a>');});
    await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(18765,'127.0.0.1',resolve);});
    await probe.goto('http://127.0.0.1:18765/');
    await worker.evaluate(async()=>{
      const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
      await chrome.scripting.executeScript({target:{tabId:tab.id},files:['hover.js']});
    });
    const link=await probe.getByText('Example PDF').boundingBox();
    assert.ok(link);
    await probe.mouse.move(link.x+1,link.y+link.height/2);
    await probe.getByRole('button',{name:'ZipDrop ▾'}).click();
    await probe.getByRole('button',{name:'Convert with ZipDrop'}).click();
    await waitForText('Access the linked file from 127.0.0.1');
    console.log('Chrome hover action opened the panel and handed off the link.');
  }
  console.log('Native Chrome popup opened the side panel; file and all four modes were restored.');
} finally {
  await context?.close();server?.close();await rm(profile,{recursive:true,force:true});
}
