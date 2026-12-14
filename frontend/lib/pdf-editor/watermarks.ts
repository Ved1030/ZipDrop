import {makeObject,objectLimits,type ImageAsset,type PdfObject,type WatermarkSettings} from './objects';
import {centeredObject,cropAspect} from './images';
import type {PageLayout} from './coordinates';
import {parseRanges} from './document';
export const defaultWatermark=():WatermarkSettings=>({groupId:crypto.randomUUID(),kind:'text',layer:'above',position:'center',layout:'single',range:'current',customRange:'1',customX:50,customY:50,size:160,angle:35});
export function watermarkPages(pages:PageLayout[],current:number,w:WatermarkSettings){const indices=w.range==='all'?pages.map((_,i)=>i):w.range==='odd'?pages.flatMap((_,i)=>i%2===0?[i]:[]):w.range==='even'?pages.flatMap((_,i)=>i%2?[i]:[]):w.range==='custom'?parseRanges(w.customRange,pages.length):[current];return indices.map(i=>pages[i]).filter(Boolean);}
export function watermarks(pages:PageLayout[],current:number,template:PdfObject,w:WatermarkSettings,asset?:ImageAsset){const targets=watermarkPages(pages,current,w),objects:PdfObject[]=[];
 for(const page of targets){const unit=Math.hypot(page.transform[0],page.transform[1]),width=w.kind==='image'?Math.min(w.size,page.width*.8)/unit:Math.min(Math.max(70,template.text.length*template.fontSize*.65+8),page.width*.82)/unit,height=w.kind==='image'?width/cropAspect(asset!,template.crop||{left:0,top:0,right:0,bottom:0}):Math.max(template.fontSize*1.5,Math.ceil(template.text.length*template.fontSize*.65/(width*unit))*template.fontSize*1.25+8)/unit;
 const style={...template,type:'watermark' as const,width,height,fontSize:template.fontSize/unit,rotation:page.rotation+w.angle,watermark:{...w},lockAspect:true},r=w.angle*Math.PI/180,bw=(Math.abs(Math.cos(r))*width+Math.abs(Math.sin(r))*height)*unit,bh=(Math.abs(Math.sin(r))*width+Math.abs(Math.cos(r))*height)*unit,margin=24;
 const add=(x:number,y:number)=>{if(objects.length>=objectLimits().count)throw Error('This watermark layout exceeds the object limit. Use fewer pages or larger tiles.');objects.push(centeredObject(page,{...makeObject(page.id,'watermark',0,0,style),id:crypto.randomUUID(),pageId:page.id,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()},x,y));};
 if(w.layout==='tiled'){const stepX=Math.max(100,bw+55),stepY=Math.max(80,bh+55);for(let y=margin+bh/2;y<page.height;y+=stepY)for(let x=margin+bw/2;x<page.width;x+=stepX)add(x,y);if(!objects.some(o=>o.pageId===page.id))add(page.width/2,page.height/2);}
 else{let x=page.width/2,y=page.height/2;if(w.position.includes('left'))x=margin+bw/2;if(w.position.includes('right'))x=page.width-margin-bw/2;if(w.position.startsWith('top'))y=margin+bh/2;if(w.position.startsWith('bottom'))y=page.height-margin-bh/2;if(w.position==='custom'){x=page.width*w.customX/100;y=page.height*w.customY/100;}add(x,y);}
 }return objects;
}
