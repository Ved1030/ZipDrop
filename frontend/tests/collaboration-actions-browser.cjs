/* eslint-disable @typescript-eslint/no-require-imports */
// Run against an isolated collaboration test deployment, never production.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const JSZip = require('jszip');
const {Document, Paragraph, TextRun, Table, TableRow, TableCell, ImageRun, Packer} = require('docx');
const base = process.env.COLLAB_TEST_FRONTEND || 'http://127.0.0.1:3510';
const api = process.env.COLLAB_TEST_BACKEND || 'http://127.0.0.1:5517';
async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ||
    'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--no-proxy-server', '--ignore-certificate-errors',
      ...(process.env.COLLAB_TEST_PRODUCTION ? ['--host-resolver-rules=MAP www.getzipdrop.com 127.0.0.1:3510',
        '--disable-features=LocalNetworkAccessChecks,PrivateNetworkAccessSendPreflights'] : [])] });
  const contexts = await Promise.all([0, 1].map(() => browser.newContext({ ignoreHTTPSErrors: true })));
  const [host, guest] = await Promise.all(contexts.map(c => c.newPage()));
  const frames = [[],[]];
  for (const [i,page] of [host,guest].entries()) page.on('websocket', ws => {
    if (!ws.url().includes('/ws/collaboration')) return;
    for (const [event,direction] of [['framesent','out'],['framereceived','in']]) ws.on(event, frame => {
      try { const msg=JSON.parse(String(frame.payload)); frames[i].push(direction+':'+msg.type); } catch {}
    });
  });
  if (process.env.COLLAB_TEST_PRODUCTION) for (const context of contexts) await context.route('**/*', route => {
    const url = new URL(route.request().url());
    return ['www.getzipdrop.com','127.0.0.1','localhost'].includes(url.hostname) ? route.continue() : route.abort();
  });
  const panel = page => page.getByLabel('Collaboration management');
  const openPanel = async page => { if (!await panel(page).isVisible()) await page.getByRole('button', {name:'Collaboration settings',exact:true}).click(); };
  const canvas = page => page.locator('.tiptap[contenteditable=true]');
  const acceptDialog = page => page.once('dialog', d => d.accept());
  const savePrivate = async page => {
    await page.getByRole('button',{name:'Save locally',exact:true}).click();
    await page.getByLabel('Document name').fill('Private collaboration copy');
    await page.getByRole('button',{name:'Save & Continue'}).click();
    await page.getByText('Saved locally',{exact:true}).first().waitFor();
  };
  const verifyDocx = async download => {
    const zip = await JSZip.loadAsync(fs.readFileSync(await (await download).path()));
    const xml = await zip.file('word/document.xml').async('string');
    assert(xml.includes('GuestActionMarker') && xml.includes('HostActionMarker'));
    assert(xml.includes('<w:tbl') && xml.includes('<w:b'), 'Table and bold formatting must survive export');
    assert(Object.keys(zip.files).some(name=>name.startsWith('word/media/')&&!zip.files[name].dir), 'Image must survive export');
  };
  try {
    await host.goto(base + '/editor?type=word');
    await canvas(host).waitFor({timeout:120000});
    const chooser = host.waitForEvent('filechooser');
    await host.getByRole('button',{name:'Open file',exact:true}).click();
    const image=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');
    const fixture=await Packer.toBuffer(new Document({title:'Collaboration test',sections:[{children:[
      new Paragraph({children:[new TextRun({text:'Test Document',bold:true})]}),
      new Table({rows:[new TableRow({children:[new TableCell({children:[new Paragraph('Table cell')]})]})]}),
      new Paragraph({children:[new ImageRun({type:'png',data:image,transformation:{width:32,height:32}})]})
    ]}]}));
    await (await chooser).setFiles({name:'Actions.docx',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',buffer:fixture});
    await canvas(host).getByText(/Test Document/).first().waitFor({timeout:60000});
    await canvas(host).click(); await host.keyboard.press('Control+End'); await host.keyboard.insertText(' HostActionMarker');
    await host.getByRole('button',{name:'Collaborate',exact:true}).click();
    await host.getByRole('button',{name:/Create Collaboration/}).click();
    await host.getByRole('button',{name:'Create workspace'}).click();
    await host.waitForURL(url=>url.searchParams.has('live'),{timeout:60000});
    await panel(host).waitFor();
    const code = (await host.locator('[aria-label^="Code "]').getAttribute('aria-label')).match(/\d{6}/)[0];
    await guest.goto(base + '/editor?type=word');
    await guest.getByRole('button',{name:'Collaborate',exact:true}).click();
    await guest.getByRole('button',{name:/Join Collaboration/}).click();
    await guest.getByLabel('Code digit 1').fill(code);
    await guest.getByRole('button',{name:'Join Workspace'}).click();
    await guest.getByText(/Waiting for host approval/).waitFor();
    await panel(host).getByRole('button',{name:'Accept',exact:true}).click();
    await canvas(guest).waitFor();
    await canvas(guest).click(); await guest.keyboard.press('Control+End'); await guest.keyboard.insertText(' GuestActionMarker');
    await canvas(host).getByText(/GuestActionMarker/).first().waitFor();
    await host.getByRole('status').filter({hasText:'Synced'}).first().waitFor();
    if (process.argv.includes('--reproduce')) {
      acceptDialog(host); await panel(host).getByRole('button',{name:/End Collaboration/}).click();
      await host.getByRole('status').filter({hasText:'Collaboration ended successfully'}).waitFor();
      assert.equal(await panel(host).count(),0,'Ended workspace still shows management');
      return;
    }
    await host.getByRole('button',{name:'Download',exact:true}).click();
    const toolbarDownload = host.waitForEvent('download');
    await host.getByRole('menuitem',{name:'Download as DOCX'}).click();
    await verifyDocx(toolbarDownload);
    const downloaded = host.waitForEvent('download');
    await panel(host).getByRole('button',{name:/Download Latest/}).click();
    await verifyDocx(downloaded);
    console.log('Latest DOCX download verified.');
    acceptDialog(host); await host.getByRole('button',{name:'Share edited copy',exact:true}).click();
    await panel(host).getByText(/^New sharing code: [A-Za-z0-9]{4}$/).waitFor({timeout:15000});
    const verifyShare = async () => {
      const message=await panel(host).getByText(/^New sharing code: [A-Za-z0-9]{4}$/).innerText();
      const sharedCode=message.slice(-4);
      const response=await contexts[0].request.get(api+'/download/'+sharedCode+'/0');
      assert(response.ok());
      const shared=await JSZip.loadAsync(await response.body());
      assert((await shared.file('word/document.xml').async('string')).includes('GuestActionMarker'));
      return sharedCode;
    };
    const firstCode=await verifyShare();
    acceptDialog(host); await panel(host).getByRole('button',{name:'Share Edited Copy'}).click();
    await host.waitForFunction(previous=>!document.body.textContent.includes('New sharing code: '+previous),firstCode);
    await panel(host).getByText(/^New sharing code: [A-Za-z0-9]{4}$/).waitFor({timeout:60000});
    assert.notEqual(await verifyShare(),firstCode);
    console.log('Toolbar and panel sharing generated codes.');
    const guestUrl=guest.url();
    await openPanel(guest);
    await panel(guest).getByRole('button',{name:'Create Private Copy'}).click();
    await guest.getByRole('dialog',{name:'Save your document'}).waitFor();
    await guest.getByLabel('Document name').fill('Private collaboration copy');
    await guest.getByRole('button',{name:'Save & Continue'}).click();
    await guest.waitForURL(url=>url.searchParams.has('session'));
    await canvas(guest).waitFor(); await canvas(guest).click(); await guest.keyboard.press('Control+End');
    await guest.keyboard.insertText(' PrivateIsolationMarker');
    assert(!(await canvas(host).innerText()).includes('PrivateIsolationMarker'));
    await guest.goto(guestUrl); await canvas(guest).waitFor(); await openPanel(guest);
    acceptDialog(guest); await panel(guest).getByRole('button',{name:'Leave',exact:true}).click();
    await guest.getByRole('button',{name:'Collaborate',exact:true}).first().waitFor();
    await panel(host).getByText('Participants (1)').waitFor();
    assert(await canvas(host).isVisible());
    console.log('Private copy isolation and guest leave verified.');
    await guest.goto(base+'/editor?type=word');
    await guest.getByRole('button',{name:'Collaborate',exact:true}).click();
    await guest.getByRole('button',{name:/Join Collaboration/}).click();
    await guest.getByLabel('Code digit 1').fill(code);
    await guest.getByRole('button',{name:'Join Workspace'}).click();
    await guest.getByText(/Waiting for host approval/).waitFor();
    await panel(host).getByRole('button',{name:'Accept',exact:true}).click();
    await canvas(guest).waitFor();
    acceptDialog(host); await panel(host).getByRole('button',{name:/Remove/}).click();
    await guest.getByRole('button',{name:'Collaborate',exact:true}).first().waitFor({timeout:15000});
    await host.getByText('Participants (1)').waitFor();
    await guest.reload(); await guest.getByRole('button',{name:'Collaborate',exact:true}).first().waitFor({timeout:15000});
    console.log('Removal and rejected reconnect verified.');
    await guest.goto(base+'/editor?type=word');
    await guest.getByRole('button',{name:'Collaborate',exact:true}).click();
    await guest.getByRole('button',{name:/Join Collaboration/}).click();
    await guest.getByLabel('Code digit 1').fill(code);
    await guest.getByRole('button',{name:'Join Workspace'}).click();
    await guest.getByText(/Waiting for host approval/).waitFor();
    await panel(host).getByRole('button',{name:'Accept',exact:true}).click();
    await canvas(guest).waitFor(); await openPanel(guest);
    acceptDialog(host); await panel(host).getByRole('button',{name:/End Collaboration/}).click();
    for(const page of [host,guest]){
      await page.getByRole('status').filter({hasText:'Collaboration ended successfully'}).waitFor();
      await page.getByRole('button',{name:'Collaborate',exact:true}).first().waitFor();
      assert.equal(await panel(page).count(),0);
      assert((await canvas(page).innerText()).includes('GuestActionMarker'));
    }
    await savePrivate(host);
    await host.getByRole('button',{name:'Collaborate',exact:true}).first().click();
    await host.getByRole('button',{name:/Create Collaboration/}).click();
    await host.getByRole('button',{name:'Create workspace'}).click();
    await panel(host).getByLabel(/^Code /).waitFor();
    const nextCode=(await panel(host).getByLabel(/^Code /).getAttribute('aria-label')).match(/\d{6}/)[0];
    assert.notEqual(nextCode,code);
    await guest.goto(base+'/editor?type=word');
    await guest.getByRole('button',{name:'Collaborate',exact:true}).first().click();
    await guest.getByRole('button',{name:/Join Collaboration/}).click();
    await guest.getByLabel('Code digit 1').fill(nextCode);
    await guest.getByRole('button',{name:'Join Workspace'}).click();
    await guest.getByText(/Waiting for host approval/).waitFor();
    await panel(host).getByRole('button',{name:'Accept',exact:true}).click();
    await canvas(guest).waitFor();
    const invalid=await contexts[0].request.post(api+'/api/collaboration/join',{
      headers:{Origin:base},data:{code,requestToken:require('node:crypto').randomBytes(32).toString('base64url')}
    });
    assert.equal(invalid.status(),404);
    console.log('Host end and terminal state verified.');
  } catch (error) {
    for (const page of [host,guest]) console.error('ACTION_DIAGNOSTIC',page.url(),frames[page===host?0:1].slice(-50),
      (await page.locator('body').innerText().catch(()=>'' )).slice(-3500));
    throw error;
  } finally { await Promise.all(contexts.map(c=>c.close())); await browser.close(); }
}
main().catch(e=>{console.error(e);process.exitCode=1;});

