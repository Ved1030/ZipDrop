import JSZip from "jszip";
import { DOMParser, XMLSerializer } from "@xmldom/xmldom";
import { Document as DocxDocument, Paragraph, Packer } from "docx";
import { importDocx, inspectPackage } from "./import";
import { imageSettings } from "../image-model";
import { originalFont } from "../fonts";
import type { ImportNode as N, NativeImport, SectionSettings } from "./types";
import type { DocumentLayout } from "../paginated-types";
import type { LayoutData } from '../document-layout';
type A=Record<string,unknown>;
export interface ExportOptions {original?:ArrayBuffer|null;session?:NativeImport|null;baseline?:N|null;layout?:DocumentLayout;title?:string}
export interface ExportResult {bytes:Uint8Array;mode:"original"|"patch"|"generate";warnings:string[];changedParts:string[]}
const W="http://schemas.openxmlformats.org/wordprocessingml/2006/main",R="http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const xml=(s:string)=>{if(/<!DOCTYPE|<!ENTITY/i.test(s))throw new Error("Unsafe XML in original package.");let error="";const doc=new DOMParser({errorHandler:{warning:m=>error=m,error:m=>error=m,fatalError:m=>error=m}}).parseFromString(s,"application/xml") as unknown as Document;if(error)throw new Error("Malformed original XML.");return doc;};
const serialize=(n:globalThis.Node)=>new XMLSerializer().serializeToString(n as never);
const elements=(e:globalThis.Node)=>Array.from(e.childNodes).filter((c):c is Element=>c.nodeType===1);
const child=(e:globalThis.Node,name:string)=>elements(e).find(c=>c.localName===name);
const escape=(v:unknown)=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[c]!)).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,"");
const tag=(name:string,attrs:A={},inside="")=>`<${name}${Object.entries(attrs).filter(([,v])=>v!==undefined&&v!==null).map(([k,v])=>` ${k}="${escape(v)}"`).join("")}${inside?">"+inside+`</${name}>`:"/>"}`;
const px=(v:unknown)=>Math.round(Number(String(v??0).replace(/px$/,""))*15)||0;
const color=(v:unknown)=>String(v||"").replace(/^#/,"");
export function canonical(node:N):string {
 const clean=(value:unknown,key=""):unknown=>{
  if(["imageId","imageAnchorId","anchorId","originalWidth","originalHeight","originalRef"].includes(key))return undefined;
  if(Array.isArray(value)){const out=value.map(v=>clean(v)).filter(v=>v!==undefined);return key==="marks"?out.sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))):out;}
  if(value&&typeof value==="object"){const out:A={};Object.keys(value).sort().forEach(k=>{const v=clean((value as A)[k],k);if(v!==undefined&&v!==null&&v!==""&&v!==false&&v!==0&&!(typeof v==="object"&&Object.keys(v).length===0))out[k]=v;});return out;}
  return value;
 };
 const normalize=(n:N):N=>({...n,attrs:n.type==="image"?{...n.attrs,...imageSettings(n.attrs||{})}:n.attrs,content:n.content?.map(normalize)});
 return JSON.stringify(clean(normalize(node)));
}
export function modelText(node:N):string {if(node.type==="text")return node.text||"";if(node.type==="hardBreak")return "\n";if(node.type==="manualPageBreak")return "\f";const value=(node.content||[]).map(modelText).join("");return value+(["paragraph","heading","tableRow"].includes(node.type)?"\n":"");}
export async function exportNativeDocx(model:N,options:ExportOptions={}):Promise<ExportResult>{
 const layoutState=(model.attrs?.layoutData||{}) as LayoutData;
 const warnings:string[]=[],changed=new Set<string>();let zip:JSZip,session=options.session,original=options.original,mode:ExportResult['mode']="generate";
 const warn=(s:string)=>{if(!warnings.includes(s))warnings.push(s);};
 if(original){try{inspectPackage(new Uint8Array(original));zip=await JSZip.loadAsync(original);session=session?.origins?session:importDocx(new Uint8Array(original));mode="patch";}catch{warn("The original package could not be patched; Generate Mode may lose unsupported formatting.");original=null;}}
 if(!original){zip=await JSZip.loadAsync(await Packer.toArrayBuffer(new DocxDocument({creator:"ZipDrop",title:options.title||"Document",sections:[{children:[new Paragraph("")]}]})));if(options.session||model.attrs?.importMetadata)warn("Original DOCX bytes are unavailable; Generate Mode cannot preserve all original package parts.");}
 const archive=zip!;
 const mainPart=session?Object.keys(session.parts).find(p=>/\/document\.xml$/.test(p))||"word/document.xml":"word/document.xml";
 const main=xml(await archive.file(mainPart)!.async("string")),body=Array.from(main.getElementsByTagNameNS(W,"body"))[0];if(!body)throw new Error("DOCX document body is missing.");
 const baseline=options.baseline||session?.document;
 const layoutMatches=()=>{const s=session?.sections[0],l=options.layout;if(!s||!l)return true;const dimensions:Record<string,[number,number]>={A4:[794,1123],A3:[1123,1587],A5:[559,794],Letter:[816,1056],Legal:[816,1344]};let [w,h]=l.pageSize==="Custom"?[l.customWidth||794,l.customHeight||1123]:dimensions[l.pageSize]||dimensions.A4;if(l.orientation==="landscape")[w,h]=[h,w];return Math.abs(w-s.width)<1&&Math.abs(h-s.height)<1&&Object.keys(s.margins).every(k=>Math.abs(s.margins[k as keyof typeof s.margins]-l.margins[k as keyof typeof l.margins])<.1);};
 if(original&&baseline&&canonical(model)===canonical(baseline)&&layoutMatches())return {bytes:new Uint8Array(original.slice(0)),mode:"original",warnings,changedParts:[]};
 const sourceDocs=new Map<string,Document>();
 const source=(id:unknown):Element|undefined=>{if(mode!=="patch"||!id||!session?.origins)return;const loc=session.origins[String(id)];if(!loc)return;let doc=sourceDocs.get(loc.part);if(!doc){const raw=session.parts[loc.part];if(!raw)return;doc=xml(raw);sourceDocs.set(loc.part,doc);}let el:Element=doc.documentElement;for(const index of loc.path){el=elements(el)[index];if(!el)return;}return el;};
 const baseNodes=new Map<string,N>();const index=(n:N)=>{if(n.attrs?.originId)baseNodes.set(String(n.attrs.originId),n);n.content?.forEach(index);};if(baseline)index(baseline);
 const relPart=mainPart.replace(/([^/]+)$/,"_rels/$1.rels"),rels=xml(await archive.file(relPart)?.async("string")||`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>`),ct=xml(await archive.file("[Content_Types].xml")!.async("string"));
 let relationship=1,drawing=Math.max(0,...Array.from(main.getElementsByTagNameNS("*","docPr")).map(e=>Number(e.getAttribute("id"))||0))+1,mediaIndex=1;const mediaCache=new Map<string,string>();
 const addRel=(type:string,target:string,external=false)=>{const existing=elements(rels.documentElement).find(e=>e.getAttribute("Type")===R+"/"+type&&e.getAttribute("Target")===target);if(existing)return existing.getAttribute("Id")!;let id:string;do{id="zdExport"+relationship++;}while(elements(rels.documentElement).some(e=>e.getAttribute("Id")===id));const e=rels.createElementNS("http://schemas.openxmlformats.org/package/2006/relationships","Relationship");e.setAttribute("Id",id);e.setAttribute("Type",R+"/"+type);e.setAttribute("Target",target);if(external)e.setAttribute("TargetMode","External");rels.documentElement.appendChild(e);changed.add(relPart);return id;};
 const mergeProperties=(originalElement:Element|undefined,kind:string,updates:Record<string,string|null>)=>{const doc=xml(`<root xmlns:w="${W}">${originalElement?serialize(originalElement):`<w:${kind}/>`}</root>`),root=elements(doc.documentElement)[0];Object.entries(updates).forEach(([name,value])=>{elements(root).filter(e=>e.localName===name).forEach(e=>root.removeChild(e));if(value){const wrapper=xml(`<root xmlns:w="${W}" xmlns:r="${R}">${value}</root>`);elements(wrapper.documentElement).forEach(e=>root.appendChild(doc.importNode(e,true)));}});return serialize(root);};
 const runProperties=(n:N,old?:Element)=>{const style=n.marks?.find(m=>m.type==="textStyle")?.attrs||{},updates:Record<string,string|null>={};for(const [mark,key]of [["bold","b"],["italic","i"],["strike","strike"],["underline","u"],["subscript","vertAlign"],["superscript","vertAlign"]]){const active=n.marks?.some(m=>m.type===mark);if(key==="vertAlign"){if(active)updates[key]=tag("w:vertAlign",{"w:val":mark});}else updates[key]=active?tag("w:"+key,key==="u"?{"w:val":"single"}:{}):tag("w:"+key,{"w:val":key==="u"?"none":"0"});}
   if(!n.marks?.some(m=>["subscript","superscript"].includes(m.type)))updates.vertAlign=tag("w:vertAlign",{"w:val":"baseline"});
   if(style.fontFamily)updates.rFonts=tag("w:rFonts",{"w:ascii":originalFont(style.fontFamily),"w:hAnsi":originalFont(style.fontFamily),"w:eastAsia":originalFont(style.fontFamily),"w:cs":originalFont(style.fontFamily)});
   if(style.fontSize)updates.sz=tag("w:sz",{"w:val":Math.round(Number(style.fontSize)*1.5)});if(style.color)updates.color=tag("w:color",{"w:val":color(style.color)});
   const highlight=n.marks?.find(m=>m.type==="highlight")?.attrs?.color;if(highlight)updates.shd=tag("w:shd",{"w:fill":color(highlight),"w:val":"clear"});
   if(style.letterSpacing!==undefined)updates.spacing=tag("w:spacing",{"w:val":px(style.letterSpacing)});for(const key of ["smallCaps","caps"])if(style[key])updates[key]=tag("w:"+key);
   return mergeProperties(old,"rPr",updates);
 };
 const addImage=(n:N)=>{
   const a=n.attrs||{},s=imageSettings(a),src=String(a.src||"");let id=mediaCache.get(src);
   if(!id){const match=src.match(/^data:image\/(png|jpeg|gif|webp);base64,([\s\S]+)$/);if(!match)throw new Error("An image source is unavailable for export. Replace remote/blob images with a local image before downloading.");const ext=match[1]==="jpeg"?"jpg":match[1];let name;do{name=`zd-image-${mediaIndex++}.${ext}`;}while(archive.file(`word/media/${name}`));archive.file(`word/media/${name}`,match[2],{base64:true});changed.add(`word/media/${name}`);id=addRel("image","media/"+name);mediaCache.set(src,id);if(!elements(ct.documentElement).some(e=>e.getAttribute("Extension")===ext)){const e=ct.createElementNS(ct.documentElement.namespaceURI!,"Default");e.setAttribute("Extension",ext);e.setAttribute("ContentType","image/"+match[1]);ct.documentElement.appendChild(e);changed.add("[Content_Types].xml");}if(ext==="webp")warn("WebP media is preserved; compatibility depends on the Word/LibreOffice version.");}
   const cx=Math.round(s.width*9525),cy=Math.round(s.height*9525),distance=Math.round(s.distance*9525),floating=s.wrap!=="inline",meta=(a.ooxml||{}) as A;
   if(meta.wrap==="wrapTight"||meta.wrap==="wrapThrough")warn("Imported tight/through wrapping is retained only when its original drawing is untouched; edited images use their current fallback wrap.");
   const pos=(axis:"H"|"V",offset:number)=>tag("wp:position"+axis,{relativeFrom:s.positionReference==="page"?"page":axis==="H"?"column":"paragraph"},tag("wp:posOffset",{},Math.round(offset*9525).toString()));
   const wrap=s.wrap==="square"?tag("wp:wrapSquare",{wrapText:"bothSides"}):s.wrap==="topBottom"?tag("wp:wrapTopAndBottom"):tag("wp:wrapNone");
   const contents=tag("wp:extent",{cx,cy})+tag("wp:effectExtent",{l:0,t:0,r:0,b:0})+(floating?wrap:"")+tag("wp:docPr",{id:drawing++,name:String(a.imageId||"ZipDrop image"),descr:a.alt||"",title:a.title||""})+tag("wp:cNvGraphicFramePr",{},tag("a:graphicFrameLocks",{"xmlns:a":"http://schemas.openxmlformats.org/drawingml/2006/main",noChangeAspect:s.aspectLock?1:0}))+tag("a:graphic",{"xmlns:a":"http://schemas.openxmlformats.org/drawingml/2006/main"},tag("a:graphicData",{uri:"http://schemas.openxmlformats.org/drawingml/2006/picture"},tag("pic:pic",{"xmlns:pic":"http://schemas.openxmlformats.org/drawingml/2006/picture"},tag("pic:nvPicPr",{},tag("pic:cNvPr",{id:0,name:String(a.originalRef||"image")})+tag("pic:cNvPicPr"))+tag("pic:blipFill",{},tag("a:blip",{"r:embed":id})+tag("a:srcRect",Object.fromEntries(Object.entries(s.crop).map(([k,v])=>[k,Math.round(v*100000)])))+tag("a:stretch",{},tag("a:fillRect")))+tag("pic:spPr",{},tag("a:xfrm",{rot:Math.round(s.rotation*60000),flipH:s.flipX?1:0,flipV:s.flipY?1:0},tag("a:off",{x:0,y:0})+tag("a:ext",{cx,cy}))+tag("a:prstGeom",{prst:"rect"},tag("a:avLst"))))));
   const container=floating?tag("wp:anchor",{distT:distance,distB:distance,distL:distance,distR:distance,simplePos:0,relativeHeight:s.zOrder,behindDoc:s.wrap==="behind"?1:0,locked:0,layoutInCell:1,allowOverlap:1},tag("wp:simplePos",{x:0,y:0})+pos("H",s.offsetX)+pos("V",s.offsetY)+contents):tag("wp:inline",{distT:0,distB:0,distL:0,distR:0},contents);
   return tag("w:r",{},tag("w:drawing",{"xmlns:wp":"http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"},container));
 };
 let bookmark=10000;
 const inline=(n:N):string=>{
   const a=n.attrs||{},old=source(a.originId),base=baseNodes.get(String(a.originId));
   if(n.type==="importBookmark"){const id=old?.getAttribute("w:id")||String(bookmark++);if(old)warn("A bookmark in an edited paragraph is preserved as a point bookmark because its range end is not present in the editor model.");return tag("w:bookmarkStart",{"w:id":id,"w:name":a.name})+tag("w:bookmarkEnd",{"w:id":id});}
   if(n.type==='documentField')return tag('w:fldSimple',{'w:instr':String(a.kind)},tag('w:r',{},tag('w:t',{},escape(a.value))));
   if(n.type==='documentNote'){const kind=String(a.kind)==='endnote'?'endnote':'footnote';return tag('w:r',{},tag('w:'+kind+'Reference',{'w:id':noteId(String(a.id),kind)}));}
   if(n.type==="importField"){
     const instruction=String(a.instruction||"");
     if(/^(footnoteReference|endnoteReference):/.test(instruction)){const [name,id]=instruction.split(":");return tag("w:r",{},tag("w:"+name,{"w:id":id}));}
     if(instruction.startsWith("comment:"))return tag("w:r",{},tag("w:commentReference",{"w:id":instruction.slice(8)}));
     warn("Fields in edited paragraphs are represented by preserved instructions and cached text; update fields in Word when needed.");return tag("w:fldSimple",{"w:instr":instruction},tag("w:r",{},tag("w:t",{}," ")));
   }
   if(old&&base&&canonical(n)===canonical(base))return ["drawing","pict"].includes(old.localName)?tag("w:r",{},serialize(old)):serialize(old);
   if(n.type==="image")return addImage(n);
   if(n.type==="hardBreak")return tag("w:r",{},tag("w:br"));
   if(n.type==="importRule")return tag("w:r",{},tag("w:t",{},"────────────────"));
   if(n.type!=="text"){warn("Unsupported inline element "+n.type+" was exported as visible fallback text.");return tag("w:r",{},tag("w:t",{},escape(modelText(n)||`[${n.type}]`)));}
   const originalRun=source(n.marks?.find(m=>m.type==="ooxmlRun")?.attrs?.originId),rPr=runProperties(n,originalRun?child(originalRun,"rPr"):undefined);
   const text=(n.text||"").split(/([\t\n])/).map(v=>v==="\t"?tag("w:tab"):v==="\n"?tag("w:br"):v?tag("w:t",{"xml:space":"preserve"},escape(v)):"").join("");
   const run=tag("w:r",{},rPr+text),link=n.marks?.find(m=>m.type==="link")?.attrs?.href;
   if(link&&String(link).startsWith("#"))return tag("w:hyperlink",{"w:anchor":String(link).slice(1)},run);
   if(link&&/^(https?:|mailto:)/i.test(String(link)))return tag("w:hyperlink",{"r:id":addRel("hyperlink",String(link),true)},run);
   return run;
 };
 const paragraphProperties=(n:N,old?:Element)=>{
   const a=n.attrs||{},updates:Record<string,string|null>={};if(a.styleId)updates.pStyle=tag("w:pStyle",{"w:val":a.styleId});else if(n.type==="heading")updates.pStyle=tag("w:pStyle",{"w:val":"Heading"+String(a.level||1)});
   if(a.textAlign)updates.jc=tag("w:jc",{"w:val":a.textAlign==="justify"?"both":a.textAlign});
   if(a.indentLeft!==undefined||a.indentRight!==undefined||a.firstLine!==undefined)updates.ind=tag("w:ind",{"w:left":px(a.indentLeft),"w:right":px(a.indentRight),...(Number(a.firstLine)<0?{"w:hanging":-px(a.firstLine)}:{"w:firstLine":px(a.firstLine)})});
   const line=String(a.lineHeight||"normal");updates.spacing=tag("w:spacing",{"w:before":px(a.spaceBefore),"w:after":px(a.spaceAfter),...(line!=="normal"?{"w:line":line.endsWith("px")?px(line):Math.round(Number(line)*240),"w:lineRule":a.lineRule||(line.endsWith('px')?'exact':'auto')}:{})});
   for(const key of ["keepNext","keepLines","pageBreakBefore","widowControl"])if(a[key]!==null&&a[key]!==undefined)updates[key]=tag("w:"+key,{'w:val':a[key]?1:0});
   if(a.paragraphShading)updates.shd=tag("w:shd",{"w:fill":color(a.paragraphShading)});
   if(a.paragraphBorder)updates.pBdr=tag('w:pBdr',{},borderXml(Object.fromEntries(['top','left','bottom','right'].map(side=>[side,a.paragraphBorder]))));
   if(Array.isArray(a.cellTextStyle)&&a.cellTextStyle.length)updates.rPr=runProperties({type:'text',text:'',marks:a.cellTextStyle as N['marks']});
   if(Array.isArray(a.tabs))updates.tabs=tag('w:tabs',{},(a.tabs as Array<{position:number;align:string;leader?:string}>).map(t=>tag('w:tab',{'w:pos':px(t.position),'w:val':t.align||'left','w:leader':t.leader||undefined})).join(''));
   const num=a.numbering as {id?:string;level?:number}|undefined;if(num?.id)updates.numPr=tag("w:numPr",{},tag("w:ilvl",{"w:val":num.level||0})+tag("w:numId",{"w:val":num.id}));
   return mergeProperties(old,"pPr",updates);
 };
 const borderXml=(value:unknown)=>{if(!value||typeof value!=="object")return "";return Object.entries(value as A).map(([side,raw])=>{const m=String(raw).match(/([\d.]+)px\s+(\w+)\s+#([\da-f]+)/i);return tag("w:"+side,m?{"w:val":m[2]==="solid"?"single":m[2],"w:sz":Math.max(1,Math.round(Number(m[1])*6)),"w:color":m[3]}:{"w:val":"nil"});}).join("");};
 const block=(n:N):string=>{
   const a=n.attrs||{},old=source(a.originId),base=baseNodes.get(String(a.originId));if(old&&base&&canonical(n)===canonical(base)&&!(layoutState.sections&&old.localName==='p'&&child(child(old,'pPr')||old,'sectPr')))return serialize(old);
   if(n.type==="paragraph"||n.type==="heading"){
     let content=n.content||[];const num=a.numbering as {label?:string}|undefined;if(num?.label&&content[0]?.text?.startsWith(num.label+"\t"))content=[{...content[0],text:content[0].text!.slice(num.label.length+1)},...content.slice(1)];
     let output=content.filter(c=>c.type!=="text"||c.text).map(inline).join("");
     if(old){const known=new Set(["pPr","r","hyperlink","bookmarkStart","bookmarkEnd","commentRangeStart","commentRangeEnd","fldSimple","ins","del","proofErr"]);for(const e of elements(old))if(!known.has(e.localName)){output+=serialize(e);warn("Unsupported paragraph content was retained alongside edited content; its placement may differ.");}}
     let properties=paragraphProperties(n,old?child(old,"pPr"):undefined);
     if(layoutState.sections&&old&&child(child(old,'pPr')||old,'sectPr')){const s=layoutState.sections[Number(a.sectionIndex)||0];if(s){const doc=xml(`<root xmlns:w="${W}" xmlns:r="${R}">${properties}</root>`);properties=mergeProperties(elements(doc.documentElement)[0],'pPr',{sectPr:sectionXml(s)});}}
     if(a.linkId){const id=String(bookmark++);output=tag('w:bookmarkStart',{'w:id':id,'w:name':a.linkId})+output+tag('w:bookmarkEnd',{'w:id':id});}
     return tag("w:p",{},properties+output);
   }
   if(n.type==="manualPageBreak")return tag("w:p",{},tag("w:r",{},tag("w:br",{"w:type":"page"})));
   if(n.type==="sectionBreak"){if(String(a.originId||"").endsWith(":section"))return "";const all=layoutState.sections||session?.sections;const previous=all?.[Math.max(0,Number(a.sectionId)-1)]||all?.[0];return tag("w:p",{},tag("w:pPr",{},sectionXml(previous?{...previous,breakType:String(a.breakType||'nextPage')}:undefined)));}
   if(n.type==='tableOfContents'){const entries=(a.entries||[]) as Array<{title:string;page:number}>;return tag('w:sdt',{},tag('w:sdtPr',{},tag('w:docPartObj',{},tag('w:docPartGallery',{'w:val':'Table of Contents'})))+tag('w:sdtContent',{},tag('w:p',{},tag('w:r',{},tag('w:fldChar',{'w:fldCharType':'begin'}))+tag('w:r',{},tag('w:instrText',{'xml:space':'preserve'},' TOC \\o "1-3" \\h \\z \\u '))+tag('w:r',{},tag('w:fldChar',{'w:fldCharType':'separate'})))+entries.map(item=>tag('w:p',{},tag('w:r',{},tag('w:t',{},escape(item.title)))+tag('w:r',{},tag('w:tab'))+tag('w:r',{},tag('w:t',{},item.page.toString())))).join('')+tag('w:p',{},tag('w:r',{},tag('w:fldChar',{'w:fldCharType':'end'})))));}
   if(n.type==="table"){
     const metadata=(a.ooxml||{}) as A;const grid=(metadata.grid as number[]|undefined)||Array.from({length:n.content?.[0]?.content?.reduce((sum,c)=>sum+Number(c.attrs?.colspan||1),0)||1},()=>160);
     const active=new Map<number,{remaining:number;span:number;fill?:string}>();let rows="";
     for(const row of n.content||[]){let col=0,cells="";const rowOld=source(row.attrs?.originId);const continuation=()=>{const record=active.get(col)!;const result=tag("w:tc",{},tag("w:tcPr",{},(record.span>1?tag("w:gridSpan",{"w:val":record.span}):"")+tag("w:vMerge")+(record.fill?tag("w:shd",record.fill==='transparent'?{"w:val":"nil","w:fill":"auto"}:{"w:val":"clear","w:fill":color(record.fill)}):""))+tag("w:p"));record.remaining--;if(!record.remaining)active.delete(col);col+=record.span;return result;};for(const cell of row.content||[]){while(active.has(col))cells+=continuation();
       const c=cell.attrs||{},m=(c.ooxml||{}) as A,span=Number(c.colspan||1),cellOld=source(c.originId);const updates:Record<string,string|null>={gridSpan:span>1?tag("w:gridSpan",{"w:val":span}):null,vMerge:Number(c.rowspan)>1?tag("w:vMerge",{"w:val":"restart"}):null};if(Number(c.rowspan)>1)active.set(col,{remaining:Number(c.rowspan)-1,span,fill:c.backgroundColor as string|undefined});
       if(c.backgroundColor)updates.shd=c.backgroundColor==='transparent'?tag("w:shd",{"w:val":"nil","w:fill":"auto"}):tag("w:shd",{"w:val":"clear","w:fill":color(c.backgroundColor)});if(m.borders)updates.tcBorders=tag("w:tcBorders",{},borderXml(m.borders));if(m.padding)updates.tcMar=tag("w:tcMar",{},Object.entries(m.padding as A).map(([k,v])=>tag("w:"+k,{"w:w":px(v),"w:type":"dxa"})).join(""));if(m.verticalAlign)updates.vAlign=tag("w:vAlign",{"w:val":m.verticalAlign});if(c.colwidth)updates.tcW=tag("w:tcW",{"w:type":"dxa","w:w":(c.colwidth as number[]).reduce((s,v)=>s+px(v),0)});
       cells+=tag("w:tc",{},mergeProperties(cellOld?child(cellOld,"tcPr"):undefined,"tcPr",updates)+(cell.content||[{type:"paragraph"}]).map(block).join(""));col+=span;
     }while(col<grid.length&&active.has(col))cells+=continuation();
       rows+=tag("w:tr",{},mergeProperties(rowOld?child(rowOld,"trPr"):undefined,"trPr",{cantSplit:row.attrs?.preventSplit?tag('w:cantSplit'):null,...((row.attrs?.ooxml as A)?.repeatHeader||row.content?.every(c=>c.type==="tableHeader")?{tblHeader:tag("w:tblHeader")}:{}),...((row.attrs?.ooxml as A)?.height?{trHeight:tag("w:trHeight",{"w:val":px((row.attrs!.ooxml as A).height),"w:hRule":(row.attrs!.ooxml as A).heightRule||"atLeast"})}:{})})+cells);
     }
     return tag("w:tbl",{},(old&&child(old,"tblPr")?serialize(child(old,"tblPr")!):tag("w:tblPr",{},tag("w:tblW",{"w:w":5000,"w:type":"pct"})+tag("w:tblBorders",{},borderXml(metadata.borders))))+tag("w:tblGrid",{},grid.map(w=>tag("w:gridCol",{"w:w":px(w)})).join(""))+rows);
   }
   if(["bulletList","orderedList","taskList"].includes(n.type))return renderList(n,0);
   if(n.type==="image")return tag("w:p",{},inline(n));
   if(n.type==="importUnsupported"&&old)return serialize(old);
   if(n.type==="horizontalRule")return tag("w:p",{},tag("w:pPr",{},tag("w:pBdr",{},tag("w:bottom",{"w:val":"single","w:sz":6}))));
   warn("Element "+n.type+" was exported as fallback content.");return n.content?.map(block).join("")||tag("w:p",{},tag("w:r",{},tag("w:t",{},escape(a.label||`[${n.type}]`))));
 };
 let numberingDoc:Document|undefined,numberingId=1000;
 function renderList(n:N,level:number,id?:string):string {const num=id||createNumbering(n.type!=="bulletList");return (n.content||[]).map(item=>(item.content||[]).map(c=>c.type==="paragraph"?block({...c,attrs:{...c.attrs,numbering:{id:num,level:Math.min(8,level)}}}):["bulletList","orderedList","taskList"].includes(c.type)?renderList(c,level+1,c.type===n.type?num:undefined):block(c)).join("")).join("");}
 function createNumbering(ordered:boolean){if(!numberingDoc){numberingDoc=xml(session?.parts['word/numbering.xml']||`<w:numbering xmlns:w="${W}"/>`);addRel("numbering","numbering.xml");}while(Array.from(numberingDoc.getElementsByTagNameNS(W,"num")).some(e=>e.getAttribute("w:numId")===String(numberingId)))numberingId++;const id=numberingId++;const fragment=xml(`<root xmlns:w="${W}">${tag("w:abstractNum",{"w:abstractNumId":id},tag("w:multiLevelType",{"w:val":"multilevel"})+Array.from({length:9},(_,i)=>tag("w:lvl",{"w:ilvl":i},tag("w:start",{"w:val":1})+tag("w:numFmt",{"w:val":ordered?"decimal":"bullet"})+tag("w:lvlText",{"w:val":ordered?`%${i+1}.`:"•"})+tag("w:pPr",{},tag("w:ind",{"w:left":720*(i+1),"w:hanging":360})))).join(""))}${tag("w:num",{"w:numId":id},tag("w:abstractNumId",{"w:val":id}))}</root>`);elements(fragment.documentElement).forEach(e=>numberingDoc!.documentElement.appendChild(numberingDoc!.importNode(e,true)));return String(id);}
 const regionReferences=new Map<number,string>(),noteDocuments=new Map<string,Document>(),noteIds=new Map<string,number>();
 const contentType=(part:string,type:string)=>{if(!elements(ct.documentElement).some(e=>e.getAttribute('PartName')==='/'+part)){const e=ct.createElementNS(ct.documentElement.namespaceURI!,'Override');e.setAttribute('PartName','/'+part);e.setAttribute('ContentType','application/vnd.openxmlformats-officedocument.wordprocessingml.'+type+'+xml');ct.documentElement.appendChild(e);changed.add('[Content_Types].xml');}};
 function noteId(id:string,kind:string){const key=kind+':'+id;if(noteIds.has(key))return noteIds.get(key)!;let doc=noteDocuments.get(kind);if(!doc){doc=xml(session?.parts[`word/${kind}s.xml`]||`<w:${kind}s xmlns:w="${W}"/>`);noteDocuments.set(kind,doc);addRel(kind+'s',kind+'s.xml');contentType(`word/${kind}s.xml`,kind+'s');}const ids=elements(doc.documentElement).map(e=>Number(e.getAttribute('w:id'))||0),next=Math.max(0,...ids)+1;noteIds.set(key,next);const text=layoutState.notes?.[id]?.text||'';const fragment=xml(`<root xmlns:w="${W}">${tag('w:'+kind,{'w:id':next},tag('w:p',{},tag('w:r',{},tag('w:'+kind+'Ref'))+tag('w:r',{},tag('w:t',{'xml:space':'preserve'},escape(' '+text)))))}</root>`);doc.documentElement.appendChild(doc.importNode(elements(fragment.documentElement)[0],true));return next;}
 const clearOrigins=(n:N):N=>({...n,attrs:{...n.attrs,originId:null},marks:n.marks?.filter(m=>m.type!=='ooxmlRun'),content:n.content?.map(clearOrigins)});
 for(const [key,content]of Object.entries(layoutState.regions||{})){
   const [index,kind,variant]=key.split(':'),part=`word/zd-${kind}-${index}-${variant}.xml`;
   const renderedRegion=content.map(n=>block(clearOrigins(n))).join('')||tag('w:p');
   archive.file(part,`<?xml version="1.0" encoding="UTF-8"?><w:${kind==='header'?'hdr':'ftr'} xmlns:w="${W}" xmlns:r="${R}">${renderedRegion}</w:${kind==='header'?'hdr':'ftr'}>`);changed.add(part);contentType(part,kind);
   // New header/footer parts use the generated media/hyperlink relationships.
   archive.file(`word/_rels/zd-${kind}-${index}-${variant}.xml.rels`,serialize(rels));changed.add(`word/_rels/zd-${kind}-${index}-${variant}.xml.rels`);
   const reference=tag(`w:${kind}Reference`,{'w:type':variant,'r:id':addRel(kind,part.slice(5))});
   regionReferences.set(Number(index),(regionReferences.get(Number(index))||'')+reference);
 }
 function sectionXml(section?:SectionSettings){
   const l=options.layout,fallback={index:0,width:794,height:1123,margins:{top:76,right:76,bottom:76,left:76},orientation:'portrait',headerDistance:48,footerDistance:48,columns:1,breakType:'nextPage'};
   const s=section||fallback;
   if(!section&&l){const dims:Record<string,number[]>={A4:[794,1123],A3:[1123,1587],A5:[559,794],Letter:[816,1056],Legal:[816,1344]};let [w,h]=l.pageSize==='Custom'?[l.customWidth||794,l.customHeight||1123]:dims[l.pageSize]||dims.A4;if(l.orientation==='landscape')[w,h]=[h,w];Object.assign(s,{width:w,height:h,margins:l.margins,orientation:l.orientation,columns:l.columns});}
   let references=regionReferences.get(s.index)||'';
   if(section)for(const kind of ['header','footer'] as const)for(const [variant,part]of Object.entries(section[kind==='header'?'headers':'footers']||{})){const key=`${s.index}:${kind}:${variant}`;if(layoutState.regions?.[key]!==undefined||layoutState.linkedRegions?.[key])continue;references+=tag(`w:${kind}Reference`,{'w:type':variant,'r:id':addRel(kind,part.replace(/^word\//,''))});}
   return tag('w:sectPr',{},references+(layoutState.differentFirst?.[s.index]?tag('w:titlePg'):'')+tag('w:type',{'w:val':s.breakType||'nextPage'})+tag('w:pgSz',{'w:w':px(s.width),'w:h':px(s.height),'w:orient':s.orientation})+tag('w:pgMar',Object.fromEntries([...Object.entries(s.margins).map(([k,v])=>['w:'+k,px(v)]),['w:header',px(s.headerDistance)],['w:footer',px(s.footerDistance)]]))+tag('w:cols',{'w:num':s.columns}));
 }
 const originalSect=child(body,"sectPr"),nodes=model.content||[];let rendered="";const seen=new Set<string>();
 for(let i=0;i<nodes.length;i++){const n=nodes[i],id=String(n.attrs?.originId||"");
   const loc=session?.origins?.[id],old=source(id);
   if(mode==="patch"&&old?.localName==="p"&&loc&&baseline){
     const belongs=(candidate:N)=>{const p=session!.origins?.[String(candidate.attrs?.originId||"")];return p?.part===loc.part&&loc.path.every((v,index)=>p.path[index]===v);};
     let end=i+1;while(end<nodes.length&&belongs(nodes[end]))end++;
     if(end>i+1){const group=nodes.slice(i,end),before=(baseline.content||[]).filter(belongs);if(canonical({type:"doc",content:group})===canonical({type:"doc",content:before}))rendered+=serialize(old);else{warn("An edited source paragraph containing a manual break was regenerated; layout may differ.");rendered+=group.map(item=>block({...item,attrs:{...item.attrs,originId:null}})).join("");}i=end-1;seen.add(id);continue;}
   }
   if(id&&seen.has(id)){warn("A source paragraph split by a manual break was regenerated; layout may differ.");rendered+=block({...n,attrs:{...n.attrs,originId:null}});continue;}if(id)seen.add(id);
   if(i===nodes.length-1&&n.type==="manualPageBreak"&&!n.attrs?.originId&&baseline?.content?.at(-1)?.type==="manualPageBreak"&&session?.document.content?.at(-1)?.type!=="manualPageBreak")continue;
   rendered+=block(n);
 }
 if(!rendered)rendered=tag("w:p");
 let finalSection=originalSect?serialize(originalSect):sectionXml(layoutState.sections?.at(-1));
 if(layoutState.sections?.length||layoutState.regions){const s=layoutState.sections?.at(-1)||session?.sections.at(-1);const replacement=xml(`<root xmlns:w="${W}" xmlns:r="${R}">${sectionXml(s)}</root>`);const el=elements(replacement.documentElement)[0],updates:Record<string,string>={};for(const e of elements(el))updates[e.localName]=(updates[e.localName]||'')+serialize(e);for(const kind of ['header','footer'])if(layoutState.linkedRegions?.[`${s?.index||0}:${kind}:default`])updates[kind+'Reference']='';finalSection=originalSect?mergeProperties(originalSect,'sectPr',updates):serialize(el);}
 if(originalSect&&!layoutMatches()&&!layoutState.sections?.length&&!layoutState.regions){const replacement=xml(sectionXml()).documentElement;finalSection=mergeProperties(originalSect,"sectPr",Object.fromEntries(elements(replacement).map(e=>[e.localName,serialize(e)])));}
 const fragment=xml(`<root xmlns:w="${W}" xmlns:r="${R}">${rendered}${finalSection}</root>`);
 while(body.firstChild)body.removeChild(body.firstChild);elements(fragment.documentElement).forEach(e=>body.appendChild(main.importNode(e,true)));
 main.documentElement.setAttribute("xmlns:r",R);archive.file(mainPart,serialize(main));changed.add(mainPart);
 if(changed.has(relPart))archive.file(relPart,serialize(rels));
 for(const [key,note]of Object.entries(layoutState.notes||{})){
   if(!/^(footnoteReference|endnoteReference):/.test(key))continue;
   const kind=note.kind,id=key.split(':')[1],part=`word/${kind}s.xml`;
   let doc=noteDocuments.get(kind);if(!doc){const raw=await archive.file(part)?.async('string');if(!raw)continue;doc=xml(raw);noteDocuments.set(kind,doc);}
   const element=elements(doc.documentElement).find(e=>e.getAttribute('w:id')===id);if(!element)continue;
   while(element.firstChild)element.removeChild(element.firstChild);
   const fragment=xml(`<root xmlns:w="${W}">${tag('w:p',{},tag('w:r',{},tag('w:'+kind+'Ref'))+tag('w:r',{},tag('w:t',{'xml:space':'preserve'},escape(' '+note.text))))}</root>`);
   element.appendChild(doc.importNode(elements(fragment.documentElement)[0],true));
 }
 for(const [kind,doc]of noteDocuments){archive.file(`word/${kind}s.xml`,serialize(doc));changed.add(`word/${kind}s.xml`);}
 if(layoutState.differentEven!==undefined){const settings=xml(await archive.file('word/settings.xml')?.async('string')||`<w:settings xmlns:w="${W}"/>`);elements(settings.documentElement).filter(e=>e.localName==='evenAndOddHeaders').forEach(e=>settings.documentElement.removeChild(e));const e=settings.createElementNS(W,'w:evenAndOddHeaders');e.setAttribute('w:val',layoutState.differentEven?'1':'0');settings.documentElement.appendChild(e);archive.file('word/settings.xml',serialize(settings));changed.add('word/settings.xml');}
 if(numberingDoc){archive.file('word/numbering.xml',serialize(numberingDoc));changed.add('word/numbering.xml');const e=ct.createElementNS(ct.documentElement.namespaceURI!,"Override");e.setAttribute("PartName","/word/numbering.xml");e.setAttribute("ContentType","application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml");if(!elements(ct.documentElement).some(n=>n.getAttribute("PartName")==="/word/numbering.xml")){ct.documentElement.appendChild(e);changed.add('[Content_Types].xml');}}
 if(changed.has('[Content_Types].xml'))archive.file('[Content_Types].xml',serialize(ct));
 // Keep all existing media: other parts may share their relationships.
 const bytes=await archive.generateAsync({type:"uint8array",compression:"DEFLATE"});inspectPackage(bytes);return {bytes,mode,warnings,changedParts:[...changed]};
}
