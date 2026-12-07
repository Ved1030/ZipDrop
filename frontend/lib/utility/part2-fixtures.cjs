/* eslint-disable @typescript-eslint/no-require-imports -- Shared Node fixtures for unit and browser tests. */
const fs = require("node:fs");
const path = require("node:path");
const JSZip = require("jszip");
const { PDFDocument } = require("pdf-lib");
const jpeg = fs.readFileSync(path.resolve(__dirname,"../../../backend/test_image.jpg"));
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=","base64");
const binary = Buffer.from([0,255,128,1,2,10,242]);

function withExif(orientation=1,signature=false){
  const tiff=Buffer.alloc(162);
  tiff.write("II");tiff.writeUInt16LE(42,2);tiff.writeUInt32LE(8,4);
  const entry=(at,tag,type,count,value)=>{
    tiff.writeUInt16LE(tag,at);tiff.writeUInt16LE(type,at+2);
    tiff.writeUInt32LE(count,at+4);tiff.writeUInt32LE(value,at+8);
  };
  tiff.writeUInt16LE(3,8);
  entry(10,0x010f,2,8,50);entry(22,0x0112,3,1,orientation);entry(34,0x8825,4,1,60);
  tiff.write("TestCam\0",50);
  tiff.writeUInt16LE(4,60);
  entry(62,1,2,2,"N".charCodeAt(0));entry(74,2,5,3,114);
  entry(86,3,2,2,"E".charCodeAt(0));entry(98,4,5,3,138);
  [51,30,0,7,15,0].forEach((value,index)=>{
    tiff.writeUInt32LE(value,114+index*8);tiff.writeUInt32LE(1,118+index*8);
  });
  const segment=Buffer.concat([Buffer.from([255,225,0,0]),Buffer.from("Exif\0\0"),tiff]);
  segment.writeUInt16BE(segment.length-2,2);
  const credential=signature?Buffer.from([255,235,0,6,74,85,77,66]):Buffer.alloc(0);
  return Buffer.concat([jpeg.subarray(0,2),segment,credential,jpeg.subarray(2)]);
}

async function zip(kind){
  const archive=new JSZip();
  if(kind==="apk"){archive.file("AndroidManifest.xml","fixture");archive.file("classes.dex","dex");}
  else if(["docx","xlsx","pptx"].includes(kind)){
    const inner={docx:"word/document.xml",xlsx:"xl/workbook.xml",pptx:"ppt/presentation.xml"};
    const mime={docx:"wordprocessingml.document",xlsx:"spreadsheetml.sheet",pptx:"presentationml.presentation"};
    archive.file("[Content_Types].xml",`<Types><Override PartName="/${inner[kind]}" ContentType="application/vnd.openxmlformats-officedocument.${mime[kind]}.main+xml"/></Types>`);
    archive.file(inner[kind],"<fixture/>");
    if(kind==="docx"){
      archive.file("docProps/core.xml",'<?xml version="1.0"?><cp:coreProperties xmlns:cp="urn:cp" xmlns:dc="urn:dc"><dc:title>Example &amp; Co.</dc:title><dc:creator>Fixture Author</dc:creator></cp:coreProperties>');
      archive.file("docProps/app.xml","<Properties><Application>Test Office</Application></Properties>");
    }
  }else archive.file("readme.txt","hello");
  return archive.generateAsync({type:"nodebuffer",compression:"DEFLATE"});
}

async function pdf(compressed=false){
  const doc = await PDFDocument.create();
  doc.addPage();doc.setAuthor("Fixture Author");doc.setTitle("Reference PDF");
  return Buffer.from(await doc.save({useObjectStreams:compressed}));
}
module.exports={jpeg,png,binary,withExif,zip,pdf};
