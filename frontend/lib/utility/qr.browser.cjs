/* eslint-disable @typescript-eslint/no-require-imports -- Standalone browser harness. */
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const {spawn}=require("node:child_process");
const {once}=require("node:events");
const {randomBytes}=require("node:crypto");
const net=require("node:net");
const os=require("node:os");
const path = require("node:path");
const {chromium} = require("playwright");
const jsQR = require("jsqr");

const tests = [
  ["Website", {URL:"example.com/a?q=hello"}, "https://example.com/a?q=hello"],
  ["Wi-Fi", {"Network name":"Café;guest","Wi-Fi password":"x:y\\z"}, "WIFI:T:WPA;S:Café\\;guest;P:x\\:y\\\\z;;"],
  ["Text", {"Plain text":"Café 🌎"}, "Café 🌎"],
  ["Email", {Recipient:"a+b@example.com",Subject:"Hi & bye",Message:"One\nTwo"}, "mailto:a%2Bb@example.com?subject=Hi%20%26%20bye&body=One%0D%0ATwo"],
  ["SMS", {"International phone number":"+1 (415) 555-2671",Message:"Hi & bye"}, "sms:+14155552671?body=Hi%20%26%20bye"],
  ["WhatsApp", {"International phone number":"00442079460958",Message:"Hello 👋"}, "https://wa.me/442079460958?text=Hello%20%F0%9F%91%8B"],
  ["vCard", {"Full name":"Renée, PhD","International phone number":"+14155552671",Email:"name@example.com",Company:"A; B",Designation:"Writer",Website:"example.com"}, "BEGIN:VCARD\r\nVERSION:3.0\r\nN:Renée\\, PhD;;;;\r\nFN:Renée\\, PhD\r\nTEL;TYPE=CELL:+14155552671\r\nEMAIL:name@example.com\r\nORG:A\\; B\r\nTITLE:Writer\r\nURL:https://example.com/\r\nEND:VCARD\r\n"],
  ["Facebook",{URL:"https://www.facebook.com/example"},"https://www.facebook.com/example"],
  ["Instagram",{URL:"https://instagram.com/example/"},"https://instagram.com/example/"],
  ["Review",{URL:"https://example.com/reviews"},"https://example.com/reviews"],
  ["Apps",{URL:"https://play.google.com/store/apps/details?id=com.example.app"},"https://play.google.com/store/apps/details?id=com.example.app"],
  ["Video",{URL:"https://example.com/video.mp4"},"https://example.com/video.mp4"],
  ["PDF",{URL:"https://example.com/policy.pdf"},"https://example.com/policy.pdf"],
  ["Images",{URL:"https://example.com/gallery"},"https://example.com/gallery"],
  ["MP3",{URL:"https://example.com/song.mp3"},"https://example.com/song.mp3"],
  ["Event",{ "Event title":"Planning; review","Start (local time)":"2027-02-01T10:30","End (local time)":"2027-02-01T11:30",Location:"Room 1"},/^BEGIN:VCALENDAR\r\nVERSION:2\.0\r\nPRODID:-\/\/ZipDrop\/\/QR Event\/\/EN\r\nBEGIN:VEVENT\r\nUID:[a-f\d-]+@getzipdrop\.com\r\nDTSTAMP:\d{8}T\d{6}Z\r\nDTSTART:20270201T103000Z\r\nDTEND:20270201T113000Z\r\nSUMMARY:Planning\\; review\r\nLOCATION:Room 1\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n$/],
];

async function startUploadFixture(){
  const socket=net.createServer().listen(0,"127.0.0.1");
  await once(socket,"listening");
  const port=socket.address().port;
  await new Promise(resolve=>socket.close(resolve));
  const scratch=await fs.mkdtemp(path.join(os.tmpdir(),"zipdrop-qr-e2e-"));
  const backend=path.resolve(__dirname,"../../../backend/server.js");
  const child=spawn(process.execPath,[backend],{cwd:scratch,stdio:["ignore","pipe","pipe"],env:{
    ...process.env,NODE_ENV:"test",MONGO_URI:"",REQUIRE_DURABLE_STORE:"false",PORT:String(port),
    STORAGE_ROOT:path.join(scratch,"storage"),DOTENV_CONFIG_PATH:path.join(scratch,".env"),
    ENCRYPTION_MASTER_KEY:randomBytes(32).toString("base64"),MIN_FREE_DISK_BYTES:"1",SHARE_EXPIRY_MS:"12000",
  }});
  const close=async()=>{
    if(child.exitCode===null){const done=once(child,"exit");child.kill();await done;}
    await fs.rm(scratch,{recursive:true,force:true});
  };
  let ready=false;
  child.stdout.on("data",chunk=>{if(chunk.toString().includes("Server running on port"))ready=true;});
  child.stderr.resume();
  for(let attempt=0;!ready&&child.exitCode===null&&attempt<100;attempt++)await new Promise(resolve=>setTimeout(resolve,150));
  if(!ready){await close();throw new Error("Isolated upload backend did not start.");}
  return {url:`http://127.0.0.1:${port}`,close};
}

(async()=>{
  const origin=process.env.QR_TEST_ORIGIN||"http://localhost:3000";
  const artifacts=path.resolve(process.env.QR_TEST_ARTIFACTS||path.join(__dirname,"../../../tmp-test/qr-upgrade"));
  await fs.mkdir(artifacts,{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.QR_CHROME||"C:/Program Files/Google/Chrome/Application/chrome.exe"});
  let fixture;
  try {
    fixture=await startUploadFixture();
    const page=await browser.newPage({viewport:{width:1440,height:1000},timezoneId:"UTC",permissions:["clipboard-read","clipboard-write"]});
    let uploads=0;
    let latestUpload;
    await page.route("**/*",async route=>{
      const request=route.request();
      if(new URL(request.url()).pathname==="/api/upload"&&request.method()==="POST"){
        uploads++;
        const response=await route.fetch({url:fixture.url+"/api/upload"});
        latestUpload=await response.json();
        await route.fulfill({response,headers:{...response.headers(),"access-control-allow-origin":origin}});
      }else if(new URL(request.url()).pathname==="/api/upload"&&request.method()==="OPTIONS"){
        await route.fulfill({status:204,headers:{"access-control-allow-origin":origin,"access-control-allow-methods":"POST, OPTIONS"}});
      }else if(request.url().startsWith(origin+"/"))await route.continue();
      else await route.abort();
    });
    assert.equal((await page.goto(origin+"/conversion/utility-tools/qr-generator")).status(),200);
    const generator=page.getByRole("region",{name:"Content",exact:true});
    const preview=page.getByRole("img",{name:"Generated QR code"});
    const download=page.getByRole("button",{name:"Download QR Code",exact:true});
    const choose=type=>page.getByRole("button",{name:type,exact:true}).click();
    const decode=async(dataUrl,expected,size=512,transparent=false)=>{
      const image=await page.evaluate(async src=>{
        const img=new Image();img.src=src;await img.decode();
        const canvas=document.createElement("canvas");canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;
        const ctx=canvas.getContext("2d");ctx.drawImage(img,0,0);
        const alpha=ctx.getImageData(0,0,1,1).data[3];ctx.globalCompositeOperation="destination-over";
        ctx.fillStyle="white";ctx.fillRect(0,0,canvas.width,canvas.height);
        const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
        const chunks=[];for(let index=0;index<pixels.length;index+=16384)chunks.push(String.fromCharCode(...pixels.subarray(index,index+16384)));
        return {pixels:btoa(chunks.join("")),width:canvas.width,height:canvas.height,alpha};
      },dataUrl);
      assert.equal(image.width,size);assert.equal(image.height,size);
      assert.equal(image.alpha,transparent?0:255);
      const decoded=jsQR(new Uint8ClampedArray(Buffer.from(image.pixels,"base64")),image.width,image.height)?.data;
      if(expected instanceof RegExp)assert.match(decoded??"",expected);else assert.equal(decoded,expected);
    };
    const exportFile=async(format="PNG")=>{
      await page.getByLabel("Download format").selectOption(format.toLowerCase());
      const waiting=page.waitForEvent("download");await download.click();
      return fs.readFile(await (await waiting).path());
    };
    const search=page.getByLabel("Search QR types");
    await search.fill("insta");assert.equal(await page.getByRole("group",{name:"Choose QR Code Type"}).getByRole("button").count(),1);
    await search.clear();
    for(const [type,fields,expected] of (process.argv.includes("--design-only")?[]:tests)){
      await choose(type);
      for(const [label,value] of Object.entries(fields))await generator.getByLabel(label,{exact:true}).fill(value);
      await preview.waitFor();
      const png=await exportFile();
      assert.equal(png.subarray(0,8).toString("hex"),"89504e470d0a1a0a");
      await decode("data:image/png;base64,"+png.toString("base64"),expected);
      console.log("PASS PNG scan",type);
    }
    await choose("Website");
    const url=page.getByLabel("URL",{exact:true});
    await url.fill("javascript:alert(1)");
    await page.getByRole("alert").filter({hasText:"HTTP"}).waitFor();
    assert.equal(await download.isDisabled(),true);
    await url.fill("https://example.com/");
    await page.getByRole("button",{name:"Dots pattern",exact:true}).click();
    await preview.waitFor();
    await decode(await preview.getAttribute("src"),"https://example.com/");
    await page.getByRole("button",{name:"Rounded pattern",exact:true}).click();
    await page.getByRole("button",{name:"Rounded corner",exact:true}).click();
    await page.getByText("More options",{exact:true}).click();
    await page.getByLabel("Foreground",{exact:true}).fill("#005b54");
    await page.getByLabel("Transparent background").check();
    const logo=await page.evaluate(()=>{
      const canvas=document.createElement("canvas");canvas.width=canvas.height=32;
      const ctx=canvas.getContext("2d");ctx.fillStyle="#ffa500";ctx.fillRect(0,0,32,32);
      return canvas.toDataURL().split(",")[1];
    });
    await page.getByLabel("Logo (optional, up to 2 MB)",{exact:true}).setInputFiles({name:"logo.png",mimeType:"image/png",buffer:Buffer.from(logo,"base64")});
    await page.getByRole("slider",{name:/Logo width/}).waitFor();
    assert.equal(await page.getByLabel("Error correction").inputValue(),"H");
    await preview.waitFor();
    await decode(await preview.getAttribute("src"),"https://example.com/",512,true);
    const svg=await exportFile("SVG");
    assert.match(svg.toString(),/<svg/);
    assert.match(svg.toString(),/data:image\/png;base64/);
    await decode("data:image/svg+xml;base64,"+svg.toString("base64"),"https://example.com/",512,true);
    await decode("data:image/png;base64,"+(await exportFile()).toString("base64"),"https://example.com/",512,true);
    await page.getByRole("button",{name:"Copy Image"}).click();
    await page.getByText("Copied QR image.",{exact:true}).waitFor();
    await page.evaluate(()=>window.scrollTo(0,0));
    for(const width of [1440,1024,768,390]){
      await page.setViewportSize({width,height:1000});
      const bounds=await page.getByRole("region",{name:"Choose QR Code Type"}).boundingBox();
      const panel=await page.getByRole("complementary",{name:"Customize & Generate"}).boundingBox();
      assert.equal(Math.abs(panel.height-bounds.height)<2,width>900);
      const navbar=page.getByRole("banner").first();
      if(await navbar.count()){const header=await navbar.boundingBox();assert.ok(bounds.y>=header.y+header.height);}
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      assert.equal(panel.y>=bounds.y+bounds.height,width<=900);
      if(width===1440||width===390)await page.screenshot({path:path.join(artifacts,`qr-${width}.png`),fullPage:true});
    }
    await page.getByRole("button",{name:"Reset",exact:true}).click();
    assert.equal(await url.inputValue(),"https://example.com/");
    assert.equal(await page.getByRole("button",{name:"Square pattern",exact:true}).getAttribute("aria-pressed"),"true");
    await page.getByLabel("Background",{exact:true}).fill("#eef9fa");
    await page.getByRole("button",{name:"256 px",exact:true}).click();
    await preview.waitFor();
    await decode("data:image/png;base64,"+(await exportFile()).toString("base64"),"https://example.com/",256);
    assert.equal(uploads,0,"Static QR generation must not upload");
    const fixtures=[
      ["PDF","test.pdf","application/pdf",Buffer.from("%PDF-1.7\nQR fixture")],
      ["Images","test.png","image/png",Buffer.from(logo,"base64")],
      ["Video","test.mp4","video/mp4",Buffer.from("QR video upload fixture")],
      ["MP3","test.mp3","audio/mpeg",Buffer.from("QR audio upload fixture")],
      ["File","test.txt","text/plain",Buffer.from("Exact file bytes from QR test")],
    ];
    let lastDownload;
    for(const [index,[type,name,mimeType,buffer]] of fixtures.entries()){
      await choose(type);
      await page.getByRole("button",{name:"Choose File",exact:true}).click();
      if(type==="Images"){
        const transfer=await page.evaluateHandle(({name,mimeType,bytes})=>{
          const data=new DataTransfer();
          data.items.add(new File([new Uint8Array(bytes)],name,{type:mimeType}));
          return data;
        },{name,mimeType,bytes:[...buffer]});
        await page.getByRole("button",{name:/Choose a file or drop it here/}).dispatchEvent("drop",{dataTransfer:transfer});
        await transfer.dispose();
      }else await page.getByLabel("Select a file",{exact:true}).setInputFiles({name,mimeType,buffer});
      await page.getByText(name,{exact:true}).waitFor();
      assert.equal(uploads,index,"Selecting a file must not upload it");
      assert.equal(await download.isDisabled(),true);
      await page.getByRole("button",{name:"Generate QR Code",exact:true}).click();
      await preview.waitFor();
      assert.equal(uploads,index+1);
      assert.match(latestUpload.code,/^[A-Z0-9]{4}$/);
      assert.equal(await generator.locator("time").getAttribute("datetime"),latestUpload.expiresAt);
      const route="/api/download/"+latestUpload.code+"/0";
      await decode(await preview.getAttribute("src"),new RegExp("^https?://[^/]+"+route+"$"),256);
      const response=await fetch(fixture.url+route);
      assert.equal(response.status,200);
      assert.deepEqual(Buffer.from(await response.arrayBuffer()),buffer);
      lastDownload={route,expiresAt:latestUpload.expiresAt};
      await page.getByRole("button",{name:"Remove file",exact:true}).click();
      assert.equal(await download.isDisabled(),true);
      console.log("PASS explicit upload, QR decode, expiry metadata and matching file bytes",type);
    }
    await new Promise(resolve=>setTimeout(resolve,Math.max(0,Date.parse(lastDownload.expiresAt)-Date.now()+100)));
    assert.equal((await fetch(fixture.url+lastDownload.route)).status,410);
    console.log("PASS expired QR download rejected with HTTP 410");
    console.log("PASS invalid URL, styled/logo PNG and SVG, transparency, clipboard, reset, and four responsive widths");
  } finally {await browser.close();await fixture?.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
