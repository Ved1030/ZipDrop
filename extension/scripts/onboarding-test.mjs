import { chromium } from 'playwright';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import assert from 'node:assert/strict';

await mkdir('.browser-cache',{recursive:true});
const profile=await mkdtemp(join(resolve('.browser-cache'),'onboarding-'));
const extension=resolve('.output/chrome-mv3');
async function launch(){return chromium.launchPersistentContext(profile,{
  channel:'chromium',headless:true,ignoreDefaultArgs:['--disable-extensions'],
  args:[`--disable-extensions-except=${extension}`,`--load-extension=${extension}`],
});}
let context;
try{
  context=await launch();
  let worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
  let base=new URL(worker.url());base=base.protocol+'//'+base.host;
  let page=await context.newPage();await page.goto(base+'/popup.html');
  const privacy=page.getByRole('checkbox',{name:'I agree to the Privacy Policy.'});
  const terms=page.getByRole('checkbox',{name:'I agree to the Terms of Use.'});
  const agree=page.getByRole('button',{name:'Agree & Continue'});
  await agree.waitFor();assert.equal(await privacy.isChecked(),false);assert.equal(await terms.isChecked(),false);
  assert.equal(await agree.isDisabled(),true);
  assert.equal(await page.getByRole('link',{name:'Privacy Policy'}).getAttribute('href'),'https://www.getzipdrop.com/privacy-policy');
  assert.equal(await page.getByRole('link',{name:'Terms of Use'}).getAttribute('href'),'https://www.getzipdrop.com/terms');
  assert.equal(await page.getByRole('link',{name:'Privacy Policy'}).getAttribute('target'),'_blank');
  assert.equal(await page.getByRole('button',{name:'Share',exact:true}).count(),0);
  assert.equal(await page.evaluate(()=>chrome.runtime.sendMessage({type:'run',id:crypto.randomUUID()}).then(r=>r.ok)),false);
  await privacy.check();assert.equal(await agree.isDisabled(),true);
  await terms.check();await agree.click();await page.getByRole('navigation').getByRole('button',{name:'Share',exact:true}).waitFor();
  await page.goto(base+'/sidepanel.html');await page.getByRole('navigation').getByRole('button',{name:'Share',exact:true}).waitFor();
  assert.equal(await page.getByRole('link',{name:'PDF Editor'}).getAttribute('href'),'https://www.getzipdrop.com/pdf-editor');
  await context.close();context=await launch();
  worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
  const url=new URL(worker.url());base=url.protocol+'//'+url.host;
  page=await context.newPage();await page.goto(base+'/popup.html');
  await page.getByRole('navigation').getByRole('button',{name:'Share',exact:true}).waitFor();
  await worker.evaluate(async()=>{const {policyAcceptance}=await chrome.storage.local.get('policyAcceptance');
    await chrome.storage.local.set({policyAcceptance:{...policyAcceptance,termsVersion:'outdated'}});});
  await page.getByRole('button',{name:'Agree & Continue'}).waitFor();
  assert.equal(await page.getByRole('checkbox',{name:'I agree to the Terms of Use.'}).isChecked(),false);
  await page.goto(base+'/sidepanel.html');await page.getByRole('button',{name:'Agree & Continue'}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Share',exact:true}).count(),0);
  console.log('Chrome onboarding, policy links, background denial, persistence, version renewal and side-panel gating passed.');
}finally{await context?.close();await rm(profile,{recursive:true,force:true});}
