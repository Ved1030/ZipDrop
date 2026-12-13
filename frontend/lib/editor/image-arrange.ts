import type { Editor } from "@tiptap/react";
import type { Node } from "@tiptap/pm/model";
import { NodeSelection } from "@tiptap/pm/state";
import { closeHistory } from "@tiptap/pm/history";
import { imageSettings } from "./image-model";
export function arrangeImage(editor:Editor,position:number,action:"forward"|"backward"|"front"|"back"){
  const selected=editor.state.doc.nodeAt(position);if(selected?.type.name!=="image")return;
  const plane=(node:Node)=>{const mode=imageSettings(node.attrs).wrap;return mode==="front"?"front":mode==="behind"?"behind":"flow";};
  const images:{node:Node;pos:number;rank:number}[]=[];
  editor.state.doc.descendants((node,pos)=>{if(node.type.name==="image"&&plane(node)===plane(selected))images.push({node,pos,rank:imageSettings(node.attrs).zOrder});});
  images.sort((a,b)=>a.rank-b.rank||a.pos-b.pos);
  const from=images.findIndex(image=>image.pos===position),to=action==="front"?images.length-1:action==="back"?0:Math.max(0,Math.min(images.length-1,from+(action==="forward"?1:-1)));
  if(from<0||from===to)return;
  const [item]=images.splice(from,1);images.splice(to,0,item);
  const tr=editor.state.tr;images.forEach((image,index)=>tr.setNodeMarkup(image.pos,undefined,{...image.node.attrs,zOrder:index+1}));
  tr.setSelection(NodeSelection.create(tr.doc,position));editor.view.dispatch(closeHistory(tr));
}
