import {PDFDocument,PDFPage,PDFName,PDFString,PDFHexString,PDFArray,rgb,BlendMode,pushGraphicsState,popGraphicsState,concatTransformationMatrix,beginText,endText,setFontAndSize,setTextMatrix,showText,setFillingColor,setGraphicsState,rectangle,clip,endPath,type PDFFont,type PDFObject,type PDFImage} from 'pdf-lib';
import 'regenerator-runtime/runtime';
import fontkit from '@pdf-lib/fontkit';
import type {Snapshot} from './document';
import {signedBytes,signatureOrXfa} from './document';
import {localToPdf,objectMatrix,pathFor,wrapText,cleanText,isTextObject,isImageObject,emptyCrop,type PdfObject,type Point} from './objects';
import {assetBytes} from './images';
import {fontBytes,fontFace} from './fonts';
import {applyNativeText} from './native-text';
import {requireRaster,rebuildSanitized} from './sanitize';
type FontRun={glyphs:{id:number;codePoints:number[]}[];positions:{xAdvance:number;yAdvance:number;xOffset:number;yOffset:number}[]};
type LayoutFont={unitsPerEm:number;hasGlyphForCodePoint:(n:number)=>boolean;layout:(s:string)=>FontRun};
const color=(s:string)=>{const n=Number.parseInt(s.replace('#',''),16);return rgb((n>>16&255)/255,(n>>8&255)/255,(n&255)/255);};
const dash=(o:PdfObject)=>o.dash==='dashed'?[o.strokeWidth*4,o.strokeWidth*2]:o.dash==='dotted'?[o.strokeWidth,o.strokeWidth*2]:undefined;
const polygon=(q:Point[])=>`M ${q[0].x} ${-q[0].y} L ${q[1].x} ${-q[1].y} L ${q[3].x} ${-q[3].y} L ${q[2].x} ${-q[2].y} Z`;
function markQuads(o:PdfObject){return (o.quads.length?o.quads:[[{x:0,y:o.height},{x:o.width,y:o.height},{x:0,y:0},{x:o.width,y:0}]]).map(q=>q.map(p=>localToPdf(o,p)));}
function flattenMark(page:PDFPage,o:PdfObject){for(const q of markQuads(o)){if(o.type==='highlight')page.drawSvgPath(polygon(q),{color:color(o.color),opacity:o.opacity,blendMode:BlendMode.Multiply});else{const t=o.type==='strike'?.5:1;page.drawLine({start:{x:q[0].x+(q[2].x-q[0].x)*t,y:q[0].y+(q[2].y-q[0].y)*t},end:{x:q[1].x+(q[3].x-q[1].x)*t,y:q[1].y+(q[3].y-q[1].y)*t},color:color(o.color),thickness:o.strokeWidth,opacity:o.opacity});}}}
function nativeMark(page:PDFPage,o:PdfObject){const quads=markQuads(o),all=quads.flat(),xs=all.map(p=>p.x),ys=all.map(p=>p.y),rect=[Math.min(...xs)-2,Math.min(...ys)-2,Math.max(...xs)+2,Math.max(...ys)+2];const c=color(o.color),ctx=page.doc.context;
 const commands=quads.map(q=>{if(o.type==='highlight')return `${q[0].x} ${q[0].y} m ${q[1].x} ${q[1].y} l ${q[3].x} ${q[3].y} l ${q[2].x} ${q[2].y} l h f`;const t=o.type==='strike'?.5:1;return `${q[0].x+(q[2].x-q[0].x)*t} ${q[0].y+(q[2].y-q[0].y)*t} m ${q[1].x+(q[3].x-q[1].x)*t} ${q[1].y+(q[3].y-q[1].y)*t} l S`;}).join('\n');
 const appearance=ctx.register(ctx.flateStream(`q /GS gs ${c.red} ${c.green} ${c.blue} rg ${c.red} ${c.green} ${c.blue} RG ${o.strokeWidth} w ${commands} Q`,{Type:'XObject',Subtype:'Form',BBox:rect,Resources:{ExtGState:{GS:{Type:'ExtGState',ca:o.opacity,CA:o.opacity,BM:o.type==='highlight'?'Multiply':'Normal'}}}}));
 const annotation=ctx.register(ctx.obj({Type:'Annot',Subtype:o.type==='highlight'?'Highlight':o.type==='underline'?'Underline':'StrikeOut',Rect:rect,QuadPoints:quads.flatMap(q=>q.flatMap(p=>[p.x,p.y])),C:[c.red,c.green,c.blue],CA:o.opacity,F:4,NM:PDFString.of(o.id),M:PDFString.of('D:'+o.updatedAt.replace(/[-:TZ.]/g,'').slice(0,14)),AP:{N:appearance}}));
 let annots=page.node.Annots();if(!annots){annots=ctx.obj([]) as PDFArray;page.node.set(PDFName.of('Annots'),annots);}annots.push(annotation);
}
/** A fresh export always starts from working source bytes, never a previous export. */
export async function exportObjects(snapshot:Snapshot,flatten=false,load=fontBytes):Promise<Uint8Array>{
 if(snapshot.redactions?.length)throw Error('Apply or remove the pending redaction marks before downloading or sharing.');
 if(snapshot.safety){await requireRaster(snapshot.bytes,snapshot.safety);if(!snapshot.objects?.length&&!snapshot.nativeText?.length)return snapshot.bytes.slice();const materialized=await exportObjects({...snapshot,safety:undefined},true,load);return (await rebuildSanitized(materialized,snapshot.ids,{dpi:snapshot.safety.dpi})).bytes;}
 if(snapshot.nativeText?.length)snapshot={...snapshot,bytes:await applyNativeText(snapshot,load),nativeText:[]};
 const objects=snapshot.objects||[];if(!objects.length)return snapshot.bytes.slice();if(signedBytes(snapshot.bytes))throw Error('Signed PDFs cannot be edited.');
 const doc=await PDFDocument.load(snapshot.bytes,{updateMetadata:false});if(doc.isEncrypted||signatureOrXfa(doc))throw Error('Encrypted, signed or XFA PDFs are view-only.');doc.registerFontkit(fontkit);
 const fonts=new Map<string,{embedded:PDFFont;layout:LayoutFont}>(),images=new Map<string,PDFImage>();
 const below=(o:PdfObject)=>o.type==='watermark'&&o.watermark?.layer==='below';
 const beneath=new Map<number,{page:PDFPage;base:PDFObject[];streams:PDFObject[]}>(),contents=(p:PDFPage)=>p.node.lookupMaybe(PDFName.of('Contents'),PDFArray)?.asArray()||[];let sealed=false;
 const seal=()=>{if(sealed)return;sealed=true;for(const item of beneath.values()){const base=new Set(item.base.map(r=>r.toString()));item.streams=contents(item.page).filter(r=>!base.has(r.toString()));}};
 const ordered=[...objects.filter(below).sort((a,b)=>a.z-b.z),...objects.filter(o=>!below(o)).sort((a,b)=>a.z-b.z)];
 for(const o of ordered){const index=snapshot.ids.indexOf(o.pageId);if(index<0)continue;let page=doc.getPage(index);if(below(o)){let item=beneath.get(index);if(!item){page.node.normalize();item={page:PDFPage.of(page.node,page.ref,doc),base:[...contents(page)],streams:[]};beneath.set(index,item);}page=item.page;}else seal();
 if(['highlight','underline','strike'].includes(o.type)){if(flatten)flattenMark(page,o);else nativeMark(page,o);continue;}
 const [a,b,c,d,e,f]=objectMatrix(o);page.pushOperators(pushGraphicsState(),concatTransformationMatrix(a,b,c,d,e,f));
 const options={opacity:o.opacity,borderOpacity:o.opacity,borderColor:color(o.color),borderWidth:o.strokeWidth,borderDashArray:dash(o),color:o.fill?color(o.fill):undefined};
 if(o.type==='rectangle'||isTextObject(o)){if(o.fill||o.type==='rectangle'||o.strokeWidth>0)page.drawRectangle({x:0,y:0,width:o.width,height:o.height,...options});}
 if(isImageObject(o)){const asset=o.assetId?snapshot.assets?.[o.assetId]:undefined;if(!asset)throw Error('An inserted image is missing. Your working document is unchanged.');let image=images.get(asset.id);if(!image){image=asset.mime==='image/jpeg'?await doc.embedJpg(assetBytes(asset)):await doc.embedPng(assetBytes(asset));images.set(asset.id,image);}const crop=o.crop||emptyCrop,vw=1-crop.left-crop.right,vh=1-crop.top-crop.bottom;if(vw<=0||vh<=0)throw Error('Invalid image crop.');page.pushOperators(pushGraphicsState(),rectangle(0,0,o.width,o.height),clip(),endPath(),concatTransformationMatrix(o.flipX?-1:1,0,0,o.flipY?-1:1,o.flipX?o.width:0,o.flipY?o.height:0));page.drawImage(image,{x:-crop.left/vw*o.width,y:-crop.bottom/vh*o.height,width:o.width/vw,height:o.height/vh,opacity:o.opacity});page.pushOperators(popGraphicsState());}
 if(o.type==='signature'&&o.signatureMode==='draw')for(const stroke of o.strokes||[])page.drawSvgPath(pathFor({...o,type:'ink',points:stroke}),{...options,color:undefined});
 if(o.type==='ellipse')page.drawEllipse({x:o.width/2,y:o.height/2,xScale:o.width/2,yScale:o.height/2,...options});
 if(['rounded','ink','check','cross','line','arrow'].includes(o.type))page.drawSvgPath(pathFor(o),{...options,color:o.type==='rounded'&&o.fill?color(o.fill):undefined});
 if(o.type==='arrow'){const start=o.points[0]||{x:0,y:0},end=o.points.at(-1)||{x:o.width,y:o.height},angle=Math.atan2(end.y-start.y,end.x-start.x),len=Math.max(8,o.strokeWidth*4);for(const sign of [-1,1])page.drawLine({start:end,end:{x:end.x-len*Math.cos(angle+sign*.45),y:end.y-len*Math.sin(angle+sign*.45)},color:color(o.color),thickness:o.strokeWidth,opacity:o.opacity});}
 if(isTextObject(o)){
  const text=cleanText(o.text);const name=/[\u0900-\u097f]/.test(text)?'Noto Sans Devanagari':o.font,key=`${name}:${o.bold}:${o.italic}`;let face=fonts.get(key);
  if(!face){const bytes=await load(name,o.bold,o.italic),layout=fontkit.create(bytes) as LayoutFont;face={embedded:await doc.embedFont(bytes,{subset:true}),layout};fonts.set(key,face);}
  for(const ch of text.replace(/\s/g,''))if(!face.layout.hasGlyphForCodePoint(ch.codePointAt(0)!))throw Error(`The selected font cannot render “${ch}”. Choose a font supporting this character.`);
  const unit=o.fontSize/face.layout.unitsPerEm,measure=(s:string)=>face!.layout.layout(s).positions.reduce((n,p)=>n+p.xAdvance*unit,0),lines=wrapText(text,Math.max(8,o.width-6),measure),leading=o.fontSize*o.lineSpacing;
  if(lines.length*leading>o.height+leading*.2)throw Error('An added text box is too short for its content. Increase its height before exporting.');
  const fontKey=page.node.newFontDictionary(face.embedded.name,face.embedded.ref),gs=page.node.newExtGState('TextOpacity',doc.context.obj({Type:'ExtGState',ca:o.opacity}));
  for(let i=0;i<lines.length;i++){const line=lines[i];if(!line)continue;const run=face.layout.layout(line),encoded=face.embedded.encodeText(line).asString(),width=measure(line),start=o.align==='center'?(o.width-width)/2:o.align==='right'?o.width-width-3:3;let x=start,y=o.height-o.fontSize-i*leading;
   page.pushOperators(pushGraphicsState(),setGraphicsState(gs),setFillingColor(color(o.color)),beginText(),setFontAndSize(fontKey,o.fontSize));
   const shear=o.italic&&fontFace(name,o.bold,o.italic)?.style!=='italic'?Math.tan(12*Math.PI/180):0;
   for(let g=0;g<run.positions.length;g++){const pos=run.positions[g];page.pushOperators(setTextMatrix(1,0,shear,1,x+pos.xOffset*unit,y+pos.yOffset*unit),showText(PDFHexString.of(encoded.slice(g*4,g*4+4))));x+=pos.xAdvance*unit;y+=pos.yAdvance*unit;}
   page.pushOperators(endText(),popGraphicsState());if(o.underline)page.drawLine({start:{x:start,y:o.height-o.fontSize-i*leading-2},end:{x:start+width,y:o.height-o.fontSize-i*leading-2},color:color(o.color),opacity:o.opacity,thickness:Math.max(.5,o.fontSize/18)});
  }
 }
 page.pushOperators(popGraphicsState());
 }
 seal();for(const [index,item] of beneath){const refs=new Set(item.streams.map(r=>r.toString()));doc.getPage(index).node.set(PDFName.of('Contents'),doc.context.obj([...item.streams,...contents(doc.getPage(index)).filter(r=>!refs.has(r.toString()))]));}
 return doc.save({addDefaultPage:false,updateFieldAppearances:false});
}
