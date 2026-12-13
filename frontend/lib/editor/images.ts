import ImageBase from "@tiptap/extension-image";
import { ReactNodeViewRenderer } from "@tiptap/react";
import { Plugin } from "@tiptap/pm/state";
import ImageNodeView from "@/components/editor/ImageNodeView";
import { imageSettings, imageStyles, cssText,fitImage } from "./image-model";
import { insertImageFiles } from "./image-files";
import { Extension, type CommandProps } from "@tiptap/core";
export const ImageAnchorAttributes=Extension.create({
  name:"imageAnchorAttributes",
  addGlobalAttributes(){return [{types:["paragraph","heading"],attributes:{imageAnchorId:{
    default:null,parseHTML:(el:HTMLElement)=>el.dataset.imageAnchor||null,
    renderHTML:(attrs:Record<string,unknown>)=>attrs.imageAnchorId?{"data-image-anchor":attrs.imageAnchorId}:{},
  }}}];},
});
const keys=["originalRef","originalWidth","originalHeight","crop","rotation","flipX","flipY","wrap","anchorId","positionReference","offsetX","offsetY","alignment","distance","zOrder","aspectLock","imageId"];
const safeSrc=(src:string)=>/^(data:image\/(?:png|jpeg|gif|webp);base64,|blob:|https?:)/i.test(src);
export const EditableImage=ImageBase.extend({
  name:"image",draggable:true,
  addNodeView(){return ReactNodeViewRenderer(ImageNodeView);},
  addAttributes(){return {...this.parent?.(),width:{default:null},height:{default:null},...Object.fromEntries(keys.map(key=>[key,{default:null,renderHTML:()=>({})}]))};},
  parseHTML(){return [
    {tag:"span[data-zd-image]",getAttrs:element=>{
      const el=element as HTMLElement;try{const raw=JSON.parse(el.dataset.zdImage||"{}"),src=el.querySelector("img")?.getAttribute("src")||"";if(!safeSrc(src))return false;
        return {...Object.fromEntries([...keys,"width","height","alt","title","ooxml","originId"].filter(k=>Object.hasOwn(raw,k)).map(k=>[k,raw[k]])),src};
      }catch{return false;}
    }},
    {tag:"img[src]",getAttrs:element=>{const el=element as HTMLElement,src=el.getAttribute("src")||"";if(!safeSrc(src))return false;return {src,alt:el.getAttribute("alt"),title:el.getAttribute("title"),width:parseFloat(el.getAttribute("width")||el.style.width)||null,height:parseFloat(el.getAttribute("height")||el.style.height)||null};}},
  ];},
  renderHTML({node}){
    const settings=imageSettings(node.attrs),styles=imageStyles(settings),data:Record<string,unknown>={...node.attrs,...settings};delete data.src;
    return ["span",{"data-zd-image":JSON.stringify(data),"data-editor-image":"true","data-wrap":settings.wrap,"data-origin-id":node.attrs.originId||"",style:cssText(styles.outer)},["span",{"data-image-frame":"true",style:cssText(styles.frame)},["img",{src:node.attrs.src,alt:node.attrs.alt||"",title:node.attrs.title||"",style:cssText(styles.picture)}]]];
  },
  addCommands(){return {...this.parent?.(),setImageWidth:(width:string)=>({commands,editor}:CommandProps)=>{const value=Number(width);if(!Number.isFinite(value)||value<16||value>5000)return false;const current=imageSettings(editor.getAttributes('image')),next={...current,width:value,height:current.aspectLock?value*current.height/current.width:current.height};return commands.updateAttributes('image',fitImage(next,editor.view.dom.clientWidth||640,1000));}};},
  addProseMirrorPlugins(){return [new Plugin({
    props:{
      handleDOMEvents:{drop:(view,event)=>{
        const files=Array.from(event.dataTransfer?.files||[]),id=event.dataTransfer?.getData("application/x-zipdrop-image");
        const pos=view.posAtCoords({left:event.clientX,top:event.clientY})?.pos;
        if(files.length){event.preventDefault();void insertImageFiles(this.editor,files,pos);return true;}
        if(!id||pos===undefined)return false;
        let source:number|undefined,image:import("@tiptap/pm/model").Node|undefined;
        view.state.doc.descendants((n,p)=>{if(n.type.name==="image"&&(n.attrs.imageId===id||String(p)===id)){source=p;image=n;}});
        if(source===undefined||!image)return false;event.preventDefault();
        if(pos>=source&&pos<=source+image.nodeSize)return true;
        const tr=view.state.tr.delete(source,source+image.nodeSize),target=tr.mapping.map(pos);
        tr.insert(target,image);view.dispatch(tr);view.focus();return true;
      }},
      handlePaste:(view,event)=>{const files=Array.from(event.clipboardData?.files||[]);if(!files.length)return false;void insertImageFiles(this.editor,files);return true;},
      handleDrop:(view,event,moved)=>{const files=Array.from(event.dataTransfer?.files||[]);if(moved||!files.length)return false;event.preventDefault();const pos=view.posAtCoords({left:event.clientX,top:event.clientY})?.pos;void insertImageFiles(this.editor,files,pos);return true;},
    },
    appendTransaction:(transactions,old,state)=>{
      if(!transactions.some(t=>t.docChanged))return null;
      const tr=state.tr,parents=new Map<number,string>(),used=new Map<string,number>();
      state.doc.descendants((node,pos)=>{
        if(node.type.name!=="image")return;
        const resolved=state.doc.resolve(pos),parent=resolved.parent,parentPos=resolved.depth?resolved.before():undefined;
        let id=parents.get(parentPos??-1)||parent.attrs.imageAnchorId||parent.attrs.originId||"anchor-"+crypto.randomUUID();
        if(used.has(id)&&used.get(id)!==parentPos)id="anchor-"+crypto.randomUUID();
        parents.set(parentPos??-1,id);used.set(id,parentPos??-1);
        if(parent.attrs.imageAnchorId!==id&&parentPos!==undefined)tr.setNodeMarkup(parentPos,undefined,{...parent.attrs,imageAnchorId:id});
        if(node.attrs.anchorId!==id||!node.attrs.imageId||!node.attrs.positionReference)tr.setNodeMarkup(pos,undefined,{...node.attrs,...(!node.attrs.positionReference?imageSettings(node.attrs):{}),anchorId:id,imageId:node.attrs.imageId||"image-"+crypto.randomUUID()});
      });
      return tr.docChanged?tr.setMeta("addToHistory",false):null;
    },
  })];},
});
