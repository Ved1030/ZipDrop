import { Extension, Mark, Node } from "@tiptap/core";
import { mergeAttributes } from "@tiptap/core";
import type { NativeImport } from "./types";
import { fontStack } from "../fonts";
type P=Record<string,unknown>;
function css(attrs:P,type:string){
  const parts:string[]=[],metadata=(attrs.ooxml||{}) as P;
  const section=metadata.sectionGeometry as P|undefined;
  if(section&&Number(attrs.sectionIndex)>0){parts.push(`width:${Number(section.width)}px`);if(section.left)parts.push(`position:relative;left:${Number(section.left)}px`);}
  if(type==="paragraph"||type==="heading"){
    const run=metadata.runDefaults as P|undefined;
    if(run?.fontSize)parts.push(`font-size:${Number(run.fontSize)}px`);
    if(run?.fontFamily)parts.push(`font-family:${fontStack(String(run.fontFamily))}`);
    if(attrs.indentLeft)parts.push(`margin-left:${Number(attrs.indentLeft)}px`);
    if(attrs.indentRight)parts.push(`margin-right:${Number(attrs.indentRight)}px`);
    if(attrs.firstLine)parts.push(`text-indent:${Number(attrs.firstLine)}px`);
    if(attrs.lineRule==="atLeast")parts.push(`min-height:${String(attrs.lineHeight)}`);
    if(attrs.keepNext)parts.push("break-after:avoid");if(attrs.keepLines)parts.push("break-inside:avoid");
    if(attrs.tabs)parts.push("tab-size:4");
    const border=attrs.borders as P|undefined;if(border)Object.entries(border).forEach(([key,value])=>{if(["top","right","bottom","left"].includes(key))parts.push(`border-${key}:${value}`);});
  }
  if(type==="tableRow"&&metadata.height)parts.push(`${metadata.heightRule==="exact"?"height":"min-height"}:${Number(metadata.height)}px`);
  if(type==="tableCell"||type==="tableHeader"){
    const padding=metadata.padding as P|undefined;if(padding)Object.entries(padding).forEach(([k,v])=>{if(["top","left","bottom","right"].includes(k))parts.push(`padding-${k}:${Number(v)}px`);});
    if(metadata.verticalAlign)parts.push(`vertical-align:${metadata.verticalAlign==="center"?"middle":metadata.verticalAlign==="bottom"?"bottom":"top"}`);
    const borders=metadata.borders as P|undefined;if(borders)Object.entries(borders).forEach(([k,v])=>{if(["top","left","bottom","right"].includes(k))parts.push(`border-${k}:${v}`);});
  }
  if(type==="table"&&metadata.width){const width=metadata.width as P;if(width.type==="pct")parts.push(`width:${Number(width.value)/50}%`);else if(width.type==="dxa")parts.push(`width:${Number(width.value)/15}px`);if(metadata.alignment==="center")parts.push("margin-left:auto;margin-right:auto");}
  if(type==="image"){
    if(attrs.height)parts.push(`height:${Number(attrs.height)}px`);
    const crop=metadata.crop as P|undefined;if(crop)parts.push(`clip-path:inset(${Number(crop.t)*100}% ${Number(crop.r)*100}% ${Number(crop.b)*100}% ${Number(crop.l)*100}%)`);
    if(metadata.rotation)parts.push(`transform:rotate(${Number(metadata.rotation)}deg)`);
  }
  return parts.join(";");
}
export const NativeImportAttributes=Extension.create({
  name:"nativeImportAttributes",
  addStorage(){return {session:null as NativeImport|null,original:null as ArrayBuffer|null,baseline:null as unknown};},
  addGlobalAttributes(){return [
    {types:["doc"],attributes:{importMetadata:{default:null,renderHTML:()=>({})}}},
    ...["paragraph","heading","table","tableRow","tableCell","tableHeader","image","manualPageBreak","sectionBreak"].map(type=>({types:[type],attributes:{
      originId:{default:null,renderHTML:(a:P)=>a.originId?{"data-origin-id":a.originId}:{},parseHTML:(e:HTMLElement)=>e.dataset.originId||null},
      ooxml:{default:null,renderHTML:(a:P)=>css(a,type)?{style:css(a,type)}:{},parseHTML:()=>null},
      sectionIndex:{default:0,renderHTML:()=>({})},
      ...Object.fromEntries(["styleId","styleName","indentLeft","indentRight","firstLine","lineRule","keepNext","keepLines","pageBreakBefore","tabs","numbering","outlineLevel","borders"].map(key=>[key,{default:null,renderHTML:(a:P)=>key==="styleName"&&a[key]?{"data-word-style":a[key]}:{}}])),
    }})),
    {types:["textStyle"],attributes:{
      letterSpacing:{default:null,renderHTML:(a:P)=>a.letterSpacing?{style:`letter-spacing:${Number(a.letterSpacing)}px`}:{}},
      smallCaps:{default:null,renderHTML:(a:P)=>a.smallCaps?{style:"font-variant:small-caps"}:{}},
      caps:{default:null,renderHTML:(a:P)=>a.caps?{style:"text-transform:uppercase"}:{}},
    }},
  ];},
});
export const OoxmlRun=Mark.create({name:"ooxmlRun",inclusive:false,addAttributes(){return {originId:{default:null},properties:{default:null}};},parseHTML(){return [{tag:"span[data-ooxml-run]"}];},renderHTML({HTMLAttributes}){return ["span",{"data-ooxml-run":HTMLAttributes.originId},0];}});
export const ImportBookmark=Node.create({name:"importBookmark",inline:true,group:"inline",atom:true,addAttributes(){return {name:{default:""},originId:{default:null}};},parseHTML(){return [{tag:"span[data-word-bookmark]"}];},renderHTML({node}){return ["span",{id:String(node.attrs.name),"data-word-bookmark":"true","aria-hidden":"true"}];}});
export const ImportField=Node.create({name:"importField",inline:true,group:"inline",atom:true,addAttributes(){return {instruction:{default:""},originId:{default:null}};},parseHTML(){return [{tag:"span[data-word-field]"}];},renderHTML({node}){return ["span",{"data-word-field":node.attrs.instruction,"aria-hidden":"true",style:"display:none"}];}});
export const ImportRule=Node.create({name:"importRule",inline:true,group:"inline",atom:true,addAttributes(){return {originId:{default:null}};},parseHTML(){return [{tag:"span[data-word-rule]"}];},renderHTML(){return ["span",{"data-word-rule":"true",style:"display:inline-block;width:100%;height:2px;border-top:1.5pt solid #a0a0a0;vertical-align:middle"}];}});
export const ImportUnsupported=Node.create({name:"importUnsupported",group:"block",atom:true,addAttributes(){return {feature:{default:"content"},label:{default:"Unsupported content"},originId:{default:null}};},parseHTML(){return [{tag:"div[data-import-unsupported]"}];},renderHTML({node,HTMLAttributes}){return ["div",mergeAttributes(HTMLAttributes,{"data-import-unsupported":node.attrs.feature,style:"padding:8px;border:1px dashed var(--border);color:var(--text-secondary);font-size:12px;white-space:pre-wrap"}),String(node.attrs.label)];}});
