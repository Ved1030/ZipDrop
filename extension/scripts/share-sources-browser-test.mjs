import { chromium } from 'playwright';
import { unzipSync } from 'fflate';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { acceptForTests } from './accept-for-tests.mjs';

const profile=await mkdtemp(join(resolve('.browser-cache'),'sources-'));
const temp=await mkdtemp(join(tmpdir(),'zipdrop-sources-'));
const folder=join(temp,'Project');
await mkdir(join(folder,'nested'),{recursive:true});
await writeFile(join(folder,'nested','notes.txt'),'folder bytes');
const hash=b=>createHash('sha256').update(b).digest('hex');
const sessions=new Map();let seq=0,uploaded=[],text='';
const server=createServer(async(req,res)=>{
  res.setHeader('Access-Control-Allow-Origin','*');res.setHeader('Access-Control-Allow-Headers','*');
  res.setHeader('Access-Control-Allow-Methods','GET,POST,DELETE,OPTIONS');
  if(req.method==='OPTIONS'){res.end();return;}
  const path=new URL(req.url,'http://localhost').pathname;
  const chunks=[];for await(const chunk of req)chunks.push(chunk);const bytes=Buffer.concat(chunks);
  const json=data=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(data));};
  if(path==='/imports/url'){
    assert.equal(JSON.parse(bytes).url,'https://example.com/sample.txt');
    res.setHeader('X-Import-Filename','sample.txt');res.setHeader('Content-Type','text/plain');res.end('remote bytes');return;
  }
  if(path==='/api/share-text'){text=JSON.parse(bytes).text;return json({code:'TX12'});}
  if(path==='/api/receive/TX12')return json({type:'text',text});
  if(path==='/api/upload-session'){
    const files=JSON.parse(bytes).files,id=String(++seq);sessions.set(id,{files,parts:files.map(()=>[])});
    return json({sessionId:id,uploadToken:'test',files:files.map((f,index)=>({index,chunkCount:f.chunkCount}))});
  }
  const chunk=/^\/api\/upload-standard-chunk\/(\d+)\/(\d+)\/(\d+)$/.exec(path);
  if(chunk){sessions.get(chunk[1]).parts[Number(chunk[2])].push(bytes);return json({ok:true});}
  const final=/^\/api\/upload-finalize\/(\d+)$/.exec(path);
  if(final){
    const s=sessions.get(final[1]);uploaded=s.files.map((f,i)=>({name:f.fileName,bytes:Buffer.concat(s.parts[i])}));
    return json({code:'AB12',files:uploaded.map((f,i)=>({file_name:f.name,file_size:f.bytes.length,file_url:'/download/AB12/'+i}))});
  }
  res.statusCode=404;json({error:'Not found'});
});
let context;
try{
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(18765,'127.0.0.1',resolve);});
  const extension=resolve('.output/chrome-mv3');
  context=await chromium.launchPersistentContext(profile,{executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,ignoreDefaultArgs:['--disable-extensions'],args:['--disable-extensions-except='+extension,'--load-extension='+extension]});
  const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
  await acceptForTests(context,worker);
  const u=new URL(worker.url()),base=u.protocol+'//'+u.host;
  const page=await context.newPage();
  for(const route of ['popup.html','sidepanel.html']){
    await page.goto(base+'/'+route);
    await page.getByRole('button',{name:'Google Drive'}).click();
    await page.getByText('Google Drive is not configured for this extension build.').waitFor();
    await page.getByRole('button',{name:'Close',exact:true}).click();
    await page.getByRole('button',{name:'From URL'}).click();
    await page.getByLabel('File URL').fill('https://example.com/sample.txt');
    await page.getByRole('button',{name:'Import File'}).click();
    await page.getByText('sample.txt',{exact:true}).waitFor();
    const picker=page.waitForEvent('filechooser');
    await page.getByRole('button',{name:'Files',exact:true}).click();
    await (await picker).setFiles({name:'local.txt',mimeType:'text/plain',buffer:Buffer.from('local bytes')});
    await page.getByText('2 files selected').waitFor();
    const folderPicker=page.waitForEvent('filechooser');
    await page.getByRole('button',{name:'Folder',exact:true}).click();
    await (await folderPicker).setFiles(folder);
    await page.getByText('Project.zip',{exact:true}).waitFor();
    await page.getByRole('button',{name:'Upload & Share'}).click();
    await page.getByText('AB12',{exact:true}).waitFor({timeout:20000});
    assert.deepEqual(uploaded.map(f=>f.name),['sample.txt','local.txt','Project.zip']);
    assert.deepEqual(uploaded.slice(0,2).map(f=>hash(f.bytes)),[hash('remote bytes'),hash('local bytes')]);
    assert.equal(Buffer.from(unzipSync(uploaded[2].bytes)['Project/nested/notes.txt']).toString(),'folder bytes');
    await page.getByRole('tab',{name:'Share Text'}).click();
    await page.getByPlaceholder('Paste your text here...').fill('Hello from ZipDrop');
    await page.getByRole('button',{name:'Share Text',exact:true}).click();
    await page.getByText('TX12',{exact:true}).waitFor();
    await page.getByRole('navigation').getByRole('button',{name:'Receive'}).click();
    for(const [i,c] of [...'TX12'].entries())await page.getByLabel('Code character '+(i+1)).fill(c);
    await page.getByRole('button',{name:'Receive',exact:true}).last().click();
    await page.getByText('Hello from ZipDrop',{exact:true}).waitFor();
  }
  console.log('Unpacked Chrome: popup and side panel URL + local mixed sharing, SHA-256, text sharing and receiving, and Drive configuration state passed against local test API.');
}finally{await context?.close();server.close();await rm(profile,{recursive:true,force:true});await rm(temp,{recursive:true,force:true});}
