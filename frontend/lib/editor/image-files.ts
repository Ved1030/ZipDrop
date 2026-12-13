import type { Editor } from "@tiptap/react";
export const IMAGE_ACCEPT="image/png,image/jpeg,image/webp,image/gif";
export async function readImage(file:File){
  if(file.size>12_000_000)throw new Error("Choose an image smaller than 12 MB.");
  const raw=new Uint8Array(await file.arrayBuffer()),v=new DataView(raw.buffer);let type="",width=0,height=0;
  if(raw.length>=24&&raw[0]===137&&String.fromCharCode(...raw.slice(1,4))==="PNG"){type="image/png";width=v.getUint32(16);height=v.getUint32(20);}
  else if(raw.length>=10&&String.fromCharCode(...raw.slice(0,3))==="GIF"){type="image/gif";width=v.getUint16(6,true);height=v.getUint16(8,true);}
  else if(raw[0]===255&&raw[1]===216){type="image/jpeg";let at=2;while(at+9<raw.length){if(raw[at]!==255){at++;continue;}const marker=raw[at+1];if(marker===217||marker===218)break;const length=v.getUint16(at+2);if(length<2)break;if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker)){height=v.getUint16(at+5);width=v.getUint16(at+7);break;}at+=length+2;}}
  else if(raw.length>=30&&String.fromCharCode(...raw.slice(0,4))==="RIFF"&&String.fromCharCode(...raw.slice(8,12))==="WEBP"){
    type="image/webp";const chunk=String.fromCharCode(...raw.slice(12,16));
    if(chunk==="VP8X"){width=1+raw[24]+(raw[25]<<8)+(raw[26]<<16);height=1+raw[27]+(raw[28]<<8)+(raw[29]<<16);}
    else if(chunk==="VP8 "){width=v.getUint16(26,true)&16383;height=v.getUint16(28,true)&16383;}
    else if(chunk==="VP8L"){const bits=v.getUint32(21,true);width=(bits&16383)+1;height=((bits>>>14)&16383)+1;}
  }
  if(!type||!width||!height)throw new Error("Choose a valid PNG, JPEG, WebP or GIF. SVG and other image types are not accepted.");
  if(width>10000||height>10000||width*height>40_000_000)throw new Error("This image exceeds the safe 40-megapixel / 10,000-pixel dimension limit.");
  const blob=new Blob([raw],{type}),url=URL.createObjectURL(blob);
  try{
    const image=new Image();image.src=url;await image.decode();width=image.naturalWidth;height=image.naturalHeight;
    const src=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(new Error("Unable to read image."));reader.readAsDataURL(blob);});
    return {src,originalRef:"image-"+crypto.randomUUID(),originalWidth:width,originalHeight:height,width:Math.min(360,width),height:Math.min(360,width)*height/width,alt:file.name.replace(/\.[^.]+$/,""),title:""};
  }finally{URL.revokeObjectURL(url);}
}
export function imageNotice(editor:Editor,message:string){editor.view.dom.dispatchEvent(new CustomEvent("zipdrop:image-notice",{bubbles:true,detail:message}));}
export async function insertImageFiles(editor:Editor,files:File[],position?:number){
  try{
    let total=0;const seen=new Set<string>();editor.state.doc.descendants(n=>{if(n.type.name==="image"&&typeof n.attrs.src==="string"&&!seen.has(n.attrs.src)){seen.add(n.attrs.src);total+=n.attrs.src.length;}});
    const nodes=[];
    for(const file of files){const attrs=await readImage(file);total+=attrs.src.length;if(total>64_000_000)throw new Error("This document exceeds the 64 MB image-data safety limit.");nodes.push({type:"image",attrs});}
    if(editor.isDestroyed)return;
    const chain=editor.chain().focus();if(position!==undefined)chain.setTextSelection(Math.min(position,editor.state.doc.content.size));
    chain.insertContent(nodes).run();
  }catch(error){imageNotice(editor,error instanceof Error?error.message:"Unable to insert image.");}
}
export function chooseImage(editor:Editor){const input=document.createElement("input");input.type="file";input.accept=IMAGE_ACCEPT;input.multiple=true;input.onchange=()=>{void insertImageFiles(editor,Array.from(input.files||[]));};input.click();}
