/* eslint-disable @typescript-eslint/no-require-imports */
// Run against the isolated real backend and feature-enabled frontend only.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const os = require('node:os');
const JSZip = require('jszip');
const base = process.env.COLLAB_TEST_FRONTEND || 'http://127.0.0.1:3510';
const api = process.env.COLLAB_TEST_BACKEND || 'http://127.0.0.1:5517';
const focusedLocal = process.argv.includes('--focused-local');
const source = path.resolve(__dirname, '../../backend/test_docx.docx');
const output = process.env.COLLAB_TEST_OUTPUT || path.resolve(__dirname, '../../tmp-test/collaboration');
async function main() {
  fs.mkdirSync(output, { recursive: true });
  const originalHash = crypto.createHash('sha256').update(fs.readFileSync(source)).digest('hex');
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ||
    'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args:['--no-proxy-server'] });
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'zipdrop-collab-'));
  const launchGuest = () => chromium.launchPersistentContext(profile, { executablePath: process.env.CHROME_PATH ||
    'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:true, args:['--no-proxy-server'],
    viewport:{width:1440,height:900} });
  const localOnly = context => context.route('**/*', route => {
    const url = new URL(route.request().url());
    return ['localhost','127.0.0.1'].includes(url.hostname) ? route.continue() : route.abort();
  });
  const verifyMobile=async()=>{
    const mobile=await browser.newContext({viewport:{width:390,height:844}});
    try{
      await localOnly(mobile);
      const page=await mobile.newPage();
      await page.goto(base+'/editor?type=word',{waitUntil:'domcontentloaded'});
      await page.getByRole('button',{name:'Local drafts'}).click({timeout:60000});
      const modal=page.getByRole('dialog',{name:'Local drafts'});
      const box=await modal.boundingBox();
      assert(box&&box.x>=0&&box.y>=0&&box.x+box.width<=390&&box.y+box.height<=844);
      assert(Math.abs(box.x+box.width/2-195)<3);
      await page.screenshot({path:path.join(output,'local-drafts-mobile.png')});
      await page.keyboard.press('Escape');
      await modal.waitFor({state:'hidden'});
      console.log('Mobile drafts modal centered and keyboard dismissal passed.');
    }finally{await mobile.close();}
  };
  let guestContext;
  const contexts = [];
  try {
    if(process.argv.includes('--mobile-only')){await verifyMobile();return;}
    for (let i = 0; i < 3; i++) {
      const context = i === 1 ? (guestContext = await launchGuest()) : await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await context.addInitScript(() => {
        const Original = window.WebSocket;
        window.WebSocket = class extends Original {
          constructor(...args) {
            super(...args);
            if (String(args[0]).includes('/ws/collaboration')) window.__closeCollaborationSocket = () => this.close();
          }
        };
      });
      await localOnly(context);
      contexts.push(context);
    }
    let [a,b,c] = await Promise.all(contexts.map(ctx => ctx.newPage()));
    for (const [i,p] of [a,b,c].entries()) {
      p.on('pageerror', e => console.error('pageerror', i, e.message));
      p.on('console', m => { if (m.type() === 'error') console.error('console', i, m.text().slice(0,300)); });
    }
    const openPrivate = async page => {
      await page.goto(base + '/editor?type=word', { waitUntil:'domcontentloaded', timeout:120000 });
      await page.locator('.tiptap[contenteditable=true]').waitFor({ timeout:120000 });
      const chooser = page.waitForEvent('filechooser');
      await page.getByRole('button', { name:'Open file', exact:true }).click();
      await (await chooser).setFiles(source);
      await page.locator('.tiptap[contenteditable=true]').getByText('Test Document', {exact:false}).first().waitFor({timeout:60000});
    };
    const receiveOriginal = async page => {
      await page.goto(base+'/',{waitUntil:'domcontentloaded',timeout:120000});
      for (let attempt=0; attempt<5; attempt++) {
        await page.getByRole('button',{name:'Share Text',exact:true}).click();
        if (await page.locator('textarea').first().isVisible()) break;
        await page.waitForTimeout(1000);
      }
      await page.locator('textarea').first().waitFor({timeout:15000});
      await page.getByRole('button',{name:'Upload Files',exact:true}).click();
      for(let i=0;i<4;i++)await page.getByLabel('Share code character '+(i+1)+' of 4').fill(code4[i]);
      await page.getByRole('button',{name:'Receive',exact:true}).click();
      await page.getByRole('button',{name:/Open in Editor/}).waitFor({timeout:60000});
      const popup=page.waitForEvent('popup');
      await page.getByRole('button',{name:/Open in Editor/}).click();
      const editor=await popup;
      await editor.locator('.tiptap[contenteditable=true]').getByText('Test Document',{exact:false}).first().waitFor({timeout:120000});
      return editor;
    };
    await a.goto(base+'/',{waitUntil:'domcontentloaded',timeout:120000});
    for (let attempt=0; attempt<5; attempt++) {
      await a.getByRole('button',{name:'Share Text',exact:true}).click();
      if (await a.locator('textarea').first().isVisible()) break;
      await a.waitForTimeout(1000);
    }
    await a.locator('textarea').first().waitFor();
    await a.getByRole('button',{name:'Upload Files',exact:true}).click();
    const uploadChooser=a.waitForEvent('filechooser');
    await a.getByRole('button',{name:/Drag.*drop/i}).click();
    await (await uploadChooser).setFiles(source);
    await a.getByRole('button',{name:'Upload & Share'}).click();
    await a.locator('[aria-label="Share code"] .code-digit').first().waitFor({timeout:120000});
    const code4=(await a.locator('[aria-label="Share code"] .code-digit').allTextContents()).join('');
    assert.match(code4,/^[A-Z0-9]{4}$/);
    const shareCreatedAt=Date.now();
    const originalResponse=await fetch(api+'/download/'+code4+'/0');
    assert(originalResponse.ok);
    assert.equal(crypto.createHash('sha256').update(Buffer.from(await originalResponse.arrayBuffer())).digest('hex'),originalHash);
    console.log('Real four-character share created.');
    [a,c]=await Promise.all([receiveOriginal(a),receiveOriginal(c)]);
    const privateHostUrl=a.url();
    await a.getByRole('button',{name:'Collaborate',exact:true}).waitFor();
    await a.screenshot({path:path.join(output,'editor-header.png')});
    await a.getByRole('button',{name:/Local drafts/i}).click();
    await a.getByRole('dialog',{name:'Local drafts'}).waitFor();
    await a.screenshot({path:path.join(output,'local-drafts.png')});
    await a.getByRole('button',{name:'Close local drafts'}).click();
    await verifyMobile();
    const ca=a.locator('.tiptap[contenteditable=true]');
    await ca.click();await a.keyboard.press('Control+End');await a.keyboard.insertText(' BeforeCollaborationMarker');
    console.log('Host opened and edited received DOCX.');
    await a.getByRole('button',{name:'Collaborate',exact:true}).click();
    await a.getByRole('button',{name:/Create Collaboration/}).click();

    await a.getByRole('button',{name:'Create workspace'}).click();
    try {
      await Promise.race([
        a.waitForURL(url=>url.searchParams.has('live'), {timeout:120000}),
        a.getByRole('dialog').getByRole('alert').waitFor({timeout:120000}).then(async () => {
          throw Error('Workspace creation failed: ' + await a.getByRole('dialog').getByRole('alert').innerText());
        }),
      ]);
    } catch (error) {
      throw Error(error.message);
    }
    console.log('Host created workspace');
    const localStorageProtected=await a.evaluate(async () => {
      const db=await new Promise((resolve,reject)=>{
        const r=indexedDB.open('zipdrop-collaboration',2);
        r.onsuccess=()=>resolve(r.result); r.onerror=()=>reject(r.error);
      });
      const read=(store,key)=>new Promise((resolve,reject)=>{
        const r=db.transaction(store).objectStore(store).get(key);
        r.onsuccess=()=>resolve(r.result); r.onerror=()=>reject(r.error);
      });
      try {
        const id=location.pathname.split('/').pop();
        const record=await read('workspaces',id), key=await read('keys','recovery');
        return !!record?.ciphertext && !('token' in record) && !('update' in record) && key?.extractable===false;
      } finally { db.close(); }
    });
    assert(localStorageProtected,'Collaboration recovery must be encrypted in IndexedDB');
    const codeText = await a.locator('[aria-label^="Code "]').getAttribute('aria-label');
    const code = codeText.match(/\d{6}/)[0];
    await a.screenshot({path:path.join(output,'collaboration-code.png')});
    await a.getByRole('button',{name:'Close collaboration settings'}).click();
    await a.screenshot({path:path.join(output,'shared-editor.png')});
    await a.getByRole('button',{name:'Collaboration settings'}).click();
    // The isolated backend uses a 60-second share expiry. The workspace must outlive it.
    if (!focusedLocal) {
      await new Promise(resolve=>setTimeout(resolve,Math.max(0,61000-(Date.now()-shareCreatedAt))));
      const expired=await fetch(api+'/api/receive/'+code4);
      assert(!expired.ok,'Original share must be unavailable after expiry');
    }
    const privateHost=await contexts[0].newPage();
    await privateHost.goto(privateHostUrl,{waitUntil:'domcontentloaded'});
    const privateCanvas=privateHost.locator('.tiptap[contenteditable=true]');
    await privateCanvas.getByText(/BeforeCollaborationMarker/).first().waitFor({timeout:60000});
    assert(!(await privateCanvas.innerText()).includes('AliceLiveMarker'));
    await privateHost.close();
    await b.goto(base + '/editor?type=word', {waitUntil:'domcontentloaded',timeout:120000});
    await b.getByRole('button',{name:'Collaborate',exact:true}).click();
    await b.getByRole('button',{name:/Join Collaboration/}).click();
    assert(await b.getByRole('button',{name:'Join Workspace'}).isDisabled());
    await b.getByLabel('Code digit 1').fill(code);
    assert(await b.getByRole('button',{name:'Join Workspace'}).isEnabled());
    await b.getByRole('button',{name:'Join Workspace'}).click();
    await b.getByText('Waiting for host approval.').waitFor({timeout:60000});
    assert.equal(await b.locator('.tiptap[contenteditable=true]').count(), 0);
    await a.getByRole('button',{name:'Close collaboration settings'}).click();
    await a.getByLabel('Join request').getByRole('button',{name:'Accept',exact:true}).click({timeout:60000});
    await b.locator('.tiptap[contenteditable=true]').waitFor({timeout:60000});
    await a.getByRole('button',{name:'Collaboration settings'}).click();
    const allowRequests=a.getByRole('switch',{name:'Allow new join requests'});
    assert(await allowRequests.isChecked());
    await allowRequests.uncheck();
    await a.waitForFunction(() => {
      const input=document.querySelector('[role="switch"]');
      return input && !input.checked && !input.disabled;
    });
    await b.locator('.tiptap[contenteditable=true]').click();
    await b.keyboard.press('Control+End');
    await b.keyboard.insertText(' ExistingMemberWhileClosed');
    await a.locator('.tiptap[contenteditable=true]').getByText(/ExistingMemberWhileClosed/).first().waitFor({timeout:30000});
    const rejectPage=await contexts[2].newPage();
    await rejectPage.goto(base+'/editor?type=word',{waitUntil:'domcontentloaded'});
    await rejectPage.getByRole('button',{name:'Collaborate',exact:true}).click();
    await rejectPage.getByRole('button',{name:/Join Collaboration/}).click();

    const invalidCode=code==='000000'?'000001':'000000';
    await rejectPage.getByLabel('Code digit 1').fill(invalidCode);
    assert.equal(await rejectPage.getByLabel('Code digit 1').inputValue(),'0');
    // An invalid code must not create a workspace.
    await rejectPage.getByRole('button',{name:'Join Workspace'}).click();
    await rejectPage.getByRole('alert').waitFor({timeout:30000});
    await rejectPage.getByLabel('Code digit 1').fill(code);
    await rejectPage.getByRole('button',{name:'Join Workspace'}).click();
    await rejectPage.getByText('This workspace is not accepting requests.').waitFor({timeout:30000});
    await allowRequests.check();
    await a.waitForFunction(() => {
      const input=document.querySelector('[role="switch"]');
      return input && input.checked && !input.disabled;
    });
    await rejectPage.getByRole('button',{name:'Join Workspace'}).click();
    await rejectPage.getByText('Waiting for host approval.').waitFor({timeout:30000});
    await a.getByRole('button',{name:'Reject',exact:true}).click();
    await rejectPage.getByText('The host declined this request.').waitFor({timeout:30000});
    await rejectPage.close();
    const cb = b.locator('.tiptap[contenteditable=true]'), cc = c.locator('.tiptap[contenteditable=true]');
    const append = async (page, canvas, text) => {
      await canvas.click(); await page.keyboard.press('Control+End'); await page.keyboard.insertText(text);
    };
    const start = Date.now();
    await append(a,ca,' AliceLiveMarker');
    await cb.getByText(/AliceLiveMarker/).first().waitFor({timeout:30000});
    console.log('A to B latency ms', Date.now()-start);
    await append(b,cb,' BobLiveMarker');
    await ca.getByText(/BobLiveMarker/).first().waitFor({timeout:30000});
    const third=await contexts[2].newPage();
    await third.goto(base+'/editor?type=word',{waitUntil:'domcontentloaded'});
    await third.getByRole('button',{name:'Collaborate',exact:true}).click();
    await third.getByRole('button',{name:/Join Collaboration/}).click();
    await third.getByLabel('Code digit 1').fill(code);
    await third.getByRole('button',{name:'Join Workspace'}).click();
    await third.getByText('Waiting for host approval.').waitFor({timeout:30000});
    await a.getByLabel('Collaboration management').getByRole('button',{name:'Accept',exact:true}).click();
    const thirdCanvas=third.locator('.tiptap[contenteditable=true]');
    await thirdCanvas.click(); await third.keyboard.press('Control+Home');
    await third.keyboard.insertText(' ThirdGuestMarker ');
    await ca.getByText(/ThirdGuestMarker/).first().waitFor({timeout:30000});
    await a.waitForFunction(() => document.querySelectorAll('.ProseMirror-yjs-cursor').length >= 2, null, {timeout:30000});
    await a.getByRole('button',{name:'Close collaboration settings'}).click();
    await a.waitForTimeout(500);
    await a.screenshot({path:path.join(output,'live-cursors.png')});
    await third.close();
    await a.getByRole('button',{name:'Collaboration settings'}).click();
    await Promise.all([append(a,ca,' ConcurrentA'),append(b,cb,' ConcurrentB')]);
    await ca.getByText(/ConcurrentB/).first().waitFor({timeout:30000});
    await cb.getByText(/ConcurrentA/).first().waitFor({timeout:30000});
    await append(c,cc,' PrivateOnlyMarker');
    assert(!(await cc.innerText()).includes('AliceLiveMarker'));
    assert(!(await ca.innerText()).includes('PrivateOnlyMarker'));
    assert(!(await cb.innerText()).includes('PrivateOnlyMarker'));
    if (focusedLocal) {
      if (!await a.getByLabel('Collaboration management').isVisible()) await a.getByRole('button',{name:'Collaboration settings'}).click();
      await a.screenshot({path:path.join(output,'host.png')});
      await b.screenshot({path:path.join(output,'guest.png')});
      await c.screenshot({path:path.join(output,'private.png')});
      console.log('Local UI workflow, host approval, two-way editing and private isolation passed.');
      return;
    }
    // Cursor widgets are local decorations and may contain different participant names.
    const documentText = canvas => canvas.evaluate(element => {
      const copy = element.cloneNode(true);
      copy.querySelectorAll('.ProseMirror-yjs-cursor, .ProseMirror-widget').forEach(node => node.remove());
      return copy.textContent.replace(/[\u200b\u2060]/g, '');
    });
    let converged = false;
    for (let i=0; i<100; i++) {
      if (await documentText(ca) === await documentText(cb)) { converged = true; break; }
      await new Promise(resolve=>setTimeout(resolve, 150));
    }
    assert(converged, 'Shared document content must converge');
    await ca.click(); await a.keyboard.press('Control+End');
    await a.keyboard.insertText(' BoldMarker');
    for(let i=0;i<'BoldMarker'.length;i++)await a.keyboard.press('Shift+ArrowLeft');
    await a.getByRole('button',{name:'Bold (Ctrl+B)',exact:true}).click();
    try {
      await b.locator('.tiptap strong, .tiptap b').filter({hasText:'BoldMarker'}).first().waitFor({timeout:15000});
    } catch (error) {
      const around=page=>page.locator('.tiptap[contenteditable=true]').evaluateAll(nodes=>nodes.map(n=>{
        const html=n.innerHTML, pos=html.indexOf('BoldMarker');return pos<0?'marker absent':html.slice(Math.max(0,pos-180),pos+100);
      }));
      console.error('Bold diagnostic',await around(a),await around(b));
      throw error;
    }
    await contexts[0].setOffline(true);
    await a.evaluate(() => window.__closeCollaborationSocket());
    await append(a,ca,' OfflineMarker');
    await a.getByRole('status').filter({hasText:'Collaborative mode · Unsynced changes'}).waitFor({timeout:30000});
    await contexts[0].setOffline(false);
    await cb.getByText(/OfflineMarker/).first().waitFor({timeout:30000});
    await a.getByRole('status').filter({hasText:'Collaborative mode · Synced'}).waitFor({timeout:30000});
    const downloadPromise = a.waitForEvent('download');
    await a.getByRole('button',{name:/Download Latest/i}).click();
    const download = await downloadPromise;
    const zip = await JSZip.loadAsync(fs.readFileSync(await download.path()));
    const xml = await zip.file('word/document.xml').async('string');
    assert(xml.includes('OfflineMarker') && xml.includes('BobLiveMarker'));
    await a.getByLabel('Export format').selectOption('txt');
    const textDownload = a.waitForEvent('download');
    await a.getByLabel('Collaboration management').getByRole('button',{name:/Download latest/i}).click();
    const textFile = await textDownload;
    assert(textFile.suggestedFilename().endsWith('.txt'));
    assert(fs.readFileSync(await textFile.path(), 'utf8').includes('OfflineMarker'));
    await a.getByLabel('Export format').selectOption('docx');
    assert.equal(crypto.createHash('sha256').update(fs.readFileSync(source)).digest('hex'), originalHash);
    await a.screenshot({path:path.join(output,'management.png')});
    a.once('dialog',dialog=>dialog.accept());
    await a.getByLabel('Collaboration management').getByRole('button',{name:/Share Edited Copy/i}).click();
    await a.getByText(/^New sharing code: [A-Z0-9]{4}$/).waitFor({timeout:60000});
    const sharedText=await a.getByText(/^New sharing code: [A-Z0-9]{4}$/).textContent();
    const newCode=sharedText.match(/[A-Z0-9]{4}$/)[0];
    assert.notEqual(newCode,code4);
    const sharedResponse=await fetch(api+'/download/'+newCode+'/0');
    assert(sharedResponse.ok);
    const sharedZip=await JSZip.loadAsync(Buffer.from(await sharedResponse.arrayBuffer()));
    assert((await sharedZip.file('word/document.xml').async('string')).includes('OfflineMarker'));
    console.log('Edited copy shared with fresh four-character code.');
    if (!await a.getByLabel('Collaboration management').isVisible()) await a.getByRole('button',{name:'Collaboration settings'}).click();
    await a.screenshot({path:path.join(output,'host.png')});
    await b.screenshot({path:path.join(output,'guest.png')});
    await c.screenshot({path:path.join(output,'private.png')});
    await c.waitForFunction(async () => {
      const id = new URL(location.href).searchParams.get('session');
      if (!id) return false;
      return await new Promise(resolve => {
        const request = indexedDB.open('zipdrop-editing-sessions');
        request.onerror = () => resolve(false);
        request.onsuccess = () => {
          const db = request.result;
          const read = db.transaction('parts').objectStore('parts').getAll(IDBKeyRange.bound([id, ''], [id, '\uffff']));
          read.onsuccess = () => { const found = JSON.stringify(read.result).includes('PrivateOnlyMarker'); db.close(); resolve(found); };
          read.onerror = () => { db.close(); resolve(false); };
        };
      });
    }, null, {timeout:30000});
    await c.reload({waitUntil:'domcontentloaded'});
    await c.locator('.tiptap[contenteditable=true]').getByText(/PrivateOnlyMarker/).first().waitFor({timeout:60000});
    await c.getByRole('button',{name:'Local drafts'}).click();
    const resume=c.waitForEvent('popup');
    await c.getByRole('link',{name:'Resume'}).first().click();
    const resumed=await resume;
    await resumed.locator('.tiptap[contenteditable=true]').getByText(/PrivateOnlyMarker/).first().waitFor({timeout:60000});
    await resumed.close();
    await c.getByRole('button',{name:'Close local drafts'}).click();
    console.log('Private draft restored after refresh.');
    await b.reload({waitUntil:'domcontentloaded'});
    await b.locator('.tiptap[contenteditable=true]').getByText(/AliceLiveMarker/).first().waitFor({timeout:60000});
    const guestUrl = b.url();
    await guestContext.close();
    guestContext = await launchGuest(); await localOnly(guestContext);
    const restartedGuest = await guestContext.newPage();
    await restartedGuest.goto(guestUrl, {waitUntil:'domcontentloaded'});
    await restartedGuest.locator('.tiptap[contenteditable=true]').getByText(/AliceLiveMarker/).first().waitFor({timeout:60000});
    console.log('Guest access restored after Chrome restart.');
    const local=await contexts[0].newPage();
    await openPrivate(local);
    await local.getByRole('button',{name:'Collaborate',exact:true}).click();
    await local.getByRole('button',{name:/Create Collaboration/}).click();

    await local.getByRole('button',{name:'Create workspace'}).click();
    await local.waitForURL(url=>url.searchParams.has('live'),{timeout:60000});
    await local.getByLabel('Collaboration management').waitFor({timeout:30000});
    let localCode=(await local.locator('[aria-label^="Code "]').getAttribute('aria-label')).match(/\d{6}/)[0];
    const oldCode=localCode;
    for(let i=0;i<150&&(i===0||!localCode.startsWith('0'));i++){
      const previous=localCode;
      local.once('dialog',dialog=>dialog.accept());
      await local.getByRole('button',{name:'Regenerate code'}).click();
      await local.waitForFunction(value=>!document.querySelector('[aria-label="Code '+value+'"]'),previous);
      localCode=(await local.locator('[aria-label^="Code "]').getAttribute('aria-label')).match(/\d{6}/)[0];
    }
    assert.match(localCode,/^0\d{5}$/,'A genuine regenerated code should preserve a leading zero');
    const invalidated=await fetch(api+'/api/collaboration/join',{
      method:'POST',headers:{'Content-Type':'application/json',Origin:base},
      body:JSON.stringify({code:oldCode,name:'Old code test',requestToken:crypto.randomBytes(32).toString('base64url')})
    });
    assert.equal(invalidated.status,404);
    const zeroGuest=await guestContext.newPage();
    await zeroGuest.goto(base+'/editor?type=word',{waitUntil:'domcontentloaded'});
    await zeroGuest.getByRole('button',{name:'Collaborate',exact:true}).click();
    await zeroGuest.getByRole('button',{name:/Join Collaboration/}).click();

    await zeroGuest.getByLabel('Code digit 1').fill(localCode);
    await zeroGuest.getByRole('button',{name:'Join Workspace'}).click();
    await zeroGuest.getByText('Waiting for host approval.').waitFor({timeout:30000});
    await local.getByRole('button',{name:'Accept',exact:true}).click();
    await zeroGuest.locator('.tiptap[contenteditable=true]').waitFor({timeout:30000});
    await zeroGuest.close();
    await local.close();
    console.log('Three isolated Chrome contexts, concurrent editing, private isolation and refresh passed.');
  } finally {
    if (guestContext) await guestContext.close();
    await browser.close();
    if (path.dirname(profile) === path.resolve(os.tmpdir()) && path.basename(profile).startsWith('zipdrop-collab-'))
      fs.rmSync(profile, {recursive:true, force:true, maxRetries:5, retryDelay:200});
  }
}
main().catch(error => { console.error(error); process.exitCode=1; });
