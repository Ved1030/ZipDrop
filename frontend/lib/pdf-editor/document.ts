import {PDFDocument,PDFName,PDFDict,PDFArray,PDFString,PDFObjectCopier,degrees,type PDFPage} from 'pdf-lib';
import {cloneObject,type PdfObject,type ImageAsset} from './objects';
import type {NativeTextEdit} from './native-text';
import type {RedactionMark,CropDefinition,RasterProof} from './sanitize';
export interface Snapshot{bytes:Uint8Array;ids:string[];labels:string[];name:string;objects?:PdfObject[];assets?:Record<string,ImageAsset>;nativeText?:NativeTextEdit[];redactions?:RedactionMark[];crops?:Record<string,CropDefinition>;safety?:RasterProof;}
export const PDF_LIMITS={bytes:50_000_000,pages:500,historyBytes:128_000_000,historySteps:12,canvasPixels:4_000_000};
export function configuredLimits(){const number=(key:string,fallback:number,max:number)=>{const v=Number(typeof localStorage!=='undefined'?localStorage.getItem(key):NaN);return Number.isFinite(v)&&v>0?Math.min(max,Math.floor(v)):fallback;};return {...PDF_LIMITS,bytes:number('zipdrop.pdf.maxBytes',PDF_LIMITS.bytes,64_000_000),pages:number('zipdrop.pdf.maxPages',PDF_LIMITS.pages,2000)};}
export const pageId=()=>crypto.randomUUID();
export function signedBytes(bytes:Uint8Array){return /\/ByteRange\s*\[|\/Type\s*\/Sig\b/.test(new TextDecoder('latin1').decode(bytes));}
export function pageHasForms(page:PDFPage){return (page.node.Annots()?.asArray()||[]).some(ref=>{const item=page.doc.context.lookup(ref);return item instanceof PDFDict&&item.get(PDFName.of('Subtype'))?.toString()==='/Widget';});}
export function hasForms(doc:PDFDocument){return !!doc.catalog.get(PDFName.of('AcroForm'));}
function signatureOrXfa(doc:PDFDocument){const form=doc.catalog.lookupMaybe(PDFName.of('AcroForm'),PDFDict);if(!form)return false;if(form.get(PDFName.of('XFA')))return true;const stack=[...(form.lookupMaybe(PDFName.of('Fields'),PDFArray)?.asArray()||[])],seen=new Set<unknown>();while(stack.length){const ref=stack.pop()!;if(seen.has(ref))continue;seen.add(ref);const field=doc.context.lookup(ref);if(!(field instanceof PDFDict))continue;if(field.get(PDFName.of('FT'))?.toString()==='/Sig')return true;stack.push(...(field.lookupMaybe(PDFName.of('Kids'),PDFArray)?.asArray()||[]));}return false;}
function labels(doc:PDFDocument,names:string[]){doc.catalog.set(PDFName.of('PageLabels'),doc.context.obj({Nums:names.flatMap((label,i)=>[i,{P:PDFString.of(label)}])}));}
function checkMutable(bytes:Uint8Array){if(signedBytes(bytes))throw Error('Digitally signed PDFs can only be viewed or downloaded unchanged.');}
export type PageCommand={kind:'rotate';ids:string[];angle:number}|{kind:'delete'|'duplicate';ids:string[]}|{kind:'move';ids:string[];target:string;after?:boolean}|{kind:'blank';at:number;width:number;height:number}|{kind:'merge';at:number;bytes:Uint8Array};
export async function manipulate(snapshot:Snapshot,command:PageCommand,maxPages=PDF_LIMITS.pages):Promise<Snapshot>{
 checkMutable(snapshot.bytes);const doc=await PDFDocument.load(snapshot.bytes,{updateMetadata:false,parseSpeed:100});if(signatureOrXfa(doc))throw Error('Signature or XFA form documents can only be viewed or downloaded unchanged.');const ids=[...snapshot.ids],names=[...snapshot.labels],objects=[...(snapshot.objects||[])],redactions=[...(snapshot.redactions||[])],crops={...snapshot.crops},chosen=new Set('ids'in command?command.ids:[]),indices=ids.flatMap((id,i)=>chosen.has(id)?[i]:[]);
 if('ids'in command&&!indices.length)throw Error('Select at least one page.');
 if(command.kind==='rotate')for(const i of indices){const p=doc.getPage(i);p.setRotation(degrees((p.getRotation().angle+command.angle+360)%360));}
 if(command.kind==='delete'){
  if(indices.length>=ids.length)throw Error('Keep at least one page in the PDF.');
  if(indices.some(i=>pageHasForms(doc.getPage(i))))throw Error('Deleting pages containing form fields is unavailable in Phase 01.');
  for(const i of indices.reverse()){doc.removePage(i);ids.splice(i,1);names.splice(i,1);}
 }
 if(command.kind==='duplicate'){
  if(ids.length+indices.length>maxPages)throw Error('Page-count limit reached.');
  if(indices.some(i=>pageHasForms(doc.getPage(i))))throw Error('Duplicating form fields is unavailable in Phase 01.');
  const copies=await doc.copyPages(doc,indices);for(let n=indices.length-1;n>=0;n--){const newId=pageId(),oldId=ids[indices[n]];redactions.push(...(snapshot.redactions||[]).filter(o=>o.pageId===oldId).map(o=>({...o,id:crypto.randomUUID(),pageId:newId})));if(crops[oldId])crops[newId]={...crops[oldId]};objects.push(...(snapshot.objects||[]).filter(o=>o.pageId===ids[indices[n]]).map(o=>cloneObject(o,newId,0)));doc.insertPage(indices[n]+1,copies[n]);ids.splice(indices[n]+1,0,newId);names.splice(indices[n]+1,0,names[indices[n]]);}
 }
 if(command.kind==='move'){
  const pages=doc.getPages(),moving=ids.flatMap((id,i)=>chosen.has(id)?[{id,page:pages[i],label:names[i]}]:[]),remaining=ids.flatMap((id,i)=>chosen.has(id)?[]:[{id,page:pages[i],label:names[i]}]);if(chosen.has(command.target))return snapshot;let at=remaining.findIndex(p=>p.id===command.target);if(at<0)throw Error('The target page is no longer available.');if(command.after)at++;remaining.splice(at,0,...moving);for(let i=pages.length-1;i>=0;i--)doc.removePage(i);for(const item of remaining)doc.addPage(item.page);ids.splice(0,ids.length,...remaining.map(p=>p.id));names.splice(0,names.length,...remaining.map(p=>p.label));
 }
 if(command.kind==='blank'){
  if(ids.length>=maxPages)throw Error('Page-count limit reached.');if(command.width<72||command.height<72)throw Error('Choose a valid paper size.');const at=Math.max(0,Math.min(ids.length,command.at));doc.insertPage(at,[command.width,command.height]);ids.splice(at,0,pageId());names.splice(at,0,'Blank');
 }
 if(command.kind==='merge'){
  checkMutable(command.bytes);const incoming=await PDFDocument.load(command.bytes,{updateMetadata:false});if(hasForms(incoming))throw Error('Merging interactive form documents is unavailable in Phase 01.');if(ids.length+incoming.getPageCount()>maxPages)throw Error('Merged document exceeds the page-count limit.');const copies=await doc.copyPages(incoming,incoming.getPageIndices()),at=Math.max(0,Math.min(ids.length,command.at));copies.forEach((p,i)=>{doc.insertPage(at+i,p);ids.splice(at+i,0,pageId());names.splice(at+i,0,String(i+1));});
 }
 const kept=objects.filter(o=>ids.includes(o.pageId)),used=new Set(kept.map(o=>o.assetId)),assets=Object.fromEntries(Object.entries(snapshot.assets||{}).filter(([id])=>used.has(id)));labels(doc,names);return {...snapshot,ids,labels:names,objects:kept,assets,redactions:redactions.filter(m=>ids.includes(m.pageId)),crops:Object.fromEntries(Object.entries(crops).filter(([id])=>ids.includes(id))),bytes:await doc.save({addDefaultPage:false,updateFieldAppearances:false})};
}
export async function createExtractor(snapshot:Snapshot){checkMutable(snapshot.bytes);const source=await PDFDocument.load(snapshot.bytes,{updateMetadata:false,parseSpeed:100});if(hasForms(source))throw Error('Extraction of interactive form PDFs is unavailable in Phase 01.');return async(indices:number[])=>{if(!indices.length)throw Error('Select pages to extract.');if(indices.some(i=>i<0||i>=source.getPageCount()))throw Error('A selected page no longer exists.');
 // Internal destinations can otherwise copy omitted page objects into an extracted file.
 for(const i of indices)for(const ref of source.getPage(i).node.Annots()?.asArray()||[]){const annotation=source.context.lookup(ref);if(annotation instanceof PDFDict){annotation.delete(PDFName.of('Dest'));const action=annotation.lookupMaybe(PDFName.of('A'),PDFDict);if(action?.get(PDFName.of('S'))?.toString()==='/GoTo')annotation.delete(PDFName.of('A'));}}
 const doc=await PDFDocument.create();const copied=await doc.copyPages(source,indices);copied.forEach(p=>doc.addPage(p));const copier=PDFObjectCopier.for(source.context,doc.context);if(source.context.trailerInfo.Info)doc.context.trailerInfo.Info=copier.copy(source.context.trailerInfo.Info);const metadata=source.catalog.get(PDFName.of('Metadata'));if(metadata)doc.catalog.set(PDFName.of('Metadata'),copier.copy(metadata));labels(doc,indices.map(i=>snapshot.labels[i]));return doc.save({addDefaultPage:false,updateFieldAppearances:false});};}
export async function extract(snapshot:Snapshot,indices:number[]){return (await createExtractor(snapshot))(indices);}
export function parseRanges(value:string,count:number){const result:number[]=[];for(const token of value.split(',').map(s=>s.trim())){const m=/^(\d+)(?:\s*-\s*(\d+))?$/.exec(token);if(!m)throw Error('Use page ranges such as 1-3, 5, 7-9.');const start=Number(m[1]),end=Number(m[2]||m[1]);if(start<1||end<start||end>count)throw Error(`Page ranges must be between 1 and ${count}.`);for(let n=start;n<=end;n++)if(!result.includes(n-1))result.push(n-1);}return result;}
export function splitGroups(value:string,every:number,count:number){if(every){if(!Number.isInteger(every)||every<1||every>count)throw Error('Choose a valid number of pages per file.');return Array.from({length:Math.ceil(count/every)},(_,i)=>Array.from({length:Math.min(every,count-i*every)},(_,j)=>i*every+j));}const groups=value.split(';').map(part=>parseRanges(part,count));if(!groups.length)throw Error('Enter ranges separated by semicolons.');return groups;}
/** History shares immutable snapshots and evicts oldest entries within a byte budget. */
function snapshotCost(s:Snapshot){return s.bytes.byteLength+(s.redactions||[]).reduce((n,m)=>n+256+m.text.length*2,0)+(s.safety?.pages.length||0)*512+Object.keys(s.crops||{}).length*128+(s.nativeText||[]).reduce((n,e)=>n+512+(e.original.length+e.text.length)*2,0)+Object.values(s.assets||{}).reduce((n,a)=>n+a.dataUrl.length*2,0)+(s.objects||[]).reduce((n,o)=>n+512+o.text.length*2+o.points.length*16+o.quads.length*64+(o.strokes||[]).reduce((v,s)=>v+s.length*16,0),0);}
export function boundedHistory(history:Snapshot[],current:Snapshot){const next=[...history];let total=snapshotCost(current)+next.reduce((n,s)=>n+snapshotCost(s),0);while(next.length>PDF_LIMITS.historySteps||(total>PDF_LIMITS.historyBytes&&next.length>0)){total-=snapshotCost(next.shift()!);}return next;}
export function safePdfName(name:string){return (name.replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').slice(0,180).replace(/\.pdf$/i,'')||'document')+'.pdf';}
export {signatureOrXfa};
