import {inspectFileType} from "./fileType";
import {readRange,readZipDirectory,readZipProperty,viewOf} from "./zipDirectory";

export const METADATA_LIMIT = 50_000_000;
const IMAGE_METADATA_SCAN = 4_194_304;
export type MetadataField = {key:string;label:string;value:string;sensitive?:boolean;gps?:boolean};
const labels: Record<string,string> = {Make:"Camera make",Model:"Camera model",LensModel:"Lens model",
  DateTimeOriginal:"Date taken",CreateDate:"Date created",ModifyDate:"Date modified",ImageDescription:"Description",
  latitude:"Latitude",longitude:"Longitude",Orientation:"EXIF orientation",creator:"Author",lastModifiedBy:"Last edited by",
  Application:"Application",AppVersion:"Application version",Company:"Company",Pages:"Pages",Words:"Words"};

function add(fields: MetadataField[],key:string,value:unknown,label?:string) {
  if (value===undefined || value===null || value==="" || fields.length>=300) return;
  const gps = /^(GPS|latitude$|longitude$)/i.test(key);
  const sensitive = gps || /author|creator|lastModifiedBy|owner|serial|artist|copyright|comment|company|manager|location|subject|keywords|description/i.test(key);
  let text:string;
  if (value instanceof Date) text = Number.isNaN(value.getTime()) ? "Invalid date" : value.toISOString();
  else if (typeof value==="string" || typeof value==="number" || typeof value==="boolean") text=String(value);
  else if (Array.isArray(value) && value.length<=12 && value.every(item=>["number","string","boolean"].includes(typeof item))) text=value.join(", ");
  else return;
  fields.push({key,label:label ?? labels[key] ?? key.replace(/([a-z])([A-Z])/g,"$1 $2"),
    value:text.length>4096 ? text.slice(0,4096)+"… (field shortened)" : text,sensitive,gps});
}

function jpegLayout(bytes: Uint8Array) {
  const view=viewOf(bytes);
  let width=0,height=0,start=2,unsafe=false;
  const remove: [number,number][]=[];
  while(start+4<=bytes.length && bytes[start]===255){
    let markerAt=start+1;
    while(bytes[markerAt]===255)markerAt++;
    const marker=bytes[markerAt];
    if(marker===0xda) {
      if(markerAt+3>bytes.length)return;
      const scanStart=markerAt+1+view.getUint16(markerAt+1);
      if(scanStart>bytes.length||scanStart<markerAt+3)return;
      return {width,height,start,scanStart,remove,unsafe};
    }
    if(marker===0xd9 || markerAt+3>bytes.length) break;
    const length=view.getUint16(markerAt+1);
    const end=markerAt+1+length;
    if(length<2 || end>bytes.length) break;
    if ([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker) && length>=8) {
      height=view.getUint16(markerAt+4);
      width=view.getUint16(markerAt+6);
    }
    if(marker>=0xe0 && marker<=0xef){
      const signature=String.fromCharCode(...bytes.subarray(markerAt+3,Math.min(end,markerAt+35)));
      const known=marker===0xe0 && signature.startsWith("JFIF\0") ||
        marker===0xe1 && /^(Exif\0\0|http:\/\/ns\.adobe\.com\/x[am]p)/.test(signature) ||
        marker===0xe2 && signature.startsWith("ICC_PROFILE\0") ||
        marker===0xed && signature.startsWith("Photoshop 3.0\0") ||
        marker===0xee && signature.startsWith("Adobe");
      if(!known)unsafe=true;
    }
    if ([0xe1,0xed,0xfe].includes(marker)) remove.push([start,end]);
    start=end;
  }
}

async function hasSingleScan(file:File,start:number){
  let marker=false;
  for(let offset=start;offset<file.size;offset+=1_048_576){
    const bytes=await readRange(file,offset,1_048_576);
    for(let index=0;index<bytes.length;index++){
      const value=bytes[index];
      if(marker){
        if(value===0xd9)return offset+index+1===file.size;
        if(value!==255 && value!==0 && (value<0xd0||value>0xd7))return false;
      }
      marker=value===255;
    }
  }
  return false;
}

function imageDimensions(bytes: Uint8Array, ext: string) {
  const view=viewOf(bytes);
  if(ext==="png" && bytes.length>=24) return [view.getUint32(16),view.getUint32(20)];
  if(ext==="gif" && bytes.length>=10) return [view.getUint16(6,true),view.getUint16(8,true)];
  if(ext==="webp" && bytes.length>=30) {
    const kind=String.fromCharCode(...bytes.subarray(12,16));
    const uint24 = (offset:number) => bytes[offset]+(bytes[offset+1]<<8)+(bytes[offset+2]<<16);
    if(kind==="VP8X") return [uint24(24)+1,uint24(27)+1];
    if(kind==="VP8L") {const packed=view.getUint32(21,true);return [(packed&0x3fff)+1,((packed>>>14)&0x3fff)+1];}
    if(kind==="VP8 ") return [view.getUint16(26,true)&0x3fff,view.getUint16(28,true)&0x3fff];
  }
  if(ext==="jpg") {const info=jpegLayout(bytes);if(info?.width && info.height)return [info.width,info.height];}
}

async function parseImage(file: File, ext: string, fields: MetadataField[]) {
  const bytes=await readRange(file,0,IMAGE_METADATA_SCAN);
  const dimensions = imageDimensions(bytes,ext);
  if(dimensions?.every(Boolean)) add(fields,"dimensions",`${dimensions[0]} × ${dimensions[1]} px`,"Dimensions");
  if(!["jpg","png","tif","heic","avif"].includes(ext)) return {canClean:false,note:"This image format supports basic inspection only."};
  const {parse} = await import("exifr");
  let tags: Record<string,unknown> | undefined;
  try { tags = await parse(bytes,{tiff:true,exif:true,gps:true,ifd1:false,interop:false,xmp:false,icc:false,iptc:false,translateValues:false}); }
  catch { return {canClean:false,note:"Embedded image metadata could not be read safely."}; }
  for(const [key,value] of Object.entries(tags ?? {}))add(fields,key,value);
  if (!dimensions && tags) {
    const width = tags.ExifImageWidth ?? tags.ImageWidth, height = tags.ExifImageHeight ?? tags.ImageHeight;
    if (typeof width==="number" && typeof height==="number") add(fields,"dimensions",`${width} × ${height} px`,"Dimensions");
  }
  const orientation=tags?.Orientation;
  if(ext!=="jpg" || (orientation!==undefined && orientation!==1 && orientation!=="Horizontal (normal)")) {
    return {canClean:false,note:"Cleaning is unavailable for this format or image orientation."};
  }
  const layout=jpegLayout(bytes.subarray(0,1_048_576));
  const canClean=Boolean(layout && !layout.unsafe && layout.remove.length && await hasSingleScan(file,layout.scanStart));
  return {canClean,
    note:layout?.remove.length && !canClean ? "This JPEG has an unverified structure or may contain signatures or provenance. Cleaning is unavailable." :
      "JPEG cleaning removes EXIF, XMP, IPTC and comment segments before the image scan. Image pixels are not re-encoded. Other metadata can remain."};
}

function decodeXml(text:string) {
  const entities:Record<string,string>={amp:"&",lt:"<",gt:">",quot:'"',apos:"'"};
  return text.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi,(_match,key:string)=>{
    if(key[0]!=="#")return entities[key]??"";
    const value=key[1].toLowerCase()==="x" ? Number.parseInt(key.slice(2),16) : Number(key.slice(1));
    return value<=0x10ffff && (value<0xd800 || value>0xdfff) ? String.fromCodePoint(value) : "\uFFFD";
  });
}
const documentTags = ["title","subject","creator","keywords","description","lastModifiedBy","revision","created","modified",
  "category","contentStatus","identifier","language","Application","AppVersion","Company","Manager","Pages","Words","Characters"];

async function parseDocx(file:File,fields:MetadataField[]) {
  const entries=await readZipDirectory(file);
  if(!entries)throw new Error("The DOCX directory is damaged or exceeds the inspection limits.");
  for(const path of ["docProps/core.xml","docProps/app.xml"]){
    const entry=entries.get(path);
    if(!entry)continue;
    const xml=new TextDecoder("utf-8",{fatal:true}).decode(await readZipProperty(file,entry)).replace(/<!--[\s\S]*?-->/g,"");
    if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw new Error("Document property declarations are unsupported.");
    const root=path.endsWith("core.xml")?"coreProperties":"Properties";
    if(!new RegExp(`^(?:<\\?xml[^?]*\\?>\\s*)?<([\\w.-]+:)?${root}(?:\\s[^>]*)?>[\\s\\S]*</\\1${root}>\\s*$`,"i").test(xml.trim()))
      throw new Error("Document properties are malformed.");
    for(const tag of documentTags){
      const match=new RegExp(`<(?:(?:[\\w.-]+):)?${tag}(?:\\s[^>]*)?>([^<]*)</(?:(?:[\\w.-]+):)?${tag}>`,"i").exec(xml);
      if(match)add(fields,tag,decodeXml(match[1].trim()));
    }
  }
}

async function parsePdf(file:File,fields:MetadataField[]) {
  const bytes=await file.arrayBuffer();
  // pdf-lib expands object streams during load. Reject structures for which it cannot enforce an expansion limit.
  const source=new TextDecoder("latin1").decode(bytes);
  if(!/%%EOF\s*$/.test(source))throw new Error("The PDF is incomplete or malformed.");
  const structural=/\/(?:[A-Za-z]|#[\da-fA-F]{2}){4,}/g;
  for(const match of source.matchAll(structural)){
    const name=match[0].replace(/#([\da-f]{2})/gi,(_token,value)=>String.fromCharCode(Number.parseInt(value,16)));
    if(name==="/ObjStm" || name==="/XRef")throw new Error("This PDF uses compressed structural streams. Metadata inspection is unavailable for this structure.");
  }
  const {PDFDocument}=await import("pdf-lib");
  const doc=await PDFDocument.load(bytes,{updateMetadata:false,throwOnInvalidObject:true});
  for(const [key,get] of [
    ["Title",()=>doc.getTitle()],["Author",()=>doc.getAuthor()],["Subject",()=>doc.getSubject()],["Keywords",()=>doc.getKeywords()],
    ["Creator",()=>doc.getCreator()],["Producer",()=>doc.getProducer()],["CreationDate",()=>doc.getCreationDate()],
    ["ModDate",()=>doc.getModificationDate()],["Pages",()=>doc.getPageCount()],
  ] as const){
    try {add(fields,key,get());}catch { /* An individual malformed optional field is omitted. */ }
  }
}

export async function inspectMetadata(file:File) {
  if(file.size>METADATA_LIMIT)throw new Error("Choose a file of 50 MB or less.");
  const type=await inspectFileType(file);
  const fields:MetadataField[]=[];
  if(type.mime?.startsWith("image/") && type.ext) return {fields,type:type.format,...await parseImage(file,type.ext,fields)};
  if(type.ext==="docx")await parseDocx(file,fields);
  else if(type.ext==="pdf")await parsePdf(file,fields);
  else throw new Error("Choose a supported image, PDF, or DOCX file.");
  return {fields,type:type.format,canClean:false,note:"Document cleaning is unavailable. It could alter content or invalidate digital signatures."};
}

export async function cleanJpeg(file:File) {
  const original=await inspectMetadata(file);
  if(!original.canClean)throw new Error("This file cannot be cleaned safely.");
  const bytes=await readRange(file,0,1_048_576);
  const layout=jpegLayout(bytes)!;
  const parts: BlobPart[]=[];
  let start=0;
  for(const [from,to] of layout.remove){parts.push(file.slice(start,from));start=to;}
  parts.push(file.slice(start));
  const cleaned=new File(parts,"cleaned.jpg",{type:"image/jpeg"});
  const check=jpegLayout(await readRange(cleaned,0,1_048_576));
  if(!check || check.remove.length || check.width!==layout.width || check.height!==layout.height ||
       cleaned.size-check.start!==file.size-layout.start)throw new Error("Could not verify removal of the selected JPEG segments.");
  return cleaned;
}
