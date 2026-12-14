import {PDFHexString} from 'pdf-lib';
/** Font-backed horizontal Unicode, rather than an ASCII-only rule. Complex shaping stays guarded. */
export const supportedNativeText=(text:string)=>/^[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{N}\p{P}\p{S}\p{Zs}\r\n\t\u200b]*$/u.test(text);
export interface SourceGlyph{unicode:string;originalCharCode:number;width:number;isSpace:boolean;}
export interface SourceOp{name:string;start:number;end:number;streamIndex:number;}
export interface MarkScope{inline:boolean;tag?:string;values:Record<string,{kind?:string;bytes?:Uint8Array}>;shows:SourceRun[];mcid?:number;}
export interface SourceRun{text:string;fontName:string;fontSize:number;color:string;charSpacing:number;wordSpacing:number;hScale:number;textRise:number;renderMode:number;opacity:number;masked:boolean;vertical?:boolean;ctm:number[];glyphs:(SourceGlyph|number)[];codeWidth:number;sourceOp:SourceOp;fontMatch:{family:string;bold:boolean;italic:boolean;original:string;substitute:boolean;confidence:string};sourceFontKey:string;imageDominant?:boolean;inForm?:boolean;nativeError?:string;basis?:number[];sourceAdvance?:number;clip?:number[];scopes?:MarkScope[];segments?:SourceRun[];block?:{x:number;y:number;width:number;height:number;scale:number;size:number;reason:string;angle:number};}
function properties(r:SourceRun){
 const m=r.basis,s=m?Math.hypot(m[0],m[1]):0,size=r.fontSize*s,x=m?.[4]||0,y=(m?.[5]||0)+r.textRise*(m?.[3]||0);
 const sy=m?Math.hypot(m[2],m[3]):0,dot=m?m[0]*m[2]+m[1]*m[3]:Infinity,det=m?(m[0]*m[3]-m[1]*m[2]):0;
 const uniform=!!m&&s>0&&sy>0&&det>0&&Math.abs(s-sy)<=Math.max(.001,s*.002)&&Math.abs(dot)<=Math.max(.001,s*sy*.002);
 const angle=m?Math.atan2(m[1],m[0]):0;
 let reason=r.nativeError||'';
 // A rotated text matrix is safe: the source text matrix remains in effect while
 // the replacement is emitted.  Skew, reflection and non-uniform scale are not.
 if(!reason&&(!uniform||r.fontSize<=0))reason='This block uses skewed or nonuniform text positioning.';
 if(!reason&&(r.hScale<=0||!Number.isFinite(r.wordSpacing)))reason='This block uses invalid text spacing.';
 if(!reason&&r.imageDominant)reason='Image-dominant or OCR text is not safely editable.';
 // Unknown embedded names are rendered with an explicit, metric-safe substitute;
 // the toolbar discloses the substitution instead of making the block uneditable.
 if(!reason&&!r.fontMatch)reason='The original font resource is missing.';
 if(!reason&&!supportedNativeText(r.text))reason='This text needs complex-script shaping that is not yet supported.';
 const width=Math.max(.1,(r.sourceAdvance||0)*s);
 return {x,y,width,height:size*1.2,scale:s,size,reason,angle};
}
function actual(scope:MarkScope){const value=scope.values['/ActualText'];if(value?.bytes)return PDFHexString.of(Array.from(value.bytes,n=>n.toString(16).padStart(2,'0')).join('')).decodeText();return null;}
export function groupNativeRuns(raw:SourceRun[]){const groups:SourceRun[]=[];for(const r of raw){const p=properties(r),last=groups.at(-1),b=last?.block,gap=b?p.x-b.x-b.width:Infinity;
 const join=!!last&&!p.reason&&!b!.reason&&Math.abs(p.y-b!.y)<.1&&Math.abs(p.size-b!.size)<.1&&r.sourceFontKey===last.sourceFontKey&&r.color===last.color&&JSON.stringify(r.clip)===JSON.stringify(last.clip)&&gap>=-Math.max(.2,p.size*.05)&&gap<=p.size*.85;
 if(join){last!.segments!.push(r);last!.block!.width=Math.max(b!.width,p.x+p.width-b!.x);}else groups.push({...r,segments:[r],block:p});}
 for(const group of groups){const segments=group.segments!,selected=new Set(segments),used=new Set<MarkScope>();let text='',end=group.block!.x;
  for(const r of segments){const p=properties(r),scope=r.scopes?.find(s=>s.values['/ActualText']),gap=p.x-end;if(scope&&used.has(scope)){end=p.x+p.width;continue;}if(gap>group.block!.size*.16&&text&&!/\s$/.test(text)&&!/^\s/.test(r.text))text+=' ';if(scope){if(!scope.inline||scope.values['/ActualText']?.kind!=='string'||!scope.shows.every(s=>selected.has(s)))group.block!.reason='This alternate-text scope crosses block boundaries and cannot be edited safely.';const alt=actual(scope);if(alt!==null){text+=alt;used.add(scope);}else text+=r.text;}else text+=r.text;end=p.x+p.width;}
  // Google Docs emits U+200B as a nonpainting layout marker in ActualText.
  group.text=text.replace(/\u200b/g,'');
  if(!supportedNativeText(group.text)&&!group.block!.reason)group.block!.reason='This text needs complex-script shaping that is not yet supported.';
  const b=group.block!,clip=group.clip;
  if(clip&&!b.reason){
   // Allow antialiasing/descender slop at a rectangular clip edge, but keep the
   // guard for genuinely hidden glyphs.  The previous point test rejected normal
   // PDF text whose baseline touched the clip boundary.
   const ink=[b.x,b.y-b.size*.25,b.x+b.width,b.y+b.size*.9],ix=Math.max(0,Math.min(ink[2],clip[2])-Math.max(ink[0],clip[0])),iy=Math.max(0,Math.min(ink[3],clip[3])-Math.max(ink[1],clip[1]));
   const area=Math.max(.01,(ink[2]-ink[0])*(ink[3]-ink[1])),ratio=ix*iy/area;
   if(ratio<.92)b.reason='This text is partly clipped; replacing it could reveal hidden glyphs.';
  }
 }
 return groups;
}
