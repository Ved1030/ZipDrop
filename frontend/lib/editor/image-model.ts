export type WrapMode="inline"|"square"|"topBottom"|"behind"|"front";
export interface Crop {l:number;t:number;r:number;b:number}
export interface ImageSettings {
  width:number;height:number;originalWidth:number;originalHeight:number;originalRef:string;
  crop:Crop;rotation:number;flipX:boolean;flipY:boolean;wrap:WrapMode;
  anchorId:string;positionReference:string;offsetX:number;offsetY:number;
  alignment:"left"|"center"|"right";distance:number;zOrder:number;aspectLock:boolean;
}
const num=(value:unknown,fallback:number)=>Number.isFinite(Number(value))&&value!==null?Number(value):fallback;
export function imageSettings(attrs:Record<string,unknown>):ImageSettings {
  const source=(attrs.ooxml||{}) as {source?:string;crop?:Crop;rotation?:number;flipX?:boolean;flipY?:boolean;zOrder?:number;anchor?:boolean;wrap?:string;horizontal?:{offset?:number;relativeFrom?:string};vertical?:{offset?:number}};
  const importedWrap:WrapMode=source.wrap==="behind"?"behind":source.wrap==="wrapTopAndBottom"?"topBottom":source.wrap==="wrapSquare"?"square":source.wrap==="inFront"||source.wrap==="wrapNone"?"front":"inline";
  const raw=(attrs.crop||source.crop||{}) as Crop;
  const crop={l:Math.max(0,num(raw.l,0)),t:Math.max(0,num(raw.t,0)),r:Math.max(0,num(raw.r,0)),b:Math.max(0,num(raw.b,0))};
  if(crop.l+crop.r>.98){crop.l=0;crop.r=0;}if(crop.t+crop.b>.98){crop.t=0;crop.b=0;}
  return {width:Math.max(16,num(attrs.width,240)),height:Math.max(16,num(attrs.height,160)),originalWidth:num(attrs.originalWidth,0),originalHeight:num(attrs.originalHeight,0),originalRef:String(attrs.originalRef||source.source||""),crop,
    rotation:((num(attrs.rotation,source.rotation||0)%360)+360)%360,flipX:!!(attrs.flipX??source.flipX),flipY:!!(attrs.flipY??source.flipY),
    wrap:(["inline","square","topBottom","behind","front"].includes(String(attrs.wrap))?attrs.wrap:importedWrap) as WrapMode,
    anchorId:String(attrs.anchorId||""),positionReference:String(attrs.positionReference||source.horizontal?.relativeFrom||"paragraph"),
    offsetX:num(attrs.offsetX,source.horizontal?.offset||0),offsetY:num(attrs.offsetY,source.vertical?.offset||0),
    alignment:attrs.alignment==="right"?"right":attrs.alignment==="center"?"center":"left",distance:Math.max(0,Math.min(96,num(attrs.distance,8))),zOrder:Math.max(0,Math.min(9999,num(attrs.zOrder,source.zOrder||1))),aspectLock:attrs.aspectLock!==false};
}
export function fitImage(settings:ImageSettings,maxWidth:number,maxHeight:number):ImageSettings {
  const angle=settings.rotation*Math.PI/180,c=Math.abs(Math.cos(angle)),s=Math.abs(Math.sin(angle));
  const w=settings.width*c+settings.height*s,h=settings.width*s+settings.height*c;
  const scale=Math.min(1,Math.max(16,maxWidth)/w,Math.max(16,maxHeight)/h);
  return {...settings,width:Math.round(settings.width*scale*100)/100,height:Math.round(settings.height*scale*100)/100};
}
export function imageBox(settings:ImageSettings){const a=settings.rotation*Math.PI/180;return {width:Math.abs(settings.width*Math.cos(a))+Math.abs(settings.height*Math.sin(a)),height:Math.abs(settings.width*Math.sin(a))+Math.abs(settings.height*Math.cos(a))};}
/** The same static structure is used for thumbnails, HTML recovery and NodeView. */
export function imageStyles(settings:ImageSettings){
  const box=imageBox(settings),floating=settings.wrap==="square",absolute=settings.wrap==="behind"||settings.wrap==="front";
  const outer:Record<string,string|number>={display:settings.wrap==="topBottom"?"block":"inline-block",width:box.width,height:box.height,verticalAlign:"middle",position:absolute?"absolute":"relative",lineHeight:0,overflow:"visible",maxWidth:"none",zIndex:(settings.wrap==="behind"?-20000:settings.wrap==="front"?20000:1)+settings.zOrder};
  if(absolute){outer.left=settings.offsetX;outer.top=settings.offsetY;}
  if(floating){outer.float=settings.alignment==="right"?"right":"left";outer.margin=`${settings.distance}px`;}
  if(settings.wrap==="topBottom"){outer.clear="both";outer.marginTop=settings.distance;outer.marginBottom=settings.distance;outer.marginLeft=settings.alignment==="center"?"auto":settings.alignment==="right"?"auto":0;outer.marginRight=settings.alignment==="center"?"auto":0;}
  if(settings.wrap==="inline"){outer.marginLeft=settings.alignment==="left"?0:settings.distance;outer.marginRight=settings.distance;}
  const frame={position:"absolute",width:settings.width,height:settings.height,left:(box.width-settings.width)/2,top:(box.height-settings.height)/2,overflow:"hidden",transform:`rotate(${settings.rotation}deg) scale(${settings.flipX?-1:1},${settings.flipY?-1:1})`,transformOrigin:"center"};
  const crop=settings.crop;
  const picture={position:"absolute",width:settings.width/(1-crop.l-crop.r),height:settings.height/(1-crop.t-crop.b),"--zd-image-height":`${settings.height/(1-crop.t-crop.b)}px`,left:-crop.l*settings.width/(1-crop.l-crop.r),top:-crop.t*settings.height/(1-crop.t-crop.b),maxWidth:"none",maxHeight:"none",imageOrientation:"from-image",objectFit:"fill"};
  return {outer,frame,picture};
}
export function cssText(style:Record<string,string|number>){const unitless=new Set(["zIndex","lineHeight","opacity"]);return Object.entries(style).map(([key,value])=>key.replace(/[A-Z]/g,c=>"-"+c.toLowerCase())+":"+(typeof value==="number"&&!unitless.has(key)?value+"px":value)).join(";");}
