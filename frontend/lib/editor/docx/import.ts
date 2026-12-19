/** Native OOXML -> intermediate model -> ProseMirror JSON. No DOM/UI or network I/O. */
import { unzipSync, strFromU8 } from "fflate";
import { DOMParser } from "@xmldom/xmldom";
import { resolvedFont } from "../fonts";
import type { ImportNode as N, ImportReport, NativeImport, SectionSettings } from "./types";

export const IMPORT_LIMITS={fileBytes:25_000_000,expandedBytes:100_000_000,entries:3000,ratio:200,xmlBytes:12_000_000,xmlDepth:128,ms:20000,nodes:200000};
export const twips=(v:unknown)=>Number(v||0)/15;
export const halfPoints=(v:unknown)=>Number(v||0)*2/3;
export const emu=(v:unknown)=>Number(v||0)/9525;
export const borderPixels=(v:unknown)=>Number(v||0)/6;
export const percent50=(v:unknown)=>Number(v||0)/50;
type Props=Record<string,unknown>;
type Relationship={target:string;type:string;external:boolean};
const children=(el:Element|null|undefined,name?:string):Element[]=>el ? Array.from(el.childNodes).filter((n):n is Element=>n.nodeType===1&&(!name||(n as Element).localName===name)) : [];
const child=(el:Element|null|undefined,name:string)=>children(el,name)[0];
const all=(el:Element|Document,name:string):Element[]=>Array.from(el.getElementsByTagNameNS("*",name));
const attr=(el:Element|null|undefined,name="val")=>el ? Array.from(el.attributes).find(a=>a.localName===name&&a.namespaceURI!=="http://www.w3.org/2000/xmlns/"&&a.prefix!=="xmlns"&&a.name!=="xmlns")?.value || "" : "";
const val=(el:Element|null|undefined,name:string)=>attr(child(el,name));
const on=(el:Element|null|undefined)=>!!el&&!/^(0|false|off)$/i.test(attr(el));
const hex=(v:string)=>/^[0-9a-f]{6}$/i.test(v)?"#"+v:undefined;
const textNode=(text:string,marks?:N["marks"]):N=>{
  const unique=new Map<string,NonNullable<N["marks"]>[number]>();
  marks?.forEach(mark=>{const previous=unique.get(mark.type);unique.set(mark.type,{...mark,attrs:{...previous?.attrs,...mark.attrs}});});
  return {type:"text",text,...(unique.size?{marks:[...unique.values()]}:{})};
};
function normalize(base:string,target:string){
  if(/[\\\u0000]/.test(target))throw new Error("Unsafe DOCX relationship path.");
  const segments=(target.startsWith("/")?target.slice(1):base.slice(0,base.lastIndexOf("/")+1)+target).split("/"),out:string[]=[];
  for(const segment of segments){if(segment==="..") {if(!out.length)throw new Error("Unsafe DOCX relationship path.");out.pop();}else if(segment&&segment!==".")out.push(segment);}
  return out.join("/");
}
/** Inspect central directory before decompression; fflate's filter is a second limit. */
export function inspectPackage(bytes:Uint8Array){
  const limits=IMPORT_LIMITS;
  if(!bytes.length)throw new Error("The document is empty.");
  if(bytes.length>limits.fileBytes)throw new Error("The Word document exceeds the 25 MB import limit.");
  if(bytes[0]===0xd0&&bytes[1]===0xcf)throw new Error("This document is encrypted or an older DOC file. Unlock it or convert it to DOCX first.");
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);let end=-1;
  for(let at=bytes.length-22;at>=Math.max(0,bytes.length-65557);at--)if(view.getUint32(at,true)===0x06054b50){end=at;break;}
  if(end<0)throw new Error("The DOCX package is corrupted or not a ZIP document.");
  const count=view.getUint16(end+10,true),directory=view.getUint32(end+16,true);
  if(view.getUint16(end+4,true)||view.getUint16(end+6,true)||count===65535||count>limits.entries)throw new Error("Unsupported or oversized DOCX ZIP directory.");
  let at=directory,total=0;const names=new Set<string>();
  for(let i=0;i<count;i++){
    if(at+46>bytes.length||view.getUint32(at,true)!==0x02014b50)throw new Error("Corrupted DOCX ZIP directory.");
    const flags=view.getUint16(at+8,true),compressed=view.getUint32(at+20,true),expanded=view.getUint32(at+24,true),nameLength=view.getUint16(at+28,true),extra=view.getUint16(at+30,true),comment=view.getUint16(at+32,true);
    if(flags&1)throw new Error("Password-protected DOCX packages cannot be imported. Unlock the document first.");
    const name=strFromU8(bytes.subarray(at+46,at+46+nameLength));
    if(name.startsWith("/")||name.split("/").includes("..")||name.includes("\\")||names.has(name))throw new Error("Unsafe or duplicate DOCX ZIP entry.");
    names.add(name);total+=expanded;
    if(expanded===0xffffffff||total>limits.expandedBytes||expanded>Math.max(1,compressed)*limits.ratio)throw new Error("The document exceeds safe decompression limits (possible ZIP bomb).");
    at+=46+nameLength+extra+comment;
  }
  return {entries:count,uncompressedBytes:total};
}

export function importDocx(bytes:Uint8Array):NativeImport {
  const started=performance.now(),stats=inspectPackage(bytes);
  const report:ImportReport={version:1,parseMs:0,inputBytes:bytes.length,...stats,supported:{},issues:[],warnings:[],fonts:[],summary:""};
  let nodeCount=0;const check=()=>{if(performance.now()-started>IMPORT_LIMITS.ms)throw new Error("DOCX import exceeded the 20-second parsing limit.");if(++nodeCount>IMPORT_LIMITS.nodes)throw new Error("The document has too many elements to import safely.");};
  const issue=(feature:string,location:string,message:string)=>{const existing=report.issues.find(i=>i.feature===feature&&i.location===location&&i.message===message);if(existing)existing.count++;else report.issues.push({feature,location,message,count:1});};
  const supported=(name:string)=>report.supported[name]=(report.supported[name]||0)+1;
  let files:Record<string,Uint8Array>;
  try{files=unzipSync(bytes,{filter:f=>f.originalSize<=IMPORT_LIMITS.expandedBytes});}catch{throw new Error("The DOCX package is corrupted or uses unsupported ZIP compression.");}
  const parts:Record<string,string>={},parsed=new Map<string,Document>();
  const locationOf=(el:Element)=>{
    const part=[...parsed.entries()].find(([,doc])=>doc===el.ownerDocument)?.[0]||"OOXML";
    const chain:string[]=[];let current:Element|null=el;
    while(current&&chain.length<12){const parent=current.parentNode as Element|null;chain.unshift(current.localName+"["+(parent?children(parent,current.localName).indexOf(current)+1:1)+"]");current=parent?.nodeType===1?parent:null;}
    return part+"/"+chain.join("/");
  };
  const auditProperties=(el:Element,known:string[])=>children(el).forEach(p=>{if(!known.includes(p.localName))issue("property:"+p.localName,locationOf(p),"Property retained in original OOXML; not applied to the preview.");});
  const xml=(part:string,required=false):Document|null=>{
    if(parsed.has(part))return parsed.get(part)!;
    const raw=files[part];if(!raw){if(required)throw new Error("The DOCX package is missing "+part+".");return null;}
    if(raw.length>IMPORT_LIMITS.xmlBytes)throw new Error("DOCX XML part exceeds the safe size limit.");
    const source=strFromU8(raw);
    if(/<!DOCTYPE|<!ENTITY/i.test(source))throw new Error("DTD and external entities are forbidden in DOCX XML.");
    let failure="";
    const doc=new DOMParser({errorHandler:{warning:m=>{failure=m;},error:m=>{failure=m;},fatalError:m=>{failure=m;}}}).parseFromString(source,"application/xml") as unknown as Document;
    if(failure||!doc.documentElement)throw new Error("Malformed DOCX XML in "+part+".");
    const stack:{el:Element;depth:number}[]=[{el:doc.documentElement,depth:0}];
    while(stack.length){const item=stack.pop()!;check();if(item.depth>IMPORT_LIMITS.xmlDepth)throw new Error("DOCX XML nesting exceeds the safe limit.");children(item.el).forEach(el=>stack.push({el,depth:item.depth+1}));}
    parts[part]=source;parsed.set(part,doc);return doc;
  };
  const contentTypes=xml("[Content_Types].xml",true)!;const types=new Map(all(contentTypes,"Default").map(e=>[attr(e,"Extension"),attr(e,"ContentType")]));
  const overrides=new Map(all(contentTypes,"Override").map(e=>[attr(e,"PartName").replace(/^\//,""),attr(e,"ContentType")]));
  const relations=(part:string)=>{
    const map:Record<string,Relationship>={};const slash=part.lastIndexOf("/"),rel=part.slice(0,slash+1)+"_rels/"+part.slice(slash+1)+".rels",doc=xml(rel);
    if(doc)all(doc,"Relationship").forEach(e=>{const external=attr(e,"TargetMode")==="External",target=attr(e,"Target");map[attr(e,"Id")]={type:attr(e,"Type"),external,target:external?target:normalize(part,target)};});
    return map;
  };
  const rootRels=relations("document.xml");
  const documentPart=Object.values(rootRels).find(r=>r.type.endsWith("/officeDocument")&&!r.external)?.target || "word/document.xml";
  // Normal OPC root relationships live at _rels/.rels.
  const root=xml("_rels/.rels");let actualPart=documentPart;
  if(root){const office=all(root,"Relationship").find(e=>attr(e,"Type").endsWith("/officeDocument"));if(office){if(attr(office,"TargetMode")==="External")throw new Error("External main document is forbidden.");actualPart=normalize("",attr(office,"Target"));}}
  const main=xml(actualPart,true)!;if(!["document"].includes(main.documentElement.localName))throw new Error("Not a WordprocessingML document.");
  const relsByPart=new Map<string,Record<string,Relationship>>();const rels=(p:string)=>{if(!relsByPart.has(p))relsByPart.set(p,relations(p));return relsByPart.get(p)!;};
  Object.keys(files).filter(p=>/vbaProject|activeX|embeddings\//i.test(p)).forEach(p=>issue("embedded-active-content",p,"Ignored; original bytes retained, never executed."));
  const related=(suffix:string,fallback:string)=>Object.values(rels(actualPart)).find(r=>r.type.endsWith("/"+suffix)&&!r.external)?.target||fallback;
  const theme=xml(related("theme","word/theme/theme1.xml"));
  const themeFonts:Record<string,string>={};
  if(theme)for(const [key,tag]of [["major","majorFont"],["minor","minorFont"]]){const block=all(theme,tag)[0];if(block){themeFonts[key+"HAnsi"]=attr(child(block,"latin"),"typeface");themeFonts[key+"Ascii"]=themeFonts[key+"HAnsi"];themeFonts[key+"EastAsia"]=attr(child(block,"ea"),"typeface");themeFonts[key+"Bidi"]=attr(child(block,"cs"),"typeface");}}
  const themeColors:Record<string,string>={};if(theme){const scheme=all(theme,"clrScheme")[0];children(scheme).forEach(e=>{const c=children(e)[0];themeColors[e.localName]=hex(attr(c,"lastClr")||attr(c))||"#000000";});}
  const borders=(el:Element|undefined)=>{
    const result:Record<string,string>={};children(el).forEach(b=>{const kind=attr(b);if(kind==="nil"||kind==="none")result[b.localName]="none";else result[b.localName]=`${borderPixels(attr(b,"sz")||"4")}px ${/dash/i.test(kind)?"dashed":/dot/i.test(kind)?"dotted":kind==="double"?"double":"solid"} ${hex(attr(b,"color"))||"#000000"}`;});return result;
  };
  const runProps=(el:Element|undefined):Props=>{
    const p:Props={};if(!el)return p;
    auditProperties(el,["b","bCs","i","iCs","strike","smallCaps","caps","u","rFonts","sz","szCs","color","highlight","vertAlign","spacing","vanish","rStyle"]);
    for(const [tag,key]of [["b","bold"],["i","italic"],["strike","strike"],["smallCaps","smallCaps"],["caps","caps"]])if(child(el,tag))p[key]=on(child(el,tag));
    if(child(el,"u"))p.underline=val(el,"u")||"single";
    const f=child(el,"rFonts");if(f){const name=attr(f,"ascii")||attr(f,"hAnsi")||themeFonts[attr(f,"asciiTheme")]||themeFonts[attr(f,"hAnsiTheme")];if(name)p.fontFamily=name;p.fonts=Object.fromEntries(Array.from(f.attributes).map(a=>[a.localName,a.value]));}
    if(val(el,"sz"))p.fontSize=String(halfPoints(val(el,"sz")));
    const color=child(el,"color");if(color)p.color=hex(attr(color))||themeColors[attr(color,"themeColor")]||"#000000";
    if(val(el,"highlight"))p.highlight=val(el,"highlight");if(val(el,"vertAlign"))p.vertAlign=val(el,"vertAlign");if(val(el,"spacing"))p.letterSpacing=twips(val(el,"spacing"));
    if(child(el,"vanish"))p.hidden=on(child(el,"vanish"));return p;
  };
  const paragraphProps=(el:Element|undefined):Props=>{
    const p:Props={};if(!el)return p;
    auditProperties(el,["jc","ind","spacing","keepNext","keepLines","pageBreakBefore","widowControl","pBdr","shd","tabs","numPr","outlineLvl","pStyle","rPr","sectPr"]);
    if(val(el,"jc"))p.textAlign=({both:"justify",start:"left",end:"right"} as Record<string,string>)[val(el,"jc")]||val(el,"jc");
    const ind=child(el,"ind");if(ind){p.indentLeft=twips(attr(ind,"left")||attr(ind,"start"));p.indentRight=twips(attr(ind,"right")||attr(ind,"end"));p.firstLine=attr(ind,"hanging")?-twips(attr(ind,"hanging")):twips(attr(ind,"firstLine"));}
    const sp=child(el,"spacing");if(sp){if(attr(sp,"before"))p.spaceBefore=String(twips(attr(sp,"before")));if(attr(sp,"after"))p.spaceAfter=String(twips(attr(sp,"after")));if(attr(sp,"line")){p.lineRule=attr(sp,"lineRule")||"auto";p.lineHeight=p.lineRule==="auto"?String(Number(attr(sp,"line"))/240):`${twips(attr(sp,"line"))}px`;}}
    for(const [tag,key]of [["keepNext","keepNext"],["keepLines","keepLines"],["pageBreakBefore","pageBreakBefore"],["widowControl","widowControl"]])if(child(el,tag))p[key]=on(child(el,tag));
    if(child(el,"pBdr"))p.borders=borders(child(el,"pBdr"));if(child(el,"shd"))p.paragraphShading=hex(attr(child(el,"shd"),"fill"));
    const tabs=child(el,"tabs");if(tabs){p.tabs=children(tabs,"tab").map(t=>({position:twips(attr(t,"pos")),align:attr(t),leader:attr(t,"leader")}));issue("custom-tab-stops",locationOf(tabs),"Tab positions and leaders preserved; preview uses fixed-width tab spacing.");}
    const numbering=child(el,"numPr");if(numbering)p.num={id:val(numbering,"numId"),level:Number(val(numbering,"ilvl")||0)};
    if(val(el,"outlineLvl"))p.outlineLevel=Number(val(el,"outlineLvl"));return p;
  };
  const stylesDoc=xml(related("styles","word/styles.xml")),styles:Record<string,{name:string;type:string;basedOn:string;link:string;p:Props;r:Props}>={};
  const defaults=stylesDoc?all(stylesDoc,"docDefaults")[0]:undefined;
  const defaultsP:Props={spaceBefore:"0",spaceAfter:"0",lineHeight:"normal",...paragraphProps(child(child(defaults,"pPrDefault"),"pPr"))},defaultsR=runProps(child(child(defaults,"rPrDefault"),"rPr"));
  let defaultP="",defaultR="";
  if(stylesDoc)all(stylesDoc,"style").forEach(e=>{const id=attr(e,"styleId"),type=attr(e,"type");styles[id]={name:val(e,"name"),type,basedOn:val(e,"basedOn"),link:val(e,"link"),p:paragraphProps(child(e,"pPr")),r:runProps(child(e,"rPr"))};if(attr(e,"default")==="1"){if(type==="paragraph")defaultP=id;if(type==="character")defaultR=id;}});
  const style=(id:string,seen=new Set<string>()):{p:Props;r:Props}=>{if(!id||!styles[id])return {p:{},r:{}};if(seen.has(id)){issue("style-cycle","styles.xml#"+id,"Cyclic style inheritance stopped.");return {p:{},r:{}};}seen.add(id);const parent=style(styles[id].basedOn,seen);return {p:{...parent.p,...styles[id].p},r:{...parent.r,...styles[id].r}};};
  const numberingDoc=xml(related("numbering","word/numbering.xml"));const abstracts:Record<string,Record<string,Props>>={},numbers:Record<string,{abstract:string;overrides:Record<string,Props>}>={};
  const levelProps=(e:Element):Props=>({start:Number(val(e,"start")||1),format:val(e,"numFmt")||"decimal",text:val(e,"lvlText")||"%1.",restart:val(e,"lvlRestart"),p:paragraphProps(child(e,"pPr")),r:runProps(child(e,"rPr"))});
  if(numberingDoc){all(numberingDoc,"abstractNum").forEach(a=>{abstracts[attr(a,"abstractNumId")]=Object.fromEntries(children(a,"lvl").map(e=>[attr(e,"ilvl"),levelProps(e)]));});all(numberingDoc,"num").forEach(n=>{const overrides:Record<string,Props>={};children(n,"lvlOverride").forEach(o=>{overrides[attr(o,"ilvl")]=child(o,"lvl")?levelProps(child(o,"lvl")!):{};if(val(o,"startOverride"))overrides[attr(o,"ilvl")].start=Number(val(o,"startOverride"));});numbers[attr(n,"numId")]={abstract:val(n,"abstractNumId"),overrides};});}
  const counts=new Map<string,number[]>();
  const formatNumber=(n:number,fmt:string):string=>{if(fmt==="lowerLetter"||fmt==="upperLetter"){let str="",v=n;while(v>0){v--;str=String.fromCharCode(97+v%26)+str;v=Math.floor(v/26);}return fmt==="upperLetter"?str.toUpperCase():str;}if(/Roman/.test(fmt)){let v=n,str="";for(const [amount,label]of [[1000,"M"],[900,"CM"],[500,"D"],[400,"CD"],[100,"C"],[90,"XC"],[50,"L"],[40,"XL"],[10,"X"],[9,"IX"],[5,"V"],[4,"IV"],[1,"I"]] as [number,string][])while(v>=amount){str+=label;v-=amount;}return fmt==="lowerRoman"?str.toLowerCase():str;}return fmt==="decimalZero"?String(n).padStart(2,"0"):String(n);};
  const listLabel=(id:string,level:number)=>{const num=numbers[id],levels=abstracts[num?.abstract]||{},properties={...levels[level],...num?.overrides[level]},counters=counts.get(id)||[];counters[level]=counters[level]===undefined?Number(properties.start||1):counters[level]+1;for(let l=level+1;l<9;l++)if(levels[l]?.restart!=="0")delete counters[l];counts.set(id,counters);const label=String(properties.format==="bullet"?properties.text||"•":String(properties.text||"%1.").replace(/%([1-9])/g,(_,d)=>formatNumber(counters[Number(d)-1]||Number(levels[Number(d)-1]?.start||1),String(levels[Number(d)-1]?.format||"decimal"))));return {label,properties};};
  xml(related("settings","word/settings.xml"));xml(related("fontTable","word/fontTable.xml"));
  const comments:Record<string,string>={},notes:Record<string,string>={},headersFooters:Record<string,N[]>={};
  for(const [kind,path]of [["comments",related("comments","word/comments.xml")],["footnotes",related("footnotes","word/footnotes.xml")],["endnotes",related("endnotes","word/endnotes.xml")]]){const doc=xml(path);if(doc)children(doc.documentElement).forEach(e=>{const id=attr(e,"id");(kind==="comments"?comments:notes)[kind+":"+id]=all(e,"t").map(t=>t.textContent||"").join("");});}
  const originIds=new WeakMap<Element,string>(),origins:NonNullable<NativeImport['origins']>={};let sequence=0;
  const origin=(el:Element,part:string)=>{let id=originIds.get(el);if(!id){id=part+"#"+(++sequence);originIds.set(el,id);const path:number[]=[];let e:Element=el;while(e.parentNode?.nodeType===1){const parent=e.parentNode as Element;path.unshift(children(parent).indexOf(e));e=parent;}origins[id]={part,path};}return id;};
  const media=(drawing:Element,part:string):N[]=>{
    const rule=all(drawing,"rect").find(e=>attr(e,"hr")==="t");
    if(rule){supported("horizontal-rules");return [{type:"importRule",attrs:{originId:origin(drawing,part)}}];}
    const blip=all(drawing,"blip")[0],legacy=all(drawing,"imagedata")[0],rel=rels(part)[attr(blip,"embed")||attr(legacy,"id")];
    const location=origin(drawing,part);if(!rel||rel.external){
      const fallback=all(drawing,"t").map(t=>t.textContent||"").join("\n");
      issue("external-or-missing-image",location,"Linked image was not fetched; any alternative text is retained.");return [textNode(fallback||"[Image unavailable: linked or missing media]")];}
    const raw=files[rel.target],mime=overrides.get(rel.target)||types.get(rel.target.split(".").pop()||"")||"";
    const safe=raw&&((mime==="image/png"&&raw[0]===137&&raw[1]===80)||(mime==="image/jpeg"&&raw[0]===255&&raw[1]===216)||(mime==="image/gif"&&strFromU8(raw.subarray(0,3))==="GIF")||(mime==="image/webp"&&strFromU8(raw.subarray(8,12))==="WEBP"));
    if(!safe){issue("unsupported-image",location,"Only verified PNG/JPEG/GIF/WebP media is rendered; original media retained.");return [textNode("[Image: "+rel.target.split("/").pop()+" — preview unavailable]")];}
    let binary="";for(let i=0;i<raw.length;i+=8192)binary+=String.fromCharCode(...raw.subarray(i,i+8192));
    const inline=all(drawing,"inline")[0],anchor=all(drawing,"anchor")[0],extent=all(drawing,"extent")[0],crop=all(drawing,"srcRect")[0],transform=all(drawing,"xfrm")[0],description=all(drawing,"docPr")[0];
    const position=(name:string)=>{const p=all(drawing,name)[0];return p?{relativeFrom:attr(p,"relativeFrom"),offset:emu(child(p,"posOffset")?.textContent),align:child(p,"align")?.textContent||""}:null;};
    const metadata={source:rel.target,anchor:!!anchor,wrap:anchor?(attr(anchor,"behindDoc")==="1"?"behind":children(anchor).find(e=>e.localName.startsWith("wrap"))?.localName||"inFront"):"inline",horizontal:position("positionH"),vertical:position("positionV"),crop:crop?Object.fromEntries(["l","t","r","b"].map(k=>[k,Number(attr(crop,k)||0)/100000])):null,rotation:Number(attr(transform,"rot")||0)/60000,flipX:attr(transform,"flipH")==="1",flipY:attr(transform,"flipV")==="1",zOrder:Number(attr(anchor,"relativeHeight")||1),inline:!!inline};
    if(anchor)issue("anchored-image",location,"Anchor metadata preserved; preview uses inline flow for safe pagination.");
    supported("images");return [{type:"image",attrs:{src:`data:${mime};base64,${btoa(binary)}`,alt:attr(description,"descr")||attr(description,"name"),title:attr(description,"title"),width:emu(attr(extent,"cx"))||null,height:emu(attr(extent,"cy"))||null,originId:location,ooxml:metadata}}];
  };
  const marksFor=(p:Props):NonNullable<N["marks"]>=>{
    const marks:NonNullable<N["marks"]>=[];for(const key of ["bold","italic","strike"] as const)if(p[key])marks.push({type:key});
    if(p.underline&&p.underline!=="none")marks.push({type:"underline"});
    if(p.vertAlign==="superscript"||p.vertAlign==="subscript")marks.push({type:p.vertAlign});
    if(p.highlight&&p.highlight!=="none")marks.push({type:"highlight",attrs:{color:p.highlight}});
    const attrs:Props={};for(const key of ["fontFamily","fontSize","color","letterSpacing","smallCaps","caps"])if(p[key]!==undefined)attrs[key]=p[key];
    if(p.fontFamily){const name=String(p.fontFamily);if(!report.fonts.some(f=>f.original===name))report.fonts.push({original:name,substitute:resolvedFont(name)});}
    if(Object.keys(attrs).length)marks.push({type:"textStyle",attrs});return marks;
  };
  const fieldStack:{instruction:string;separate:boolean}[]=[];
  function inlineNodes(el:Element,part:string,inherited:Props={},extra:NonNullable<N["marks"]>=[]):N[]{
    const output:N[]=[];
    for(const e of children(el)){check();const name=e.localName,location=origin(e,part);
      if(name==="r"){
        const pr=child(e,"rPr"),runStyle=style(val(pr,"rStyle")||defaultR),props={...inherited,...runStyle.r,...runProps(pr)},marks=[...marksFor(props),...extra,{type:"ooxmlRun",attrs:{originId:location,properties:props}}];
        const runMark={type:"ooxmlRun",attrs:{originId:location,properties:props}};
        output.push(...inlineNodes(e,part,props,marks.filter(m=>m.type!=="ooxmlRun")) .map(n=>n.type==="text"?textNode(n.text||"",[...(n.marks||[]),runMark]):n));supported("runs");
      }else if(name==="t"||name==="delText"){
        if(name==="delText")continue;
        const text=e.textContent||"";if(text)output.push(textNode(text,extra.length?extra:marksFor(inherited)));
      }else if(name==="tab")output.push(textNode("\t",extra));
      else if(name==="br"||name==="cr"){const type=attr(e,"type");output.push(type==="page"?{type:"importBreak",attrs:{kind:"page",originId:location}}:type==="column"?{type:"importBreak",attrs:{kind:"column",originId:location}}:{type:"hardBreak"});supported("breaks");}
      else if(name==="noBreakHyphen")output.push(textNode("‑",extra));else if(name==="softHyphen")output.push(textNode("\u00ad",extra));
      else if(name==="sym"){const code=parseInt(attr(e,"char"),16);output.push(textNode(Number.isFinite(code)?String.fromCodePoint(code):"�",[...extra,{type:"textStyle",attrs:{fontFamily:attr(e,"font")||"Symbol"}}]));issue("symbol-font",location,"Symbol encoding preserved; glyph coverage depends on available fonts.");}
      else if(name==="drawing"||name==="pict")output.push(...media(e,part));
      else if(name==="hyperlink"){const link=rels(part)[attr(e,"id")],anchor=attr(e,"anchor"),href=anchor?"#"+anchor:link?.target||"";if(/^(https?:|mailto:|#)/i.test(href))output.push(...inlineNodes(e,part,inherited,[...extra,{type:"link",attrs:{href,target:anchor?null:"_blank",rel:"noopener noreferrer"}}]));else{output.push(...inlineNodes(e,part,inherited,extra));issue("unsafe-hyperlink",location,"Unsafe or missing hyperlink target omitted; label retained.");}supported("hyperlinks");}
      else if(name==="bookmarkStart")output.push({type:"importBookmark",attrs:{name:attr(e,"name"),originId:location}});
      else if(name==="fldChar"){const type=attr(e,"fldCharType");if(type==="begin")fieldStack.push({instruction:"",separate:false});else if(type==="separate"&&fieldStack.length)fieldStack[fieldStack.length-1].separate=true;else if(type==="end"){const field=fieldStack.pop();if(field)output.push({type:"importField",attrs:{instruction:field.instruction,originId:location}});}supported("fields");}
      else if(name==="instrText"){if(fieldStack.length)fieldStack[fieldStack.length-1].instruction+=e.textContent||"";}
      else if(name==="fldSimple"){output.push(...inlineNodes(e,part,inherited,extra),{type:"importField",attrs:{instruction:attr(e,"instr"),originId:location}});supported("fields");}
      else if(name==="del"||name==="moveFrom")issue("tracked-deletion",location,"Accepted/current view omits deleted text; original revision remains in source package.");
      else if(name==="ins"||name==="moveTo"){issue("tracked-insertion",location,"Accepted/current view retains inserted text; source revision metadata preserved.");output.push(...inlineNodes(e,part,inherited,extra));}
      else if(name==="commentRangeStart"||name==="commentReference")output.push({type:"importField",attrs:{instruction:"comment:"+attr(e,"id"),originId:location}});
      else if(name==="footnoteReference"||name==="endnoteReference"){output.push(textNode(attr(e,"id"),[...extra,{type:"superscript"}]),{type:"importField",attrs:{instruction:name+":"+attr(e,"id"),originId:location}});supported("note-references");}
      else if(["rPr","pPr","bookmarkEnd","commentRangeEnd","proofErr","lastRenderedPageBreak","permStart","permEnd"].includes(name))continue;
      else if(name==="AlternateContent"){const branch=child(e,"Fallback")||child(e,"Choice");if(branch)output.push(...inlineNodes(branch,part,inherited,extra));issue("alternate-content",location,"Alternative representation selected; original branches retained.");}
      else if(["sdt","sdtContent","smartTag","customXml","txbxContent","txbx"].includes(name)){issue(name,location,"Fallback text retained; specialized behavior is not editable.");output.push(...inlineNodes(e,part,inherited,extra));}
      else {const text=all(e,"t").map(t=>t.textContent||"").join("");issue(name,location,"Unsupported inline element retained as text or placeholder.");output.push(textNode(text||`[Unsupported ${name}]`,extra));}
    }
    return output;
  }
  let currentSection=0;
  function blocks(el:Element,part:string):N[]{
    const output:N[]=[];
    for(const e of children(el)){check();const name=e.localName,location=origin(e,part);
      if(name==="p"){
        const pr=child(e,"pPr"),styleId=val(pr,"pStyle")||defaultP,base=style(styleId),props={...defaultsP,...base.p,...paragraphProps(pr)},run={...defaultsR,...base.r,...runProps(child(pr,"rPr"))};
        let prefix="";if(props.num&&typeof props.num==="object"){const num=props.num as {id:string;level:number};if(num.id!=="0"){const list=listLabel(num.id,num.level);prefix=list.label+"\t";props.numbering={...num,label:list.label,definition:list.properties};Object.assign(props,{...(list.properties.p as Props),...props});supported("numbered-paragraphs");}}
        const heading=Number(props.outlineLevel??(/^heading\s*([1-6])/i.exec(styles[styleId]?.name||"")?.[1] ? Number(/^heading\s*([1-6])/i.exec(styles[styleId]?.name||"")![1])-1:-1));
        const attrs:Props={...props,originId:location,styleId,styleName:styles[styleId]?.name||styleId,sectionIndex:currentSection,ooxml:{paragraph:props,runDefaults:run}};
        if(attrs.lineRule==="auto"&&attrs.lineHeight==="1")attrs.lineHeight="normal";
        const content=[...(prefix?[textNode(prefix,marksFor(run))]:[]),...inlineNodes(e,part,run)];
        if(props.pageBreakBefore)output.push({type:"manualPageBreak",attrs:{originId:location+":before"}});
        // Inline page breaks split paragraph flow without synthesizing source content.
        let segment:N[]=[];const flush=()=>{output.push({type:heading>=0&&heading<6?"heading":"paragraph",attrs:{...attrs,...(heading>=0&&heading<6?{level:heading+1}:{})},...(segment.length?{content:segment}:{})});segment=[];};
        for(const n of content){if(n.type==="importBreak"){flush();output.push({type:"manualPageBreak",attrs:{originId:n.attrs?.originId,ooxml:n.attrs}});if(n.attrs?.kind==="column")issue("column-break",location,"Column break displayed as page break; source kind retained.");}else segment.push(n);}flush();supported("paragraphs");
        if(child(pr,"sectPr")){output.push({type:"sectionBreak",attrs:{sectionId:String(currentSection),originId:location+":section",ooxml:{sectionIndex:currentSection}}});currentSection++;}
      }else if(name==="tbl"){
        const pr=child(e,"tblPr"),grid=children(child(e,"tblGrid"),"gridCol").map(c=>twips(attr(c,"w"))),tableBorder=borders(child(pr,"tblBorders"));
        const rows:N[]=[],active=new Map<number,{node:N;row:number}>();let rowIndex=0;
        for(const row of children(e,"tr")){
          const rowPr=child(row,"trPr"),height=child(rowPr,"trHeight"),cells:N[]=[];let column=Number(val(rowPr,"gridBefore")||0);
          for(const cell of children(row,"tc")){
            const cp=child(cell,"tcPr"),span=Number(val(cp,"gridSpan")||1),merge=child(cp,"vMerge"),cellContent=blocks(cell,part);let previous=active.get(column);
            if(!Number.isInteger(span)||span<1||span>128||column+span>256)throw new Error("DOCX table column spans exceed safe import limits.");
            if(merge&&attr(merge)!=="restart"&&previous&&previous.row===rowIndex-1){previous.node.attrs!.rowspan=Number(previous.node.attrs!.rowspan||1)+1;previous.row=rowIndex;if(cellContent.some(n=>n.content?.length)){previous.node.content!.push(...cellContent);issue("vmerge-content",origin(cell,part),"Continuation-cell content appended to merge origin.");}for(let c=column;c<column+span;c++)active.set(c,previous);column+=span;continue;}
            const width=child(cp,"tcW"),margins=child(cp,"tcMar")||child(pr,"tblCellMar"),padding=Object.fromEntries(children(margins).map(m=>[m.localName,twips(attr(m,"w"))]));
            const node:N={type:on(child(rowPr,"tblHeader"))?"tableHeader":"tableCell",attrs:{colspan:span,rowspan:1,colwidth:grid.length?grid.slice(column,column+span).map(w=>Math.max(1,Math.round(w))):null,backgroundColor:hex(attr(child(cp,"shd"),"fill")),originId:origin(cell,part),ooxml:{width:{type:attr(width,"type"),value:attr(width,"w")},borders:{...tableBorder,...borders(child(cp,"tcBorders"))},padding,verticalAlign:val(cp,"vAlign")}},content:cellContent.length?cellContent:[{type:"paragraph"}]};
            cells.push(node);previous={node,row:rowIndex};for(let c=column;c<column+span;c++){if(merge)active.set(c,previous);else active.delete(c);}column+=span;supported("table-cells");
          }
          if(cells.length)rows.push({type:"tableRow",attrs:{originId:origin(row,part),preventSplit:on(child(rowPr,"cantSplit")),ooxml:{height:twips(attr(height)),heightRule:attr(height,"hRule"),repeatHeader:on(child(rowPr,"tblHeader")),borders:borders(child(rowPr,"tblBorders"))}},content:cells});
          else if(children(row,"tc").length)issue("fully-merged-row",origin(row,part),"Empty continuation row retained in original OOXML; preview merge geometry may differ.");
          rowIndex++;
        }
        if(rows.length)output.push({type:"table",attrs:{originId:location,sectionIndex:currentSection,ooxml:{grid,borders:tableBorder,alignment:val(pr,"jc"),width:{type:attr(child(pr,"tblW"),"type"),value:attr(child(pr,"tblW"),"w")}}},content:rows});supported("tables");
      }else if(["sectPr","tcPr","tblPr","trPr"].includes(name))continue;
      else if(name==='sdt'&&all(e,'docPartGallery').some(el=>attr(el)==='Table of Contents')){const entries=all(child(e,'sdtContent')||e,'p').map(p=>all(p,'t').map(t=>t.textContent||'').join('')).filter(Boolean).map(t=>{const m=t.match(/^(.*?)(\d+)$/);return {title:m?.[1]||t,page:Number(m?.[2])||1,level:1,pos:0};});output.push({type:'tableOfContents',attrs:{originId:location,entries}});supported('table-of-contents');}
      else if(["sdt","sdtContent","customXml","ins","AlternateContent"].includes(name)){issue(name,location,"Container fallback content imported; specialized behavior retained only in source.");output.push(...blocks(e,part));}
      else {issue(name,location,"Unsupported block preserved as text or visible placeholder.");const fallback=all(e,"t").map(t=>t.textContent||"").join("");output.push({type:"importUnsupported",attrs:{originId:location,feature:name,label:fallback||`Unsupported ${name} — original content preserved`}});}
    }
    return output;
  }
  const body=all(main,"body")[0];if(!body)throw new Error("The DOCX document has no body.");
  const sections:SectionSettings[]=all(body,"sectPr").map((s,index)=>{const size=child(s,"pgSz"),m=child(s,"pgMar"),refs=(name:string)=>Object.fromEntries(children(s,name).map(e=>[attr(e,"type")||"default",rels(actualPart)[attr(e,"id")]?.target||""]));return {index,width:twips(attr(size,"w")||12240),height:twips(attr(size,"h")||15840),orientation:attr(size,"orient")==="landscape"?"landscape":"portrait",margins:{top:twips(attr(m,"top")||1440),right:twips(attr(m,"right")||1440),bottom:twips(attr(m,"bottom")||1440),left:twips(attr(m,"left")||1440)},headerDistance:twips(attr(m,"header")||720),footerDistance:twips(attr(m,"footer")||720),columns:Number(attr(child(s,"cols"),"num")||1),breakType:val(s,"type")||"nextPage",headers:refs("headerReference"),footers:refs("footerReference")};});
  const content=blocks(body,actualPart);
  for(const section of sections){
    if(!Number.isFinite(section.width)||!Number.isFinite(section.height)||section.width<48||section.height<48||section.width>5000||section.height>5000||Object.values(section.margins).some(m=>!Number.isFinite(m)||Math.abs(m)>5000))throw new Error("DOCX page measurements exceed safe import limits.");
  }
  for(const section of sections)for(const part of [...Object.values(section.headers),...Object.values(section.footers)]){if(!part)continue;const doc=xml(part);if(doc){const counters=Array.from(counts.entries()).map(([key,value])=>[key,[...value]] as [string,number[]]);headersFooters[part]=blocks(doc.documentElement,part);counts.clear();counters.forEach(([k,v])=>counts.set(k,v));supported("headers-footers");}}
  if(sections.some(s=>s.columns>1))issue("multi-column","sections","Column settings preserved; current pagination previews one flowing column.");
  const sectionGeometry=(nodes:N[])=>nodes.forEach(n=>{if(n.attrs&&["paragraph","heading","table"].includes(n.type)){const s=sections[Number(n.attrs.sectionIndex)||0],first=sections[0];if(s&&first)n.attrs.ooxml={...(n.attrs.ooxml as Props),sectionGeometry:{width:s.width-s.margins.left-s.margins.right,left:(first.width-s.width)/2+s.margins.left-first.margins.left}};}});
  sectionGeometry(content);
  if(sections.some(s=>s.breakType==="continuous"))issue("continuous-section","sections","Compatible single-column geometry continues on the same page; changed geometry previews on a new page.");
  for(const [name,raw]of Object.entries(files))if(/\.xml$|\.rels$/.test(name)&&!parts[name]&&raw.length<=IMPORT_LIMITS.xmlBytes){check();xml(name);}
  report.parseMs=performance.now()-started;report.summary=`Imported ${report.supported.paragraphs||0} paragraphs${report.issues.length?` with ${report.issues.reduce((n,i)=>n+i.count,0)} compatibility notices`:""}.`;
  const headerOptions={differentFirst:Object.fromEntries(all(body,'sectPr').map((s,i)=>[i,on(child(s,'titlePg'))])),differentEven:on(child(xml(related('settings','word/settings.xml'))?.documentElement,'evenAndOddHeaders'))};
  const result:NativeImport={document:{type:"doc",attrs:{importMetadata:{sections,comments,notes,headersFooters,headerOptions}},content:content.length?content:[{type:"paragraph"}]},sections,parts,comments,notes,headersFooters,styles,numbering:{abstracts,numbers},report,origins};
  return result;
}
