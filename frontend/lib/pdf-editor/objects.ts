import type {PageLayout} from './coordinates';
export type Point={x:number;y:number};
export type ObjectKind='text'|'rectangle'|'rounded'|'ellipse'|'line'|'arrow'|'check'|'cross'|'ink'|'highlight'|'underline'|'strike'|'image'|'watermark'|'signature';
export interface ImageAsset{originalWidth?:number;originalHeight?:number;optimized?:boolean;id:string;name:string;mime:'image/png'|'image/jpeg';dataUrl:string;width:number;height:number;bytes:number;}
export interface ImageCrop{left:number;top:number;right:number;bottom:number;}
export interface WatermarkSettings{groupId:string;kind:'text'|'image';layer:'above'|'below';position:'center'|'top-left'|'top-right'|'bottom-left'|'bottom-right'|'top'|'bottom'|'custom';layout:'single'|'tiled';range:'current'|'all'|'odd'|'even'|'custom';customRange:string;customX:number;customY:number;size:number;angle:number;}
export interface PdfObject {
 id:string;pageId:string;type:ObjectKind;x:number;y:number;width:number;height:number;rotation:number;
 font:string;fontSize:number;bold:boolean;italic:boolean;underline:boolean;align:'left'|'center'|'right';lineSpacing:number;
 color:string;fill:string|null;strokeWidth:number;opacity:number;dash:'solid'|'dashed'|'dotted';
 z:number;locked:boolean;createdAt:string;updatedAt:string;text:string;points:Point[];quads:Point[][];
 assetId?:string;crop?:ImageCrop;lockAspect?:boolean;flipX?:boolean;flipY?:boolean;signatureMode?:'draw'|'type'|'upload';strokes?:Point[][];watermark?:WatermarkSettings;
}
export type AnnotationTool='select'|'text'|'pen'|'eraser'|'rectangle'|'rounded'|'ellipse'|'line'|'arrow'|'check'|'cross'|'highlight'|'underline'|'strike';
export const OBJECT_LIMITS={count:3000,text:10000,points:6000,documentText:500000,documentPoints:200000};
export function objectLimits(){const value=(key:string,fallback:number,max:number)=>{const n=Number(typeof localStorage==='undefined'?0:localStorage.getItem(key));return n>0?Math.min(max,Math.floor(n)):fallback;};return {...OBJECT_LIMITS,count:value('zipdrop.pdf.maxObjects',3000,10000),text:value('zipdrop.pdf.maxObjectText',10000,30000)};}
export const cleanText=(s:string,max=OBJECT_LIMITS.text)=>s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,'').replace(/\r\n?/g,'\n').slice(0,max);
export function makeObject(pageId:string,type:ObjectKind,x:number,y:number,style:Partial<PdfObject>={}):PdfObject {const now=new Date().toISOString();return {id:crypto.randomUUID(),pageId,type,x,y,width:180,height:70,rotation:0,font:'Carlito',fontSize:16,bold:false,italic:false,underline:false,align:'left',lineSpacing:1.25,color:'#172b3a',fill:null,strokeWidth:2,opacity:type==='highlight'?.35:1,dash:'solid',z:Date.now(),locked:false,createdAt:now,updatedAt:now,text:'',points:[],quads:[],...style};}
export function cloneObject(o:PdfObject,pageId=o.pageId,offset=12){const now=new Date().toISOString();return {...o,id:crypto.randomUUID(),pageId,x:o.x+offset,y:o.y-offset,z:Date.now(),createdAt:now,updatedAt:now,points:o.points.map(p=>({...p})),quads:o.quads.map(q=>q.map(p=>({...p}))),strokes:o.strokes?.map(s=>s.map(p=>({...p}))),crop:o.crop?{...o.crop}:undefined,watermark:o.watermark?{...o.watermark}:undefined};}
export const isTextObject=(o:PdfObject)=>o.type==='text'||o.type==='signature'&&o.signatureMode==='type'||o.type==='watermark'&&o.watermark?.kind==='text';
export const isImageObject=(o:PdfObject)=>o.type==='image'||o.type==='signature'&&o.signatureMode==='upload'||o.type==='watermark'&&o.watermark?.kind==='image';
export const emptyCrop:ImageCrop={left:0,top:0,right:0,bottom:0};
export function objectMatrix(o:PdfObject){const r=o.rotation*Math.PI/180,c=Math.cos(r),s=Math.sin(r);return [c,s,-s,c,o.x,o.y] as const;}
export function localToPdf(o:PdfObject,p:Point):Point {const [a,b,c,d,e,f]=objectMatrix(o);return {x:a*p.x+c*p.y+e,y:b*p.x+d*p.y+f};}
export function pdfToLocal(o:PdfObject,p:Point):Point {const r=-o.rotation*Math.PI/180,c=Math.cos(r),s=Math.sin(r),x=p.x-o.x,y=p.y-o.y;return {x:c*x-s*y,y:s*x+c*y};}
export function bounds(points:Point[]){const x=Math.min(...points.map(p=>p.x)),y=Math.min(...points.map(p=>p.y));return {x,y,width:Math.max(1,Math.max(...points.map(p=>p.x))-x),height:Math.max(1,Math.max(...points.map(p=>p.y))-y)};}
export function pathFor(o:PdfObject,svg=false){const y=(n:number)=>svg?n:-n;
 if(o.type==='ink'){if(!o.points.length)return '';let d=`M ${o.points[0].x} ${y(o.points[0].y)}`;for(let i=1;i<o.points.length;i++){const a=o.points[i-1],b=o.points[i];d+=` Q ${a.x} ${y(a.y)} ${(a.x+b.x)/2} ${y((a.y+b.y)/2)}`;}const last=o.points.at(-1)!;return d+` L ${last.x} ${y(last.y)}`;}
 const w=o.width,h=o.height;if(o.type==='check')return `M 0 ${y(h*.5)} L ${w*.35} 0 L ${w} ${y(h)}`;
 if(o.type==='cross')return `M 0 0 L ${w} ${y(h)} M 0 ${y(h)} L ${w} 0`;
 if(o.type==='rounded'){const r=Math.min(10,w/4,h/4);return `M ${r} 0 L ${w-r} 0 Q ${w} 0 ${w} ${y(r)} L ${w} ${y(h-r)} Q ${w} ${y(h)} ${w-r} ${y(h)} L ${r} ${y(h)} Q 0 ${y(h)} 0 ${y(h-r)} L 0 ${y(r)} Q 0 0 ${r} 0 Z`;}
 const start=o.points[0]||{x:0,y:0},end=o.points.at(-1)||{x:w,y:h};return `M ${start.x} ${y(start.y)} L ${end.x} ${y(end.y)}`;
}
export function wrapText(text:string,width:number,measure:(s:string)=>number){const lines:string[]=[];for(const paragraph of text.split('\n')){let line='';for(const word of paragraph.split(/(\s+)/)){if(line&&measure(line+word)>width){lines.push(line.trimEnd());line='';}if(measure(word)>width){const chars=typeof Intl.Segmenter==='undefined'?Array.from(word):Array.from(new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(word),part=>part.segment);for(const char of chars){if(line&&measure(line+char)>width){lines.push(line);line='';}line+=char;}}else line+=word;}lines.push(line);}return lines;}
export function pageObjects(objects:PdfObject[],page:PageLayout){return objects.filter(o=>o.pageId===page.id).sort((a,b)=>a.z-b.z);}
