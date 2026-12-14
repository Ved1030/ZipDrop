import fontkit from '@pdf-lib/fontkit';
import {fontBytes} from './fonts';
import {wrapText} from './objects';
import type {NativeAnalysis,NativeTextEdit} from './native-text';

type Metrics={unitsPerEm:number;layout:(text:string)=>{glyphs:{advanceWidth:number;bbox:{minX:number;minY:number;maxX:number;maxY:number}}[]}};
const faces=new Map<string,Promise<Metrics>>();
async function metrics(edit:NativeTextEdit){
 const key=`${edit.font}:${edit.bold}:${edit.italic}`;let value=faces.get(key);
 if(!value){value=fontBytes(edit.font,edit.bold,edit.italic).then(bytes=>fontkit.create(bytes) as Metrics).catch(error=>{faces.delete(key);throw error;});faces.set(key,value);if(faces.size>6)faces.delete(faces.keys().next().value!);}
 return value;
}
/** Grow into available space using the same embedded-font advances as native export.
 * Original text is never modified here; collisions and glyph clipping are still checked at commit.
 */
export async function fitNativeEdit(edit:NativeTextEdit,analysis:NativeAnalysis,box:number[],others:NativeTextEdit[]=[],excluded:number[]=[],allowVerticalGrowth=false){
 if(!edit.text)return edit;
 const face=await metrics(edit),run=analysis.runs[edit.run],textScale=Math.max(.01,run?.hScale||100)/100,sourceWordSpacing=run?.wordSpacing||0,measure=(text:string)=>{const glyphs=face.layout(text).glyphs;return (glyphs.reduce((n,g)=>n+g.advanceWidth,0)/face.unitsPerEm*edit.size+Math.max(0,glyphs.length-1)*edit.letterSpacing+(text.match(/\s/g)||[]).length*sourceWordSpacing)*textScale;};
 const originalClip=run?.clip,clip=originalClip?[originalClip[0],allowVerticalGrowth?box[1]:originalClip[1],originalClip[2],originalClip[3]]:undefined;
 const left=Math.max(box[0],clip?.[0]??-Infinity),right=Math.min(box[2],clip?.[2]??Infinity),bottom=Math.max(box[1],clip?.[1]??-Infinity);
 const anchor=edit.align==='right'?edit.x+edit.width:edit.align==='center'?edit.x+edit.width/2:edit.x;
 let minX=left,maxX=right;
 const neighbors=analysis.blocks.filter(b=>b.run!==edit.run&&!excluded.includes(b.run)).flatMap(b=>{const applied=others.find(e=>e.run===b.run&&e.pageId===edit.pageId);return applied?(applied.text?[{...b,...applied}]:[]):[b];});
 for(const b of neighbors){
  if(edit.y+edit.size*.85>b.y-b.size*.2&&edit.y-edit.size*.2<b.y+b.size*.85){
   if(b.x+b.width<=edit.x+.5)minX=Math.max(minX,b.x+b.width+1);
   if(b.x>=edit.x+edit.width-.5)maxX=Math.min(maxX,b.x-1);
  }
 }
 const available=edit.align==='right'?anchor-minX:edit.align==='center'?2*Math.min(anchor-minX,maxX-anchor):maxX-anchor;
 // Preserve manual dimensions, but shrink previous *automatic* growth when the text gets shorter.
 const preferred=Math.max(...edit.text.split('\n').map(measure),1)+.25;
 const width=edit.manualWidth?edit.width:Math.max(edit.minimumWidth??edit.width,Math.min(preferred,Math.max(1,available)));
 const x=edit.align==='right'?anchor-width:edit.align==='center'?anchor-width/2:edit.x;
 const lines=wrapText(edit.text,width,measure),minimumHeight=edit.minimumHeight??edit.height,height=Math.max(minimumHeight,lines.length*edit.size*edit.lineSpacing+.1);
 let y=edit.y;
 if(clip){
  // A substituted font can have deeper descenders than the original. Move the baseline
  // only as much as necessary, and only if *all* new glyph ink still fits the original clip.
  let minimum=-Infinity,maximum=Infinity;
  for(let i=0;i<lines.length;i++)for(const glyph of face.layout(lines[i]).glyphs){const b=glyph.bbox;if(b.maxY<=b.minY||b.maxX<=b.minX)continue;const baseline=edit.y-i*edit.size*edit.lineSpacing,unit=edit.size/face.unitsPerEm;minimum=Math.max(minimum,clip[1]-(baseline+b.minY*unit));maximum=Math.min(maximum,clip[3]-(baseline+b.maxY*unit));}
  if(minimum<=maximum)y+=Math.max(minimum,Math.min(0,maximum));
 }
 let floor=bottom;
 for(const b of neighbors)if(b.x<x+width&&b.x+b.width>x&&b.y+b.size*.85<=y-edit.size*.2)floor=Math.max(floor,b.y+b.size*.85+1);
 // Keep the requested dimensions when there is genuinely no room: final validation explains it.
 return {...edit,x,y,width,height:Math.max(minimumHeight,Math.min(height,Math.max(edit.size*edit.lineSpacing,y+edit.size*.85-floor)))};
}
