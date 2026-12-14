/** Guarded parser: unsupported content grammar is rejected, never guessed. */




export {tokenize,parseContent} from './content-parser';
export function fontMatch(name){
 const clean=String(name||'').replace(/^\/?[A-Z]{6}\+/,'').trim();
 // PDF producers commonly use PostScript aliases and TeX's short Computer/Latin
 // Modern names.  These are metric-compatible families, not an assertion that the
 // original embedded font bytes are available in the browser.
 const aliases=[
  [/^Calibri/i,'Carlito'],[/^Cambria/i,'Caladea'],
  [/^(Helvetica|Arial|ArialMT|LiberationSans|FreeSans)/i,'Liberation Sans'],
  [/^(Times|TimesNewRoman|TimesNewRomanPS|LiberationSerif|NimbusRoman)/i,'Liberation Serif'],
  [/^(Courier|CourierNew|LiberationMono|NimbusMono)/i,'Liberation Mono'],
  [/^(CMR|CMSS|CMR10|LMRoman|LMR|Latin\s*Modern\s*Roman)/i,'Noto Serif'],
  [/^(CMMI|CMSY|CMEX|LMMath|LatinModernMath)/i,'Noto Serif'],
  [/^(CMTT|LMMono|LatinModernMono)/i,'Liberation Mono'],
  [/^(NotoSans|DejaVuSans)/i,'Noto Sans'],[/^(NotoSerif|DejaVuSerif)/i,'Noto Serif']
 ];
 const families=['Liberation Sans','Liberation Serif','Liberation Mono','Noto Sans Devanagari','Noto Sans','Noto Serif','JetBrains Mono','Open Sans','Carlito','Caladea','Inter','Roboto','Lato','Montserrat'];
 const normalize=s=>s.toLowerCase().replace(/[\s_\-]/g,'');
 const exact=families.find(f=>normalize(clean).startsWith(normalize(f)));
 const alias=aliases.find(([pattern])=>pattern.test(clean));
 const family=exact||alias?.[1]||'Noto Sans';
 const known=!!exact||!!alias;
 return {original:clean||'Unknown',family,substitute:!exact,confidence:exact?'family match':known?'metric-compatible substitute':'fallback substitution',bold:/bold|semibold|demi|black|heavy|CMBX/i.test(clean),italic:/italic|oblique|slanted|CMMI|CMIT|LMItalic/i.test(clean)};
}
export {sourceInfo,correlate,decodedShow} from './native-text-source';
export function groupText(items,rectangles=[]){const lines=items.filter(i=>i.str?.trim()).map((item,index)=>{const height=Math.hypot(item.transform[2],item.transform[3]),x=item.transform[4],y=item.transform[5],cell=rectangles.filter(([rx,ry,rw,rh])=>x>=rx&&x+item.width<=rx+rw+1&&y>=ry&&y+height<=ry+rh+2).sort((a,b)=>a[2]*a[3]-b[2]*b[3])[0];return {id:index,text:item.str,x,y,width:item.width,height,angle:Math.atan2(item.transform[1],item.transform[0])*180/Math.PI,font:item.fontName,cell:cell||null,words:item.str.split(/\s+/).filter(Boolean)};});const paragraphs=[];for(const line of lines){const previous=paragraphs.at(-1),last=previous?.lines.at(-1);if(!line.cell&&last&&!last.cell&&Math.abs(line.x-last.x)<2&&line.font===last.font&&Math.abs(line.height-last.height)<.5&&last.y-line.y>line.height&&last.y-line.y<line.height*1.9)previous.lines.push(line);else paragraphs.push({lines:[line]});}return {lines,paragraphs:paragraphs.filter(p=>p.lines.length>1),tableCells:lines.filter(l=>l.cell),wordCount:lines.reduce((n,l)=>n+l.words.length,0),semanticGuarantee:false};}
