import {chromium} from 'playwright';
import {mkdtemp,rm,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
import {acceptForTests} from './accept-for-tests.mjs';

const profile=await mkdtemp(join(tmpdir(),'zipdrop-popup-ui-'));
let context;
try{
  const extension=resolve('.output/chrome-mv3');
  context=await chromium.launchPersistentContext(profile,{
    executablePath:process.env.CHROME_PATH,headless:true,viewport:{width:350,height:600},
    ignoreDefaultArgs:['--disable-extensions'],args:[`--disable-extensions-except=${extension}`,`--load-extension=${extension}`],
  });
  const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker',{timeout:15000});
  await acceptForTests(context,worker);
  const url=new URL(worker.url()), page=await context.newPage();
  await page.goto(url.protocol+'//'+url.host+'/popup.html');
  await page.getByRole('button',{name:'Browse Files'}).waitFor();
  await mkdir('.browser-cache',{recursive:true});
  await page.screenshot({path:'.browser-cache/popup-ui.png',fullPage:true});
  const widths=[];
  for(const tab of ['Share','Receive','Convert','Compress']){
    await page.getByRole('navigation',{name:'Workspace'}).getByRole('button',{name:tab,exact:true}).click();
    const layout=await page.evaluate(()=>{
      const root=document.querySelector('.popup').getBoundingClientRect();
      const buttons=[...document.querySelectorAll('.popup-navigation button')].map(b=>b.getBoundingClientRect());
      return {width:root.width,overflow:document.documentElement.scrollWidth>innerWidth,
        sameRow:buttons.every(b=>b.top===buttons[0].top)};
    });
    widths.push(layout.width);assert.equal(layout.overflow,false);assert.equal(layout.sameRow,true);
    if(tab==='Receive')assert.equal(await page.getByRole('group',{name:'Four-character code'}).locator('input').count(),4);
  }
  assert.equal(new Set(widths).size,1);
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.getByLabel('Enable website hover actions').waitFor();
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.getByRole('navigation',{name:'Workspace'}).getByRole('button',{name:'Share'}).click();
  await page.locator('input[type=file]:not([webkitdirectory])').setInputFiles({name:'example.pdf',mimeType:'application/pdf',buffer:Buffer.from('test')});
  assert.equal(await page.getByRole('button',{name:'Upload & Share'}).isEnabled(),true);
  await page.getByRole('navigation',{name:'Workspace'}).getByRole('button',{name:'Convert'}).click();
  await page.locator('input[type=file]:not([webkitdirectory])').setInputFiles({name:'example.pdf',mimeType:'application/pdf',buffer:Buffer.from('test')});
  await page.getByRole('button',{name:'DOCX',exact:true}).waitFor();
  assert.equal(await page.locator('.orbit-input').getAttribute('draggable'),'true');
  const links=page.locator('.popup-more a');assert.equal(await links.count(),4);
  for(const link of await links.all())assert.equal(await link.getAttribute('target'),'_blank');
  console.log('Popup UI passed: four equal-width tabs, settings, receive inputs, upload, conversion orbit and website links.');
}finally{await context?.close();await rm(profile,{recursive:true,force:true});}
