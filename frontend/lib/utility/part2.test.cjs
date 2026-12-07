/* eslint-disable @typescript-eslint/no-require-imports -- The test harness loads TypeScript through a CommonJS hook. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const {createHash} = require("node:crypto");
const {test} = require("node:test");
const ts = require("typescript");
require.extensions[".ts"] = (module, filename) => {
  module._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS},
  }).outputText,filename);
};
const {HASH_LIMIT,hashAlgorithms,hashFile}=require("./hashing.ts");
const {inspectFileType}=require("./fileType.ts");
const {inspectMetadata,cleanJpeg,METADATA_LIMIT}=require("./metadata.ts");
const {readZipDirectory,readZipProperty}=require("./zipDirectory.ts");
const {qrPayload,generateQr,defaultQrSettings,qrRuns}=require("./qr.ts");
const jsQR=require("jsqr");
const fixtures=require("./part2-fixtures.cjs");
const file=(bytes,name)=>new File([bytes],name);

test("all five hashes match Node crypto, including empty and binary inputs",async()=>{
  for(const bytes of [Buffer.alloc(0),Buffer.from("abc"),fixtures.binary,Buffer.alloc(2_200_000,255)]){
    const digest=await hashFile(file(bytes,"file.bin"),[...hashAlgorithms],()=>{});
    assert.deepEqual(digest,hashAlgorithms.map(name=>[name,createHash(name.replace("-","")).update(bytes).digest("hex")]));
  }
  await assert.rejects(hashFile({size:HASH_LIMIT+1},["SHA-256"],()=>{}),/500 MB/);
  await assert.rejects(hashFile(file(fixtures.binary,"a"),[],()=>{}),/Select at least/);
});

test("500 MB hashing reads only bounded chunks and reports progress",async t=>{
  const size=HASH_LIMIT;
  const block=new Blob([Buffer.alloc(1024*1024,23)]);
  const chunks=Array.from({length:Math.ceil(size/block.size)},()=>block);
  const source=new Blob(chunks).slice(0,size);
  let progressed=0,largest=0;
  const fixture={size, slice(start,end){const chunk=source.slice(start,end);largest=Math.max(largest,chunk.size);return chunk;}};
  const start=performance.now();
  const digest=await hashFile(fixture,["SHA-256"],value=>{assert.ok(value>=progressed);progressed=value;});
  const seconds=(performance.now()-start)/1000;
  const reference=createHash("sha256");
  for(let offset=0;offset<size;offset+=block.size) reference.update(Buffer.alloc(Math.min(block.size,size-offset),23));
  assert.equal(digest[0][1],reference.digest("hex"));
  assert.equal(progressed,size);
  assert.equal(largest,2*1024*1024);
  t.diagnostic(`500 MB SHA-256: ${seconds.toFixed(2)} s; largest read ${largest} bytes`);
});

test("signature detection compares extensions and inspects bounded ZIP directories",async()=>{
  const items=[
    [fixtures.png,"sample.png","png","Matches"],[fixtures.jpeg,"sample.jpeg","jpg","Matches"],
    [fixtures.png,"renamed.pdf","png","Mismatch"],[await fixtures.pdf(),"document.pdf","pdf","Matches"],
    [Buffer.from("plain text"),"sample.txt",undefined,"Unknown"],[Buffer.alloc(0),"empty",undefined,"Unknown"],
    [fixtures.binary,"sample.dat",undefined,"Unknown"],
  ];
  for(const kind of ["zip","docx","xlsx","pptx","apk"])items.push([await fixtures.zip(kind),`example.${kind}`,kind,"Matches"]);
  for(const [bytes,name,extension,comparison] of items){
    const result=await inspectFileType(file(bytes,name));
    assert.equal(result.ext,extension,name);assert.equal(result.comparison,comparison,name);
  }
  let read=0;
  const synthetic={name:"large.pdf",size:4_000_000_000,slice(start,end){
    assert.equal(start,0);read=end-start;return new Blob([Buffer.from("%PDF-1.7\n")]);}};
  assert.equal((await inspectFileType(synthetic)).ext,"pdf");assert.equal(read,8192);
});

test("metadata includes genuine EXIF, GPS, PDF and DOCX fields and cleans a safe JPEG",async()=>{
  const source=file(fixtures.withExif(),"gps.jpg");
  const image=await inspectMetadata(source);
  assert.equal(image.fields.find(({key})=>key==="Make").value,"TestCam");
  assert.ok(image.fields.some(field=>field.gps));
  assert.equal(image.canClean,true);
  const cleaned=await cleanJpeg(source);
  assert.deepEqual(Buffer.from(await cleaned.arrayBuffer()),fixtures.jpeg);
  assert.ok(!(await inspectMetadata(cleaned)).fields.some(field=>field.gps));
  assert.equal((await inspectMetadata(file(fixtures.withExif(6),"rotated.jpg"))).canClean,false);
  assert.equal((await inspectMetadata(file(fixtures.withExif(1,true),"credential.jpg"))).canClean,false);
  assert.equal((await inspectMetadata(file(fixtures.png,"sample.png"))).fields.find(field=>field.key==="dimensions").value,"1 × 1 px");
  const pdf=await inspectMetadata(file(await fixtures.pdf(),"document.pdf"));
  assert.equal(pdf.fields.find(field=>field.key==="Title").value,"Reference PDF");assert.equal(pdf.canClean,false);
  const docx=await inspectMetadata(file(await fixtures.zip("docx"),"document.docx"));
  assert.equal(docx.fields.find(field=>field.key==="title").value,"Example & Co.");
  assert.equal(docx.fields.find(field=>field.key==="Application").value,"Test Office");assert.equal(docx.canClean,false);
  await assert.rejects(inspectMetadata(file(await fixtures.pdf(true),"compressed.pdf")),/compressed structural/);
  await assert.rejects(inspectMetadata(file(Buffer.from("%PDF-1.7"),"broken.pdf")),/malformed/);
  await assert.rejects(inspectMetadata({size:METADATA_LIMIT+1}),/50 MB/);
});

test("ZIP property inspection rejects undersized declarations and oversized expansion",async()=>{
  const archive=file(await fixtures.zip("docx"),"document.docx");
  const entry=(await readZipDirectory(archive)).get("docProps/core.xml");
  await assert.rejects(readZipProperty(archive,{...entry,size:1}),/expands beyond/);
  await assert.rejects(readZipProperty(archive,{...entry,size:262145}),/safe ZIP inspection limits/);
});

test("QR payloads escape fields and independently decode complete matrices",async()=>{
  const inputs=[
    [{mode:"text",text:"https://example.test/a?q=%25"},"https://example.test/a?q=%25"],
    [{mode:"text",text:"Café 🌎"},"Café 🌎"],
    [{mode:"wifi",network:"a;b",password:"c:d\\e",encryption:"WPA",hidden:true},"WIFI:T:WPA;S:a\\;b;P:c\\:d\\\\e;H:true;;"],
    [{mode:"email",recipient:"a+b@example.test",subject:"Hi & bye",message:"One\nTwo"},"mailto:a%2Bb@example.test?subject=Hi%20%26%20bye&body=One%0D%0ATwo"],
  ];
  for(const [input,payload] of inputs){
    assert.equal(qrPayload(input),payload);
    const qr=await generateQr(input,defaultQrSettings);
    const pixels=new Uint8ClampedArray(qr.size**2*4).fill(255);
    qrRuns(qr.data,qr.count,(x,y,length)=>{
      for(let yy=qr.offset+y*qr.scale;yy<qr.offset+(y+1)*qr.scale;yy++){
        for(let xx=qr.offset+x*qr.scale;xx<qr.offset+(x+length)*qr.scale;xx++){
          const index=(yy*qr.size+xx)*4;
          pixels[index]=pixels[index+1]=pixels[index+2]=0;
        }
      }
    });
    assert.equal(jsQR(pixels,qr.size,qr.size)?.data,payload);
  }
  await assert.rejects(generateQr({mode:"text",text:"x".repeat(2001)},defaultQrSettings),/2,000/);
  await assert.rejects(generateQr({mode:"text",text:"🌎".repeat(1600)},defaultQrSettings),/capacity/);
  await assert.rejects(generateQr({mode:"email",recipient:"foo",subject:"",message:""},defaultQrSettings),/valid email/);
  assert.ok((await generateQr({mode:"text",text:"a".repeat(2000)},{...defaultQrSettings,correction:"L",size:1024})).data.length>0);
});

test("static QR types reject unsafe destinations, invalid contacts and invalid calendar data",()=>{
  for(const url of ["","javascript:alert(1)","data:text/plain,text","https://user:pass@example.com","https://exa mple.com"]){
    assert.throws(()=>qrPayload({mode:"website",url}),/URL|HTTP/);
  }
  for(const mode of ["facebook","instagram","apps"]){
    assert.throws(()=>qrPayload({mode,url:"https://facebook.com.example.com"}),/Enter a link from/);
  }
  for(const mode of ["sms","whatsapp"]){
    assert.throws(()=>qrPayload({mode,phone:"12345",message:""}),/international phone/);
  }
  assert.throws(()=>qrPayload({mode:"wifi",network:"a\nb",password:"pw",encryption:"WPA",hidden:false}),/line breaks/);
  assert.throws(()=>qrPayload({mode:"vcard",name:" ",phone:"",email:"",company:"",title:"",website:""}),/contact name/);
  assert.throws(()=>qrPayload({mode:"event",title:"Meeting",start:"2027-01-01T12:00",end:"2027-01-01T11:00",location:"",description:""}),/end after/);
});
