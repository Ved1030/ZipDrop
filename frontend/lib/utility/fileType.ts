import {readRange,readZipDirectory,readZipProperty} from "./zipDirectory";

const office = {
  docx: {path:"word/document.xml", mime:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",format:"Word document"},
  xlsx: {path:"xl/workbook.xml", mime:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",format:"Excel workbook"},
  pptx: {path:"ppt/presentation.xml", mime:"application/vnd.openxmlformats-officedocument.presentationml.presentation",format:"PowerPoint presentation"},
};
const formats: Record<string,string> = {pdf:"PDF document",png:"PNG image",jpg:"JPEG image",gif:"GIF image",webp:"WebP image",
  tif:"TIFF image",zip:"ZIP archive",apk:"Android application package"};
const aliases: Record<string,string[]> = {jpg:["jpeg","jpe"],tif:["tiff"],gz:["gzip"]};

export async function inspectFileType(file: File) {
  const bytes = await readRange(file,0,8192);
  const header = Array.from(bytes.subarray(0,64),byte=>byte.toString(16).toUpperCase().padStart(2,"0"));
  const nameExtension = file.name.lastIndexOf(".")>0 ? file.name.split(".").at(-1)?.toLowerCase() : undefined;
  let detected: {ext:string;mime:string;format?:string} | undefined;
  const zip = bytes[0]===0x50 && bytes[1]===0x4b &&
    ((bytes[2]===3 && bytes[3]===4)||(bytes[2]===5 && bytes[3]===6)||(bytes[2]===7 && bytes[3]===8));
  if (zip) {
    detected = {ext:"zip",mime:"application/zip"};
    const entries = await readZipDirectory(file);
    const manifest=entries?.get("[Content_Types].xml");
    if (entries && manifest) {
      const matches = Object.entries(office).filter(([,candidate])=>entries.has(candidate.path));
      if (matches.length===1) {
        const [ext,candidate]=matches[0];
        try {
          const xml=new TextDecoder("utf-8",{fatal:true}).decode(await readZipProperty(file,manifest)).replace(/<!--[\s\S]*?-->/g,"");
          if(!/<!DOCTYPE|<!ENTITY/i.test(xml) && (xml.includes(`"${candidate.mime}.main+xml"`)||xml.includes(`'${candidate.mime}.main+xml'`))) {
            detected={ext,...candidate};
          }
        } catch { /* Retain the ZIP signature without claiming a subtype. */ }
      }
    } else if (entries?.has("AndroidManifest.xml") && (entries.has("classes.dex")||entries.has("resources.arsc"))) {
      detected = {ext:"apk",mime:"application/vnd.android.package-archive"};
    }
  } else {
    const {fileTypeFromBuffer} = await import("file-type");
    try { detected = await fileTypeFromBuffer(bytes); }
    catch { /* Truncated or malformed signatures cannot establish a file type. */ }
  }
  const comparison = !detected || !nameExtension || (detected.ext==="zip" && ["docx","xlsx","pptx","apk"].includes(nameExtension))
    ? "Unknown" : (detected.ext===nameExtension || aliases[detected.ext]?.includes(nameExtension)) ? "Matches" : "Mismatch";
  return {ext:detected?.ext,mime:detected?.mime,format:detected?.format ?? (detected ? formats[detected.ext] ?? detected.ext.toUpperCase() : "Unknown"),
    header,nameExtension,comparison,size:file.size};
}
