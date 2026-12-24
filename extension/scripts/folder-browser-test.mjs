import { chromium } from "playwright";
import { unzipSync } from "fflate";
import { createServer } from "node:http";
import { createHash, randomBytes } from "node:crypto";
import { mkdtemp, mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";
import { acceptForTests } from "./accept-for-tests.mjs";

const temp=await mkdtemp(join(tmpdir(),"zipdrop-folder-test-"));
const profile=await mkdtemp(join(process.cwd(),".browser-cache","fz-"));
const root=join(temp,"Project Files"), other=join(temp,"Other");
await mkdir(join(root,"Images","Empty"),{recursive:true});
await mkdir(join(other,"Nested"),{recursive:true});
const expected={"Report.pdf":Buffer.from("pdf data"),"Images/Logo.png":Buffer.from([0,1,2,255]),"Images/Photo.jpg":Buffer.from("photo")};
for(const [path,bytes] of Object.entries(expected))await writeFile(join(root,...path.split("/")),bytes);
await writeFile(join(other,"Nested","Report.pdf"),"other");
const loose=join(temp,"loose.txt");await writeFile(loose,"loose");
const large=join(temp,"Cancel Folder");await mkdir(large);await writeFile(join(large,"random.bin"),randomBytes(16*1024*1024));
const uploads=[],sessions=new Map();let nextSession=0;
const hash=b=>createHash("sha256").update(b).digest("hex");
const server=createServer(async(req,res)=>{
  res.setHeader("Access-Control-Allow-Origin","*");
  res.setHeader("Access-Control-Allow-Headers","*");
  res.setHeader("Access-Control-Allow-Methods","POST, OPTIONS");
  if(req.method==="OPTIONS"){res.end();return;}
  const requestPath=new URL(req.url,"http://localhost").pathname;
  if(requestPath==="/api/receive/AB12"){
    res.setHeader("Content-Type","application/json");
    res.end(JSON.stringify({type:"files",files:uploads.at(-1).map((f,i)=>({file_name:f.name,file_size:f.bytes.length,file_url:"/download/AB12/"+i}))}));return;
  }
  const download=/^\/download\/AB12\/(\d+)$/.exec(requestPath);
  if(download){
    const file=uploads.at(-1)[Number(download[1])];
    res.setHeader("Content-Type","application/zip");
    res.setHeader("Content-Disposition","attachment; filename*=UTF-8''"+encodeURIComponent(file.name));
    res.end(file.bytes);return;
  }
  const chunks=[];for await(const c of req)chunks.push(c);
  const path=new URL(req.url,"http://localhost").pathname,body=Buffer.concat(chunks);
  const json=data=>{res.setHeader("Content-Type","application/json");res.end(JSON.stringify(data));};
  if(path==="/api/upload-session"){
    const files=JSON.parse(body).files,id=String(++nextSession);
    sessions.set(id,{files,parts:files.map(()=>[])});
    return json({sessionId:id,uploadToken:"test",files:files.map((f,index)=>({index,chunkCount:f.chunkCount}))});
  }
  const chunk=/^\/api\/upload-standard-chunk\/(\d+)\/(\d+)\/(\d+)$/.exec(path);
  if(chunk){sessions.get(chunk[1]).parts[Number(chunk[2])][Number(chunk[3])]=body;return json({ok:true});}
  const final=/^\/api\/upload-finalize\/(\d+)$/.exec(path);
  if(final){
    const s=sessions.get(final[1]),files=s.files.map((f,i)=>({name:f.fileName,bytes:Buffer.concat(s.parts[i])}));
    uploads.push(files);return json({code:"AB12",files:files.map((f,i)=>({file_name:f.name,file_size:f.bytes.length,file_url:"/download/AB12/"+i}))});
  }
  if(path!=="/api/upload"){res.statusCode=404;res.end();return;}
  try{
    const form=await new Response(body,{headers:{"Content-Type":req.headers["content-type"]}}).formData();
    const files=await Promise.all(form.getAll("files").map(async f=>({name:f.name,bytes:Buffer.from(await f.arrayBuffer())})));
    uploads.push(files);
    res.setHeader("Content-Type","application/json");
    res.end(JSON.stringify({code:"AB12",files:files.map((f,i)=>({file_name:f.name,file_size:f.bytes.length,file_url:"/download/AB12/"+i}))}));
  }catch(e){res.statusCode=500;res.end(JSON.stringify({error:String(e)}));}
});
function verifyZip(file,includeEmpty=false){
  assert.equal(file.name,"Project Files.zip");
  const entries=unzipSync(file.bytes);
  for(const [path,bytes] of Object.entries(expected))assert.equal(hash(entries["Project Files/"+path]),hash(bytes));
  if(includeEmpty)assert.ok("Project Files/Images/Empty/" in entries);
  assert.ok(Object.keys(entries).every(p=>p.startsWith("Project Files/")));
}
async function cancelPreparation(page){
  await page.evaluate(()=>{
    window.__folderCancelled=false;
    const observer=new MutationObserver(()=>{
      const button=[...document.querySelectorAll("button")].find(b=>b.textContent.trim()==="Cancel preparation");
      if(button){observer.disconnect();window.__folderCancelled=true;button.click();}
    });
    observer.observe(document.body,{childList:true,subtree:true});
  });
  await page.locator("input[webkitdirectory]").setInputFiles(large);
  await page.waitForFunction(()=>window.__folderCancelled===true);
  await page.getByRole("button",{name:"Cancel preparation"}).waitFor({state:"detached"});
  assert.equal(await page.getByText("Cancel Folder.zip",{exact:true}).count(),0);
}
let context;
try{
  await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(18765,"127.0.0.1",resolve);});
  const extension=resolve(".output/chrome-mv3");
  context=await chromium.launchPersistentContext(profile,{executablePath:process.env.CHROME_PATH,
    headless:true,ignoreDefaultArgs:["--disable-extensions"],args:[`--disable-extensions-except=${extension}`,`--load-extension=${extension}`]});
  const worker=context.serviceWorkers()[0]||await context.waitForEvent("serviceworker");
  await acceptForTests(context,worker);
  const u=new URL(worker.url()),base=u.protocol+"//"+u.host;
  const page=await context.newPage();
  await page.route("**/api/upload",route=>route.continue({url:"http://127.0.0.1:18765/api/upload"}));
  await page.route("**/api/receive/AB12",route=>route.continue({url:"http://127.0.0.1:18765/api/receive/AB12"}));
  await context.route("**/download/AB12/**",route=>route.continue({url:route.request().url().replace(/^https?:\/\/[^/]+/,"http://127.0.0.1:18765")}));
  await page.goto("http://127.0.0.1:3100",{waitUntil:"domcontentloaded"});
  await page.locator("input[webkitdirectory]").setInputFiles(root);
  await page.getByText("Project Files.zip",{exact:true}).waitFor({timeout:30000});
  await page.locator('input[type="file"]:not([webkitdirectory])').first().setInputFiles(loose);
  await page.getByRole("button",{name:"Upload & Share"}).click();
  await page.getByLabel("Share code",{exact:true}).waitFor({timeout:30000});
  assert.equal(uploads.at(-1).length,2);
  verifyZip(uploads.at(-1).find(f=>f.name.endsWith(".zip")));
  await page.goto(base+"/popup.html");
  await page.getByRole("navigation").getByRole("button",{name:"Receive"}).click();
  for(const [i,c] of [..."AB12"].entries())await page.getByLabel("Code character "+(i+1)).fill(c);
  await page.getByRole("button",{name:"Receive",exact:true}).last().click();
  await page.getByText("Project Files.zip",{exact:true}).waitFor();
  assert.equal(await page.locator(".received-file-card").count(),2);
  await page.goto("http://127.0.0.1:3100",{waitUntil:"domcontentloaded"});
  const webCdp=await context.newCDPSession(page),dropArea=page.locator(".universal-drop");
  await dropArea.scrollIntoViewIfNeeded();
  const webBox=await dropArea.boundingBox(),webDrag={items:[],files:[root,loose],dragOperationsMask:1};
  for(const type of ["dragEnter","dragOver","drop"])await webCdp.send("Input.dispatchDragEvent",{type,x:webBox.x+20,y:webBox.y+20,data:webDrag});
  await page.getByText("Project Files.zip",{exact:true}).waitFor({timeout:30000});
  await page.getByRole("button",{name:"Upload & Share"}).click();
  await page.getByLabel("Share code",{exact:true}).waitFor({timeout:30000});
  verifyZip(uploads.at(-1).find(f=>f.name==="Project Files.zip"),true);
  await page.goto("http://127.0.0.1:3100",{waitUntil:"domcontentloaded"});
  await cancelPreparation(page);

  for(const view of ["popup.html","sidepanel.html"]){
    await page.goto(base+"/"+view);
    await cancelPreparation(page);
    await page.locator("input[webkitdirectory]").setInputFiles(root);
    await page.getByText("Project Files.zip",{exact:true}).waitFor({timeout:30000});
    await page.locator("input[webkitdirectory]").setInputFiles(other);
    await page.getByText("Other.zip",{exact:true}).waitFor({timeout:30000});
    await page.locator('input[type="file"]:not([webkitdirectory])').first().setInputFiles(loose);
    await page.getByRole("button",{name:"Upload & Share"}).click();
    try{await page.getByText("AB12",{exact:true}).waitFor({timeout:15000});}
    catch(error){console.error(view,await page.locator("body").innerText(), "mock uploads:",uploads.length,"sessions:",sessions.size);throw error;}
    assert.equal(uploads.at(-1).length,3);
    verifyZip(uploads.at(-1).find(f=>f.name==="Project Files.zip"));
    assert.equal(hash(unzipSync(uploads.at(-1).find(f=>f.name==="Other.zip").bytes)["Other/Nested/Report.pdf"]),hash(Buffer.from("other")));
  }
  // CDP supplies real filesystem entries, including an empty directory.
  await page.goto(base+"/sidepanel.html");
  const cdp=await context.newCDPSession(page);
  const box=await page.locator("section").first().boundingBox();
  const drag={items:[],files:[root],dragOperationsMask:1};
  for(const type of ["dragEnter","dragOver","drop"])await cdp.send("Input.dispatchDragEvent",{type,x:box.x+20,y:box.y+20,data:drag});
  await page.getByText("Project Files.zip",{exact:true}).waitFor({timeout:30000});
  await page.getByRole("button",{name:"Upload & Share"}).click();
  await page.getByText("AB12",{exact:true}).waitFor({timeout:30000});
  assert.equal(uploads.at(-1).length,1);verifyZip(uploads.at(-1)[0],true);
  await page.goto("http://127.0.0.1:3100",{waitUntil:"domcontentloaded"});
  for(const [i,c] of [..."AB12"].entries())await page.getByLabel("Share code character "+(i+1)+" of 4").fill(c,{force:true});
  await page.locator("#btn-receive").click();
  await page.getByText("Project Files.zip",{exact:true}).waitFor({timeout:30000});
  const downloadPromise=page.waitForEvent("download");
  await page.getByRole("link",{name:"Download",exact:true}).click();
  const saved=await downloadPromise;
  assert.equal(saved.suggestedFilename(),"Project Files.zip");
  const downloaded=await readFile(await saved.path());
  assert.equal(hash(downloaded),hash(uploads.at(-1)[0].bytes));
  console.log("Website and unpacked extension popup/side panel: folder picker, mixed files, multiple folders, real directory drop, ZIP contents, cross-view receive and download integrity passed against local mock uploads.");
}finally{await context?.close();server.close();await rm(temp,{recursive:true,force:true});await rm(profile,{recursive:true,force:true});}
