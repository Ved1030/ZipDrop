import manifest from '../../public/fonts/pdf-editor/manifest.json';
import {resolvedFont,loadEditorFont,EDITOR_FONTS} from '../editor/fonts';
export {loadEditorFont,EDITOR_FONTS};
export function fontFace(font:string,bold=false,italic=false){const records=manifest as Record<string,{url:string;style:string;weight:number;source:string;license:string;version:string}>;return records[`${resolvedFont(font)}:${bold}:${italic}`];}
const cache=new Map<string,Promise<Uint8Array>>();
export function fontBytes(font:string,bold=false,italic=false){const face=fontFace(font,bold,italic);if(!face)throw Error('This font is unavailable. Choose an installed editor font.');let data=cache.get(face.url);if(!data){data=fetch(face.url).then(async r=>{if(!r.ok)throw Error('Font could not be loaded. Your document has not changed.');return new Uint8Array(await r.arrayBuffer());}).catch(e=>{cache.delete(face.url);throw e;});cache.set(face.url,data);if(cache.size>12)cache.delete(cache.keys().next().value!);}return data;}
