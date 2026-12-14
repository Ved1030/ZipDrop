import type {PDFPage} from 'pdf-lib';
import type {NativeAnalysis,NativeBlock,NativeTextEdit} from './native-text';
import {initialNativeEdit} from './native-text';
import {fitNativeEdit} from './native-text-fit';

type Op={name:string;args:{value:unknown}[];start:number;end:number;streamIndex:number};
export interface FlowRect{bounds:number[];matrix:number[];values:number[];op:Op;}
export interface NativeLayout{rects:FlowRect[];cells:number[][];safe:boolean;}
export interface NativeFlow{kind:'row'|'paragraph';left:number;right:number;top:number;bottom:number;delta:number;}
const near=(a:number,b:number)=>Math.abs(a-b)<.8;
const same=(a:number[],b:number[])=>a.every((v,i)=>near(v,b[i]));
const multiply=(a:number[],b:number[])=>[a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];
/** Only axis-aligned native rectangles qualify for geometry reconstruction. */
export function readNativeLayout(info:{allOps:Op[];page:PDFPage},analysis:{blocks:NativeBlock[];runs:NativeAnalysis['runs']}):NativeLayout{
 let matrix=[1,0,0,1,0,0],safe=!info.page.node.Annots()?.size();const stack:number[][]=[],rects:FlowRect[]=[];
 for(const op of info.allOps){const values=op.args.map(a=>Number(a.value));
  if(op.name==='q')stack.push([...matrix]);else if(op.name==='Q')matrix=stack.pop()||matrix;else if(op.name==='cm')matrix=multiply(matrix,values);
  if(['m','l','c','v','y','h','Do','BI','sh','INLINE_IMAGE'].includes(op.name))safe=false;
  if(op.name!=='re')continue;
  if(Math.abs(matrix[1])>.0001||Math.abs(matrix[2])>.0001||!matrix[0]||!matrix[3]||values.some(v=>!Number.isFinite(v))){safe=false;continue;}
  const [x,y,w,h]=values,x0=x*matrix[0]+matrix[4],x1=(x+w)*matrix[0]+matrix[4],y0=y*matrix[3]+matrix[5],y1=(y+h)*matrix[3]+matrix[5];
  rects.push({bounds:[Math.min(x0,x1),Math.min(y0,y1),Math.max(x0,x1),Math.max(y0,y1)],matrix:[...matrix],values,op});
 }
 const crop=info.page.getCropBox(),cells:number[][]=[];
 for(const block of analysis.blocks){const clip=analysis.runs[block.run].clip;if(!clip||clip[2]-clip[0]<20||clip[3]-clip[1]<block.size||clip[3]-clip[1]>crop.height*.4||cells.some(c=>same(c,clip)))continue;
  // A cell must have a source rectangle, not just an inferred text bounding box.
  if(rects.some(r=>same(r.bounds,clip)))cells.push([...clip]);
 }
 return {rects,cells,safe:safe&&rects.length<5000};
}
const compatible=(a:NativeBlock,b:NativeBlock)=>!b.reason&&a.font===b.font&&a.originalFont===b.originalFont&&a.bold===b.bold&&a.italic===b.italic&&a.color===b.color&&Math.abs(a.size-b.size)<.1&&Math.abs((a.letterSpacing||0)-(b.letterSpacing||0))<.01;
export function nativeGroup(analysis:NativeAnalysis,selected:NativeBlock){
 const cell=analysis.layout?.cells.find(c=>{const clip=analysis.runs[selected.run].clip;return clip&&same(c,clip);});
 if(cell){const blocks=analysis.blocks.filter(b=>{const clip=analysis.runs[b.run].clip;return clip&&same(clip,cell)&&b.text.trim();}).sort((a,b)=>b.y-a.y||a.x-b.x);
  if(blocks.length<=32&&blocks.every(b=>compatible(selected,b))&&blocks.every((b,i)=>!i||blocks[i-1].y-b.y>selected.size*.6))return {blocks,cell};
  return {blocks:[selected],cell};
 }
 const ordered=analysis.blocks.filter(b=>compatible(selected,b)&&Math.abs(b.x-selected.x)<1.5&&JSON.stringify(analysis.runs[b.run].clip)===JSON.stringify(analysis.runs[selected.run].clip)).sort((a,b)=>b.y-a.y),at=ordered.findIndex(b=>b.run===selected.run);let first=at,last=at;
 const consecutive=(a:NativeBlock,b:NativeBlock)=>a.y-b.y>=selected.size*.9&&a.y-b.y<=selected.size*1.65&&!analysis.blocks.some(o=>o.run!==a.run&&o.run!==b.run&&o.y<a.y-.5&&o.y>b.y+.5&&o.x<a.x+a.width&&o.x+o.width>a.x);
 while(first>0&&at-first<16&&consecutive(ordered[first-1],ordered[first]))first--;
 while(last+1<ordered.length&&last-at<16&&consecutive(ordered[last],ordered[last+1]))last++;
 return {blocks:ordered.slice(first,last+1),cell:undefined};
}
export function groupedNativeEdit(analysis:NativeAnalysis,block:NativeBlock,pageId:string,applied:NativeTextEdit[]=[]){
 const group=nativeGroup(analysis,block),anchor=group.blocks[0]||block,existing=applied.find(e=>e.pageId===pageId&&e.run===anchor.run),base=existing?{...existing}:initialNativeEdit(anchor,pageId);
 if(existing?.groupRuns)return {edit:base,blocks:analysis.blocks.filter(b=>existing.groupRuns!.includes(b.run)),cell:group.cell};
 if(group.blocks.length>1&&!existing){const last=group.blocks.at(-1)!,leading=(anchor.y-last.y)/(group.blocks.length-1);base.text=group.blocks.map(b=>b.text.trim()).join(' ');base.lineSpacing=leading/anchor.size;base.height=anchor.y-last.y+anchor.height;base.width=Math.max(...group.blocks.map(b=>b.x+b.width))-anchor.x;base.minimumWidth=base.width;base.minimumHeight=base.height;}
 base.groupRuns=group.blocks.map(b=>b.run);
 if(group.cell){const pad=Math.max(2,Math.min(7,anchor.x-group.cell[0]));base.width=group.cell[2]-pad-base.x;base.minimumWidth=base.width;base.manualWidth=true;}
 return {edit:base,blocks:group.blocks,cell:group.cell};
}
export const nativeFlows=(edits:NativeTextEdit[],pageId:string)=>edits.filter(e=>e.pageId===pageId&&(e.text||e.previewReflow)&&e.reflow&&e.reflow.delta>0).map(e=>e.reflow!);
export function flowShift(y:number,flows:NativeFlow[]){return flows.reduce((n,f)=>n+(y<f.bottom+.2?f.delta:0),0);}
export function flowY(y:number,flows:NativeFlow[]){return y-flows.reduce((n,f)=>n+f.delta*Math.max(0,Math.min(1,(f.top-y)/(f.top-f.bottom))),0);}
function movable(analysis:NativeAnalysis,left:number,right:number,bottom:number){return analysis.blocks.filter(b=>b.y<bottom&&b.x<right&&b.x+b.width>left);}
export async function planNativeReflow(edit:NativeTextEdit,analysis:NativeAnalysis,box:number[],applied:NativeTextEdit[]=[]){
 const anchor=analysis.blocks.find(b=>b.run===edit.run)!;const group=nativeGroup(analysis,anchor),members=edit.groupRuns||group.blocks.map(b=>b.run),layout=analysis.layout;
 const first=analysis.blocks.find(b=>b.run===members[0])||anchor,last=analysis.blocks.filter(b=>members.includes(b.run)).sort((a,b)=>a.y-b.y)[0]||anchor;
 const row=group.cell,originalHeight=first.y-last.y+first.height;
 const sameRow=row?layout?.cells.filter(c=>near(c[1],row[1])&&near(c[3],row[3]))||[row]:[];
 const left=row?Math.min(...sameRow.map(c=>c[0])):first.x,right=row?Math.max(...sameRow.map(c=>c[2])):Math.max(...analysis.blocks.filter(b=>Math.abs(b.x-first.x)<1.5).map(b=>b.x+b.width));
 const bottom=row?row[1]:last.y-last.size*.25,top=row?row[3]:first.y+first.size*.85;
 const following=movable(analysis,left,right,bottom);
 const canMove=!!layout?.safe&&following.every(b=>!b.reason&&(!row||analysis.runs[b.run].clip&&layout.cells.some(c=>same(c,analysis.runs[b.run].clip!))))&&analysis.blocks.filter(b=>b.y<bottom).every(b=>b.x>=left-1&&b.x+b.width<=right+1)&&(!row?layout.rects.length===0:true);
 const fitted=await fitNativeEdit(edit,analysis,box,applied,[...members.filter(n=>n!==edit.run),...(canMove?following.map(b=>b.run):[])],canMove);
 const delta=Math.max(0,fitted.height-originalHeight);
 if(delta<.4)return {...fitted,reflow:undefined};
 if(!canMove)return fitted;
 if(delta>160)throw Error('This edit needs more local reflow than can safely fit on this page.');
 const flow:NativeFlow={kind:row?'row':'paragraph',left,right,top,bottom,delta};
 const flows=[...nativeFlows(applied.filter(e=>e.id!==edit.id),edit.pageId),flow];
 if(flows.some((f,i)=>flows.some((g,j)=>j<i&&f.top>g.bottom+.5&&f.bottom<g.top-.5)))throw Error('Overlapping layout regions cannot be expanded safely.');
 const lowest=Math.min(bottom,...following.map(b=>b.y-b.size*.25),...(layout?.rects.filter(r=>r.bounds[0]>=left-1&&r.bounds[2]<=right+1).map(r=>r.bounds[1])||[]));
 if(lowest-flowShift(lowest,flows)<box[1]+8)throw Error('There is not enough room on this page to expand the paragraph or table row.');
 return {...fitted,reflow:flow};
}
/** Re-derive every native geometry patch from the original operators at commit time. */
export function flowRectanglePatches(layout:NativeLayout,flows:NativeFlow[]){
 if(flows.length&&!layout.safe)throw Error('This page has graphics or annotations that cannot be moved safely.');
 return layout.rects.flatMap(r=>{const b=r.bounds,active=flows.filter(f=>b[0]>=f.left-1&&b[2]<=f.right+1),y0=flowY(b[1],active),y1=flowY(b[3],active);if(Math.abs(y0-b[1])<.0001&&Math.abs(y1-b[3])<.0001)return [];
  const [x,,w,h]=r.values,m=r.matrix,start=m[3]>0?y0:y1,end=m[3]>0?y1:y0,ny=(start-m[5])/m[3],nh=(end-start)/m[3];
  if(![ny,nh].every(Number.isFinite)||nh*h<=0)throw Error('The original table geometry cannot be expanded safely.');
  return [{...r.op,value:`${x} ${Number(ny.toFixed(6))} ${w} ${Number(nh.toFixed(6))} re`}];
 });
}
