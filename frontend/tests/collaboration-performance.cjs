/* eslint-disable @typescript-eslint/no-require-imports */
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const base=process.env.COLLAB_TEST_FRONTEND||'https://www.getzipdrop.com';
async function main(){
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',
    args:['--no-proxy-server','--ignore-certificate-errors','--host-resolver-rules=MAP www.getzipdrop.com 127.0.0.1:3510',
      '--disable-features=LocalNetworkAccessChecks,PrivateNetworkAccessSendPreflights']});
  const contexts=await Promise.all([0,1].map(()=>browser.newContext({ignoreHTTPSErrors:true,viewport:{width:1440,height:900}})));
  const pages=await Promise.all(contexts.map(c=>c.newPage()));
  const metrics=[{},{}];
  for(let i=0;i<2;i++){
    const p=pages[i], m=metrics[i];
    p.on('pageerror',e=>console.error('BROWSER_ERROR',e.message));
    p.on('console',msg=>{if(msg.type()==='error')console.error('BROWSER_CONSOLE',msg.text().slice(0,400));});
    await contexts[i].route('**/*',r=>['www.getzipdrop.com','127.0.0.1','localhost'].includes(new URL(r.request().url()).hostname)?r.continue():r.abort());
    p.on('framenavigated',f=>{if(f===p.mainFrame())m.navigations=(m.navigations||0)+1;});
    p.on('request',r=>{if(r.isNavigationRequest() && r.resourceType()==='document' && r.frame()===p.mainFrame())
      m.documentRequests=(m.documentRequests||0)+1;});
    p.on('response',r=>{if(r.url().includes('/api/collaboration/create')||r.url().includes('/api/collaboration/join')||/\/status$/.test(r.url())){
      const t=r.request().timing();(m.api??=[]).push({path:new URL(r.url()).pathname.replace(/[0-9a-f-]{36}/g,':id'),
        status:r.status(),ms:Math.round(t.responseEnd>0?t.responseEnd:t.responseStart)});
    }});
    p.on('websocket',ws=>{if(ws.url().includes('/ws/collaboration')){m.socketAt=Date.now();ws.on('framereceived',frame=>{
      try{if(JSON.parse(String(frame.payload)).type==='ready'){m.readyAt=Date.now();m.socketHandshakeMs=m.readyAt-m.socketAt;}}catch{}
    });}});
    await p.addInitScript(()=>{window.__scrollEvents=[];window.addEventListener('scroll',()=>window.__scrollEvents.push([Date.now(),scrollY]),{passive:true,capture:true});});
  }
  const [host,guest]=pages, canvas=p=>p.locator('.tiptap[contenteditable=true]');
  try{
    await host.goto(base+'/editor?type=word');await canvas(host).waitFor({timeout:90000});
    await canvas(host).click();await host.keyboard.insertText('Performance marker');
    await host.getByRole('button',{name:'Collaborate',exact:true}).click();
    await host.getByRole('button',{name:/Create Collaboration/}).click();
    metrics[0].navigations=0; metrics[0].documentRequests=0; await host.evaluate(()=>window.__scrollEvents=[]);
    metrics[0].start=Date.now();await host.getByRole('button',{name:'Create workspace'}).click();
    await host.locator('[aria-label^="Code "]').waitFor({timeout:12000});metrics[0].codeAt=Date.now();
    await canvas(host).waitFor();metrics[0].editableAt=Date.now();
    const code=(await host.locator('[aria-label^="Code "]').getAttribute('aria-label')).match(/\d{6}/)[0];
    assert((await canvas(host).innerText()).includes('Performance marker'));
    await guest.goto(base+'/editor');await guest.getByRole('heading',{name:'Edit together. Just share a code.'}).waitFor();
    await guest.getByRole('button',{name:'Join Collaboration',exact:true}).click();await guest.getByLabel('Code digit 1').fill(code);
    metrics[1].navigations=0; metrics[1].documentRequests=0; await guest.evaluate(()=>window.__scrollEvents=[]);
    metrics[1].start=Date.now();await guest.getByRole('button',{name:'Join Workspace'}).click();
    await host.getByRole('button',{name:'Accept',exact:true}).click({timeout:60000});metrics[1].approvedAt=Date.now();
    await canvas(guest).waitFor({timeout:60000});metrics[1].editableAt=Date.now();
    assert((await canvas(guest).innerText()).includes('Performance marker'));
    const mobile=await contexts[1].newPage();await mobile.setViewportSize({width:390,height:844});await mobile.goto(base+'/editor');
    await mobile.getByRole('button',{name:'Join Collaboration',exact:true}).click();
    assert(await mobile.getByRole('dialog',{name:'Join Collaboration'}).isVisible());
    assert(await mobile.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
    await mobile.getByRole('button',{name:'Close',exact:true}).click();await mobile.close();
    for(let i=0;i<2;i++){
      const m=metrics[i];m.scrollEvents=await pages[i].evaluate(()=>window.__scrollEvents||[]);
      for(const key of ['readyAt','codeAt','editableAt','approvedAt'])if(m[key])m[key+'Ms']=m[key]-m.start;
      delete m.start;delete m.readyAt;delete m.socketAt;delete m.codeAt;delete m.editableAt;delete m.approvedAt;
    }
    console.log('COLLAB_BENCHMARK',JSON.stringify(metrics));
  }catch(error){
    for(let i=0;i<pages.length;i++) console.error('PAGE_DIAGNOSTIC',i,pages[i].url(),
      (await pages[i].locator('dialog[open], [role="alert"], [role="status"]').allTextContents()).slice(0,12),
      JSON.stringify(metrics[i]),(await pages[i].locator('body').innerText().catch(()=>'' )).slice(-3500));
    throw error;
  }finally{await Promise.all(contexts.map(c=>c.close()));await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
