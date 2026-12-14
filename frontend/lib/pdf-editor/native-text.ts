import type {PDFDocumentProxy} from 'pdfjs-dist';
import type {PDFDocument,PDFPage,PDFRef} from 'pdf-lib';
import 'regenerator-runtime/runtime';
import fontkit from '@pdf-lib/fontkit';
import {sourceInfo,correlate} from './native-text-parser';
import {alternativePatches} from './native-text-source';
import {groupNativeRuns,supportedNativeText,type SourceRun,type SourceGlyph as Glyph} from './native-text-blocks';
import {fontBytes,fontFace,EDITOR_FONTS} from './fonts';
import type {Snapshot} from './document';
import {wrapText} from './objects';
import {readNativeLayout,nativeFlows,flowShift,flowY,flowRectanglePatches,type NativeLayout,type NativeFlow} from './native-text-reflow';

type Run=SourceRun;
type NativeFontLayout={unitsPerEm:number;hasGlyphForCodePoint:(n:number)=>boolean;layout:(s:string)=>{glyphs:{advanceWidth:number;bbox:{minX:number;minY:number;maxX:number;maxY:number}}[]}};
type Source={doc:PDFDocument;page:PDFPage;streams:{ref:PDFRef;source:string}[];restrictions:string[]};
export interface NativeBlock {id:string;run:number;text:string;x:number;y:number;width:number;height:number;size:number;color:string;font:string;bold:boolean;italic:boolean;originalFont:string;substitution:boolean;letterSpacing?:number;align?:'left'|'center'|'right';reason:string;ctm:number[];scale:number;angle?:number;}
export interface NativeAnalysis{pageIndex:number;blocks:NativeBlock[];runs:Run[];rawRuns:Run[];reason:string;layout?:NativeLayout;}
export interface NativeTextEdit {id:string;pageId:string;run:number;original:string;text:string;x:number;y:number;width:number;height:number;font:string;size:number;bold:boolean;italic:boolean;underline:boolean;color:string;align:'left'|'center'|'right';lineSpacing:number;letterSpacing:number;minimumWidth?:number;minimumHeight?:number;manualWidth?:boolean;groupRuns?:number[];reflow?:NativeFlow;previewReflow?:boolean;angle?:number;}
const mul=(a:number[],b:number[])=>[a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];
const num=(n:number)=>{if(!Number.isFinite(n))throw Error('Invalid text geometry.');return Number(n.toFixed(6)).toString();};
const showPrelude=(r:Run)=>r.sourceOp.name==='"'?`${num(r.wordSpacing)} Tw ${num(r.charSpacing)} Tc T*\n`:r.sourceOp.name==="'"?'T*\n':'';
const advance=(r:Run)=>r.sourceAdvance??0;
const tasks=new WeakMap<Uint8Array,Map<number,Promise<NativeAnalysis>>>();
/** Original-source analysis is bounded and lazy. Never analyze the preview as an editable source. */
export function analyzeNative(bytes:Uint8Array,index:number):Promise<NativeAnalysis>{let map=tasks.get(bytes);if(!map){map=new Map();tasks.set(bytes,map);}const hit=map.get(index);if(hit)return hit;const task=analyze(bytes,index);map.set(index,task);if(map.size>4)map.delete(map.keys().next().value!);return task;}
async function analyze(bytes:Uint8Array,index:number):Promise<NativeAnalysis>{
 const js=await import('pdfjs-dist');js.GlobalWorkerOptions.workerSrc='/pdfjs/pdf.worker.min.mjs';
 const task=js.getDocument({data:bytes.slice(),standardFontDataUrl:'/pdfjs/standard_fonts/',cMapUrl:'/pdfjs/cmaps/',cMapPacked:true,wasmUrl:'/pdfjs/wasm/',iccUrl:'/pdfjs/iccs/',useSystemFonts:false,useWorkerFetch:false,enableXfa:false,stopAtErrors:true});
 try{const pdf=await task.promise;return await analyzePage(pdf,bytes,index,js.OPS);}finally{await task.destroy();}
}
async function analyzePage(pdf:PDFDocumentProxy,bytes:Uint8Array,index:number,ops:typeof import('pdfjs-dist').OPS):Promise<NativeAnalysis>{
 const page=await pdf.getPage(index+1),content=await page.getTextContent({disableNormalization:true}),list=await page.getOperatorList();
 if(content.items.length>10000||list.fnArray.length>100000)throw Error('This page is too complex for safe in-browser text editing.');
 let state={fontName:'',fontSize:0,color:'#000000',charSpacing:0,wordSpacing:0,hScale:100,textRise:0,renderMode:0,opacity:1,masked:false,vertical:false,ctm:[1,0,0,1,0,0]},area=0;const stack:typeof state[]=[],runs:Run[]=[];let formDepth=0;
 for(let i=0;i<list.fnArray.length;i++){const op=list.fnArray[i],a=list.argsArray[i]||[];if(op===ops.paintFormXObjectBegin){stack.push({...state,ctm:[...state.ctm]});formDepth++;continue;}if(op===ops.paintFormXObjectEnd){state=stack.pop()||state;formDepth=Math.max(0,formDepth-1);continue;}
  if(op===ops.save)stack.push({...state,ctm:[...state.ctm]});else if(op===ops.restore)state=stack.pop()||state;
  else if(op===ops.transform)state.ctm=mul(state.ctm,Array.from(a.length===1&&a[0]?.length===6?a[0]:a));
  else if(op===ops.setFont){state.fontSize=a[1];try{const f=page.commonObjs.get(a[0]);state.fontName=f.name;state.vertical=!!f.vertical;}catch{state.fontName='Unknown';}}
  else if(op===ops.setFillRGBColor)state.color=a[0];else if(op===ops.setFillColorN)state.masked=true;
  else if(op===ops.setCharSpacing)state.charSpacing=a[0];else if(op===ops.setWordSpacing)state.wordSpacing=a[0];else if(op===ops.setHScale)state.hScale=a[0];else if(op===ops.setTextRise)state.textRise=a[0];else if(op===ops.setTextRenderingMode)state.renderMode=a[0];
  else if(op===ops.showText||op===ops.showSpacedText){const glyphs=a[0] as (Glyph|number)[];if(!glyphs.some(g=>typeof g!=='number'))continue;runs.push({...state,inForm:formDepth>0,ctm:[...state.ctm],glyphs,text:glyphs.filter((g):g is Glyph=>typeof g!=='number').map(g=>g.unicode).join('')} as Run);}
  if([ops.paintImageXObject,ops.paintInlineImageXObject,ops.paintImageXObjectRepeat].includes(op))area+=Math.abs(state.ctm[0]*state.ctm[3]-state.ctm[1]*state.ctm[2]);
 }
 const box=page.getViewport({scale:1});runs.forEach(r=>r.imageDominant=area>box.width*box.height*.75);
 let layoutInfo:Awaited<ReturnType<typeof sourceInfo>>|undefined;let failure='';try{const info=await sourceInfo(bytes,index);correlate(info,{runs});layoutInfo=info;}catch(e){failure=e instanceof Error?e.message:'This PDF text structure is unsupported.';}
 const grouped=groupNativeRuns(runs),blocks:NativeBlock[]=grouped.map((r,i)=>{const b=r.block!,f=r.fontMatch;return {id:`run-${i}`,run:i,text:r.text,x:b.x,y:b.y,width:b.width,height:b.height,size:b.size,color:r.color,font:f?.family||'Noto Sans',bold:f?.bold||false,italic:f?.italic||false,originalFont:f?.original||r.fontName,substitution:f?.substitute??true,letterSpacing:r.charSpacing*b.scale,reason:failure||b.reason,ctm:r.ctm,scale:b.scale,angle:b.angle};});
 // PDF text has positions rather than a paragraph-alignment attribute. Infer only clear
 // centered lines or right-edge alignment shared by several lines; otherwise retain the left anchor.
 const middle=(page.view[0]+page.view[2])/2;
 for(const b of blocks){const clip=grouped[b.run].clip;if(clip&&Math.abs(b.x+b.width-clip[2])<1&&b.x-clip[0]>b.size)b.align='right';else if(Math.abs(b.x+b.width/2-middle)<1)b.align='center';else if(b.x>middle&&blocks.filter(other=>other!==b&&Math.abs(other.x+other.width-b.x-b.width)<1).length>=2)b.align='right';}
 return {pageIndex:index,runs:grouped,rawRuns:runs,layout:layoutInfo?readNativeLayout(layoutInfo,{blocks,runs:grouped}):undefined,blocks:blocks.filter(b=>b.text.trim()),reason:failure||(!runs.length?'No selectable text was detected. Scanned text requires OCR.':'')};
}
export function initialNativeEdit(block:NativeBlock,pageId:string):NativeTextEdit{return {id:`${pageId}:${block.id}`,pageId,run:block.run,original:block.text,text:block.text,x:block.x,y:block.y,width:block.width+.1,height:block.height,minimumWidth:block.width+.1,minimumHeight:block.height,font:block.font,size:block.size,bold:block.bold,italic:block.italic,underline:false,color:block.color,align:block.align||'left',lineSpacing:1.2,letterSpacing:block.letterSpacing||0,angle:block.angle||0};}
/** No covers. Replace the original operator, preserving its final text advance and line matrix. */
const outputs=new WeakMap<NativeTextEdit[],{source:Uint8Array;ids:string;bytes:Uint8Array}>();
export function applyNativeText(snapshot:Snapshot,load=fontBytes):Promise<Uint8Array>{
 let timer:ReturnType<typeof setTimeout>|undefined;
 return Promise.race([buildNativeText(snapshot,load),new Promise<Uint8Array>((_,reject)=>{timer=setTimeout(()=>reject(Error('Native text editing reached its time limit. Your working PDF is unchanged.')),15000);})]).finally(()=>clearTimeout(timer));
}
async function buildNativeText(snapshot:Snapshot,load:typeof fontBytes):Promise<Uint8Array>{
 const edits=snapshot.nativeText||[];if(!edits.length)return snapshot.bytes.slice();if(edits.length>500||edits.reduce((n,e)=>n+e.text.length,0)>100000)throw Error('Native text edit limit reached.');
 const cached=outputs.get(edits),ids=snapshot.ids.join(',');if(cached?.source===snapshot.bytes&&cached.ids===ids)return cached.bytes.slice();
 let working:Uint8Array=snapshot.bytes.slice();
 // Patch all operators for a page together; later pages retain original operators and resource identities.
 for(const pageId of [...new Set(edits.map(e=>e.pageId))]){const index=snapshot.ids.indexOf(pageId);if(index<0)throw Error('An edited page is missing.');const analysis=await analyzeNative(snapshot.bytes,index),info=await sourceInfo(working,index) as unknown as Source;correlate(info,{runs:analysis.rawRuns});if(info.restrictions.length)throw Error(info.restrictions.join('; '));info.doc.registerFontkit(fontkit);
  const selectedSources:Run[]=[];const patches=new Map<number,{start:number;end:number;value:string}[]>(),fonts=new Map<string,{font:Awaited<ReturnType<PDFDocument['embedFont']>>;key:string;layout:NativeFontLayout}>();
  const pageEdits=edits.filter(e=>e.pageId===pageId),flows=nativeFlows(pageEdits,pageId),layout=analysis.layout;
  for(const flow of flows){if(!layout?.safe||![flow.left,flow.right,flow.top,flow.bottom,flow.delta].every(Number.isFinite)||flow.delta>160||flow.top<=flow.bottom)throw Error('This local layout change cannot be verified safely.');if(flow.kind==='row'&&!layout.cells.some(c=>Math.abs(c[1]-flow.bottom)<.8&&Math.abs(c[3]-flow.top)<.8&&c[0]>=flow.left-.8&&c[2]<=flow.right+.8))throw Error('The original table row could not be verified.');}
  if(layout)for(const p of flowRectanglePatches(layout,flows)){const list=patches.get(p.streamIndex)||[];list.push(p);patches.set(p.streamIndex,list);}
  // Move untouched following text with its original encoded glyphs and font resource.
  // q/Q restores text state; the original show's text-matrix advance remains intact.
  for(const [run,group]of analysis.runs.entries()){const b=group.block!,shift=flowShift(b.y,flows);if(!shift||pageEdits.some(e=>e.run===run))continue;if(b.reason)throw Error('Following content cannot be moved safely.');for(const segment of group.segments||[group]){const op=segment.sourceOp;if(!['Tj','TJ'].includes(op.name))throw Error('Following text uses positioning that cannot safely be reflowed.');const list=patches.get(op.streamIndex)||[],original=info.streams[op.streamIndex].source.slice(op.start,op.end);list.push({start:op.start,end:op.end,value:`q ${num(segment.textRise-shift/b.scale)} Ts\n${original}\nQ`});patches.set(op.streamIndex,list);}}
  for(const requested of pageEdits){const edit={...requested,y:requested.y-flowShift(requested.y,flows),text:requested.text.replace(/\u200b/g,'')};const block=analysis.blocks.find(b=>b.run===edit.run),r=analysis.runs[edit.run];if(!block||block.reason||!r||edit.original!==r.text)throw Error(block?.reason||'The original text reference has changed. Reopen the block before editing.');if((r.segments||[r]).some(s=>s.nativeError||!s.sourceOp))throw Error('The current source mapping could not be revalidated. Your PDF is unchanged.');selectedSources.push(...(r.segments||[r]));for(const segment of (r.segments||[r]).slice(1)){const op=segment.sourceOp,list=patches.get(op.streamIndex)||[];list.push({start:op.start,end:op.end,value:showPrelude(segment)+`[${num(-(segment.sourceAdvance||0)/segment.fontSize/(segment.hScale/100)*1000)}] TJ`});patches.set(op.streamIndex,list);}
   if(!supportedNativeText(edit.text)||!EDITOR_FONTS.includes(edit.font))throw Error('This replacement uses unsupported characters or a font that is unavailable.');
   if(![edit.x,edit.y,edit.width,edit.height,edit.size,edit.lineSpacing,edit.letterSpacing].every(Number.isFinite)||edit.size<4||edit.size>200||edit.width<=0||edit.height<=0||edit.lineSpacing<.8||edit.lineSpacing>3||Math.abs(edit.letterSpacing)>10||!/^#[0-9a-f]{6}$/i.test(edit.color))throw Error('Choose valid text dimensions, spacing and color.');
   if(!edit.text){const op=r.sourceOp,list=patches.get(op.streamIndex)||[];if(list.some(p=>p.start===op.start))throw Error('Duplicate edit reference.');list.push({start:op.start,end:op.end,value:showPrelude(r)+`[${num(-advance(r)/r.fontSize/(r.hScale/100)*1000)}] TJ`});patches.set(op.streamIndex,list);continue;}
   const scale=block.scale,size=edit.size/scale,key=`${edit.font}:${edit.bold}:${edit.italic}`;let face=fonts.get(key);if(!face){const record=fontFace(edit.font,edit.bold,edit.italic);if(!record||edit.italic&&record.style!=='italic'||edit.bold&&record.weight<600)throw Error('The selected font style is unavailable.');const bytes=await load(edit.font,edit.bold,edit.italic),font=await info.doc.embedFont(bytes,{subset:true});face={font,key:info.page.node.newFontDictionary(font.name,font.ref).toString(),layout:fontkit.create(bytes) as NativeFontLayout};fonts.set(key,face);}
   for(const ch of edit.text.replace(/\s/g,''))if(!face.layout.hasGlyphForCodePoint(ch.codePointAt(0)!))throw Error('The selected font cannot display all replacement characters. Choose another installed font.');
   const textScale=Math.max(.01,r.hScale||100)/100,wordSpacing=r.wordSpacing||0;
   const spacing=edit.letterSpacing/scale,measure=(s:string)=>{const glyphs=face!.layout.layout(s).glyphs;return (face!.font.widthOfTextAtSize(s,size)+Math.max(0,glyphs.length-1)*spacing+(s.match(/\s/g)||[]).length*wordSpacing)*textScale;},width=edit.width/scale,lines=edit.text?wrapText(edit.text,width,measure):[],leading=size*edit.lineSpacing;
   if(lines.some(s=>measure(s)>width+.02)||lines.length*leading>edit.height/scale+.1)throw Error('This text needs more room than is available here. Widen or extend the box into free space.');
   const {x:bx,y:by,width:bw,height:bh}=info.page.getCropBox();
   if(edit.x<bx||edit.y+edit.size*.85-edit.height<by||edit.x+edit.width>bx+bw||edit.y+edit.size*.85>by+bh)throw Error('Keep replacement text within the page boundaries.');
   if(r.clip){const active=flows.filter(f=>r.clip![0]>=f.left-1&&r.clip![2]<=f.right+1),clip=[r.clip[0],flowY(r.clip[1],active),r.clip[2],flowY(r.clip[3],active)],unit=edit.size/face.layout.unitsPerEm;for(let i=0;i<lines.length;i++){const line=lines[i],w=measure(line)*scale,start=edit.align==='center'?(edit.width-w)/2:edit.align==='right'?edit.width-w:0,baseline=edit.y-i*edit.size*edit.lineSpacing;let cursor=edit.x+start;for(const glyph of face.layout.layout(line).glyphs){const b=glyph.bbox;if(b.maxX>b.minX&&b.maxY>b.minY&&(cursor+b.minX*unit<clip[0]-.05||cursor+b.maxX*unit>clip[2]+.05||baseline+b.minY*unit<clip[1]-.05||baseline+b.maxY*unit>clip[3]+.05))throw Error('The replacement glyphs extend outside the original clipping region. Resize or shorten the text.');cursor+=glyph.advanceWidth*unit+edit.letterSpacing;}}}
   const others=analysis.blocks.filter(b=>b.run!==block.run&&b.width>0).flatMap(b=>{const changed=pageEdits.find(e=>e.run===b.run),value=changed?(changed.text?{...b,...changed}:null):b;return value?[{...value,y:value.y-flowShift(value.y,flows)}]:[];});if(edit.text&&others.some(b=>edit.x<b.x+b.width-.5&&edit.x+edit.width>b.x+.5&&edit.y+.8*edit.size>b.y-.2*b.size+.5&&edit.y-edit.height+.2*edit.size<b.y+.8*b.size-.5))throw Error('The replacement overlaps unrelated content after local reflow. Move or resize it first.');
   // The source text matrix (including a uniform rotation) remains active here.
   // Preserve character/word spacing and horizontal scale instead of rejecting
   // otherwise ordinary justified or transformed text.
   const sourceAngle=Math.atan2(r.basis?.[1]||0,r.basis?.[0]||1);
   if(Math.abs(sourceAngle)>.001&&(Math.abs(edit.x-block.x)>.5||Math.abs(edit.y-block.y)>.5))throw Error('Moving rotated text is not supported safely yet. Edit it in place or use a horizontal text block.');
   const dx=(edit.x-block.x)/scale,dy=(edit.y-block.y)/scale+r.textRise,rgb=edit.color.slice(1).match(/../g)!.map(h=>parseInt(h,16)/255);let current=0;const commands=['q',`${face.key} ${num(size)} Tf`,`${rgb.map(num).join(' ')} rg`,`${num(spacing)} Tc`,`${num(wordSpacing)} Tw`,`${num(r.hScale||100)} Tz`];
   for(let n=0;n<lines.length;n++){const line=lines[n],w=measure(line),x=dx+(edit.align==='center'?(width-w)/2:edit.align==='right'?width-w:0),rise=dy-n*leading;commands.push(`${num(rise)} Ts`,`[${num((current-x)/size*1000)}] TJ`,`<${face.font.encodeText(line).asString()}> Tj`);current=x+w+(line.length?spacing:0);
    if(edit.underline&&line){const rawX=(block.x-r.ctm[4])/scale+x,rawY=(block.y-r.ctm[5])/scale+rise-size*.14;commands.push('q',`${rgb.map(num).join(' ')} RG`,`${num(Math.max(.4,size/18))} w`,`${num(rawX)} ${num(rawY)} m ${num(rawX+w)} ${num(rawY)} l S`,'Q');}}
   commands.push(`[${num((current-advance(r))/size*1000)}] TJ`,'Q');const op=r.sourceOp,list=patches.get(op.streamIndex)||[];if(list.some(p=>p.start===op.start))throw Error('Duplicate edit reference. The document was not changed.');list.push({start:op.start,end:op.end,value:showPrelude(r)+commands.join('\n')});patches.set(op.streamIndex,list);
  }
  for(const p of alternativePatches(info,selectedSources)){const list=patches.get(p.streamIndex)||[];list.push({start:p.start,end:p.end,value:p.replacement});patches.set(p.streamIndex,list);}
  for(const [index,list]of patches){const stream=info.streams[index];let source=stream.source;for(const p of list.sort((a,b)=>b.start-a.start))source=source.slice(0,p.start)+'\n'+p.value+'\n'+source.slice(p.end);info.doc.context.assign(stream.ref,info.doc.context.flateStream(Uint8Array.from(source,c=>c.charCodeAt(0))));}
  working=await info.doc.save({updateFieldAppearances:false});
 }
 outputs.set(edits,{source:snapshot.bytes,ids,bytes:working});return working.slice();
}
