"use client";
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { closeHistory } from "@tiptap/pm/history";
import { NodeSelection } from "@tiptap/pm/state";
import { Crop as CropIcon, RotateCw, RotateCcw, FlipHorizontal, FlipVertical, Copy, Trash2, Replace, Move, AlignLeft, AlignCenter, AlignRight, Layers, LockKeyhole, ChevronDown, MoreHorizontal, WrapText, Check } from "lucide-react";
import { fitImage, imageSettings, imageStyles, imageBox, type ImageSettings, type Crop, type WrapMode } from "@/lib/editor/image-model";
import { IMAGE_ACCEPT, imageNotice, readImage } from "@/lib/editor/image-files";
import { arrangeImage } from "@/lib/editor/image-arrange";
const handles=["nw","n","ne","e","se","s","sw","w"];
const wrapOptions:[WrapMode,string,string][]=[["inline","Inline","▧—"],["square","Square","▧≡"],["topBottom","Top and bottom","≡▧≡"],["behind","Behind text","▧abc"],["front","In front of text","abc▧"]];
export default function ImageNodeView({node,editor,getPos,selected:initialSelected,deleteNode}:NodeViewProps){
  const [selected,setSelected]=useState(initialSelected);
  const [dismissed,setDismissed]=useState(false),[interacting,setInteracting]=useState(false);
  const [menu,setMenu]=useState<"wrap"|"rotate"|"flip"|"arrange"|"more"|null>(null);
  const toolbarRef=useRef<HTMLDivElement>(null);
  useEffect(()=>{const update=()=>{try{setSelected(editor.state.selection instanceof NodeSelection&&editor.state.selection.from===getPos());}catch{setSelected(false);}};update();editor.on("transaction",update);return()=>{editor.off("transaction",update);};},[editor,getPos]);
  const root=useRef<HTMLSpanElement>(null),cropArea=useRef<HTMLDivElement>(null),activeCleanup=useRef<(()=>void)|null>(null);
  useEffect(()=>{
    const el=root.current;if(!el)return;
    // NodeViewWrapper supplies its own React drag handler, so add the payload
    // at the native capture boundary before it reaches that handler.
    const start=(event:DragEvent)=>{const pos=getPos();if(pos===undefined)return;const image=editor.state.doc.nodeAt(pos);event.stopPropagation();event.dataTransfer?.setData("application/x-zipdrop-image",String(image?.attrs.imageId||pos));if(event.dataTransfer)event.dataTransfer.effectAllowed="move";};
    el.addEventListener("dragstart",start,true);return()=>el.removeEventListener("dragstart",start,true);
  },[editor,getPos]);
  const settings=imageSettings(node.attrs),[draft,setDraft]=useState<Partial<ImageSettings>|null>(null),[crop,setCrop]=useState<Crop|null>(null),[ratio,setRatio]=useState("free"),[guide,setGuide]=useState("");
  const [toolbar,setToolbar]=useState({left:0,top:0,above:false,space:320,maxWidth:480});
  useEffect(()=>{setDismissed(false);setMenu(null);},[selected]);
  const current={...settings,...draft},view=imageStyles(current);
  useEffect(()=>{const action=(event:Event)=>{const detail=(event as CustomEvent).detail;if(detail.editor!==editor||!selected)return;setDismissed(false);if(detail.action==='crop'){setCrop({...settings.crop});setMenu(null);}else setMenu(detail.action);};window.addEventListener('zipdrop:image-action',action);return()=>window.removeEventListener('zipdrop:image-action',action);},[editor,selected,settings.crop]);
  useEffect(()=>{if(!selected)return;const escape=(event:KeyboardEvent)=>{if(event.key!=="Escape"||(event.target as HTMLElement)?.closest?.('.zd-editor-dialog,.zd-link-popover,.zd-insert-picker'))return;event.preventDefault();event.stopPropagation();activeCleanup.current?.();setCrop(null);setMenu(null);setDismissed(true);};document.addEventListener("keydown",escape,true);return()=>document.removeEventListener("keydown",escape,true);},[selected]);
  const position=()=>{try{return getPos();}catch{return undefined;}};
  const bounds=(mode=current.wrap)=>{
    const canvas=root.current?.closest<HTMLElement>("#editor-canvas"),map=JSON.parse(canvas?.dataset.layoutMap||"[]"),pos=position()||0,page=map.find((p:{from:number;to:number})=>pos>=p.from&&pos<p.to)||map[0];
    let minX=0,minY=0;
    if(page&&(mode==="front"||mode==="behind")){
      const card=canvas?.querySelector<HTMLElement>(`[data-page-card="${page.index}"]`),parent=root.current?.closest("p,h1,h2,h3,h4,h5,h6");
      if(card&&parent){const scale=card.getBoundingClientRect().width/page.width;minX=page.margins.left-(parent.getBoundingClientRect().left-card.getBoundingClientRect().left)/scale;minY=page.margins.top-(parent.getBoundingClientRect().top-card.getBoundingClientRect().top)/scale;}
    }
    return {width:page?.usableWidth||editor.view.dom.clientWidth||600,height:page?.usableHeight||900,minX,minY};
  };
  const commit=(change:Record<string,unknown>)=>{
    const pos=position();if(pos===undefined||editor.isDestroyed)return;
    const initial={...imageSettings(node.attrs),...change},limit=bounds(initial.wrap);
    const next=fitImage(initial,limit.width-2,limit.height-4);
    const box=imageBox(next);next.offsetX=Math.max(limit.minX,Math.min(limit.minX+limit.width-box.width,Number(next.offsetX)||0));next.offsetY=Math.max(limit.minY,Math.min(limit.minY+limit.height-box.height,Number(next.offsetY)||0));
    editor.commands.command(({tr,dispatch})=>{if(dispatch){const parent=tr.doc.resolve(pos);if(change.alignment&&next.wrap==="inline"&&parent.depth)tr.setNodeMarkup(parent.before(),undefined,{...parent.parent.attrs,textAlign:next.alignment});tr.setNodeMarkup(pos,undefined,{...node.attrs,...change,...next});tr.setSelection(NodeSelection.create(tr.doc,pos));dispatch(closeHistory(tr));}return true;});
  };
  useEffect(()=>()=>activeCleanup.current?.(),[]);
  useEffect(()=>{
    if(!selected||dismissed||interacting)return;
    const align=()=>{
      const box=root.current?.getBoundingClientRect();if(!box)return;
      let imageTop=box.top,imageBottom=box.bottom;
      root.current?.closest(".tiptap")?.querySelectorAll<HTMLElement>('.zd-image-node').forEach(image=>{
        if(image===root.current)return;const other=image.getBoundingClientRect();
        if(other.left<box.right&&other.right>box.left&&other.top<imageBottom&&other.bottom>imageTop){imageTop=Math.min(imageTop,other.top);imageBottom=Math.max(imageBottom,other.bottom);}
      });
      const width=toolbarRef.current?.offsetWidth||424,height=toolbarRef.current?.offsetHeight||56;
      const editorBox=root.current?.closest("#editor-canvas")?.getBoundingClientRect();
      const floor=Math.max(8,editorBox?.top||0),bottom=Math.min(window.innerHeight-8,editorBox?.bottom||window.innerHeight)-8;
      const left=Math.max(8,editorBox?.left||0)+8,right=Math.min(window.innerWidth-8,editorBox?.right||window.innerWidth)-8;
      const desired=menu?(menu==="more"?250:menu==="wrap"?185:150):0;
      const belowSpace=bottom-imageBottom-14-height,aboveSpace=imageTop-44-height-floor;
      const above=belowSpace<desired&&aboveSpace>belowSpace;
      const top=above?imageTop-height-44:imageBottom+14;
      setToolbar({left:Math.max(left,Math.min(box.left+(box.width-width)/2,right-width)),top,above,space:Math.max(0,Math.min(280,above?top-floor-10:bottom-top-height-10)),maxWidth:Math.max(120,right-left)});
    };
    const outside=(event:PointerEvent)=>{const target=event.target as Node;if(!(target instanceof Element&&target.closest('#menubar,.zd-format-menu'))&&!root.current?.contains(target)&&!toolbarRef.current?.contains(target)&&!(target instanceof Element&&target.closest('.zd-image-crop-dialog'))){setDismissed(true);setMenu(null);}};
    align();const frame=requestAnimationFrame(align);window.addEventListener("scroll",align,true);window.addEventListener("resize",align);document.addEventListener("pointerdown",outside,true);
    return()=>{cancelAnimationFrame(frame);window.removeEventListener("scroll",align,true);window.removeEventListener("resize",align);document.removeEventListener("pointerdown",outside,true);};
  },[selected,dismissed,interacting,node.attrs,menu]);
  const drag=(event:ReactPointerEvent,kind:string)=>{
    event.preventDefault();event.stopPropagation();
    setInteracting(true);setMenu(null);
    const start={x:event.clientX,y:event.clientY},initial=imageSettings(node.attrs),rect=root.current!.getBoundingClientRect(),scale=rect.width/Math.max(1,Number(view.outer.width));let last:Partial<ImageSettings>={};
    activeCleanup.current?.();
    const move=(e:PointerEvent)=>{
      const dx=(e.clientX-start.x)/scale,dy=(e.clientY-start.y)/scale;
      if(kind==="rotate"){
        const centre={x:rect.left+rect.width/2,y:rect.top+rect.height/2};
        let angle=initial.rotation+(Math.atan2(e.clientY-centre.y,e.clientX-centre.x)-Math.atan2(start.y-centre.y,start.x-centre.x))*180/Math.PI;
        if(e.shiftKey)angle=Math.round(angle/15)*15;
        last={rotation:(angle%360+360)%360};
      }else if(kind==="move"){
        let x=initial.offsetX+dx,y=initial.offsetY+dy;const limit=bounds(),points=[limit.minX,limit.minX+(limit.width-initial.width)/2,limit.minX+limit.width-initial.width];let snap="";
        for(const point of points)if(Math.abs(x-point)<7){x=point;snap=point===0?"Left margin":point===points[1]?"Page centre":"Right margin";}
        y=Math.max(limit.minY,Math.min(limit.minY+limit.height-initial.height,y));last={offsetX:Math.max(limit.minX,Math.min(limit.minX+limit.width-initial.width,x)),offsetY:y};setGuide(snap);
      }else{
        let width=Math.max(16,initial.width+(kind.includes("e")?dx:kind.includes("w")?-dx:0)),height=Math.max(16,initial.height+(kind.includes("s")?dy:kind.includes("n")?-dy:0));
        if(initial.aspectLock){if(kind==="n"||kind==="s")width=height*initial.width/initial.height;else height=width*initial.height/initial.width;}
        const limit=bounds();if(Math.abs(width-limit.width)<7){width=limit.width;if(initial.aspectLock)height=width*initial.height/initial.width;setGuide("Page width");}else setGuide("");
        last=fitImage({...initial,width,height},limit.width-2,limit.height-4);
      }
      setDraft(last);
    };
    const cleanup=()=>{window.removeEventListener("pointermove",move);window.removeEventListener("pointerup",up);window.removeEventListener("pointercancel",cancel);activeCleanup.current=null;setInteracting(false);};
    const up=()=>{cleanup();if(Object.keys(last).length)commit(last);setDraft(null);setGuide("");};
    const cancel=()=>{cleanup();setDraft(null);setGuide("");};
    activeCleanup.current=cancel;window.addEventListener("pointermove",move);window.addEventListener("pointerup",up,{once:true});window.addEventListener("pointercancel",cancel,{once:true});
  };
  const cropDrag=(event:ReactPointerEvent,handle:string)=>{
    event.preventDefault();const start={x:event.clientX,y:event.clientY},initial=crop!,rect=cropArea.current!.getBoundingClientRect();
    const move=(e:PointerEvent)=>{const dx=(e.clientX-start.x)/rect.width,dy=(e.clientY-start.y)/rect.height;setCrop(()=>{
      const next={...initial};if(handle.includes("w"))next.l=Math.min(1-next.r-.03,Math.max(0,initial.l+dx));if(handle.includes("e"))next.r=Math.min(1-next.l-.03,Math.max(0,initial.r-dx));if(handle.includes("n"))next.t=Math.min(1-next.b-.03,Math.max(0,initial.t+dy));if(handle.includes("s"))next.b=Math.min(1-next.t-.03,Math.max(0,initial.b-dy));
      if(ratio!=="free"){const target=Number(ratio)*(settings.originalHeight||settings.height)/(settings.originalWidth||settings.width),wanted=(1-next.l-next.r)/target;if(wanted<=1-next.t)next.b=Math.max(0,1-next.t-wanted);}return next;
    });};
    const done=()=>{window.removeEventListener("pointermove",move);window.removeEventListener("pointerup",done);window.removeEventListener("pointercancel",done);activeCleanup.current=null;};
    activeCleanup.current=done;window.addEventListener("pointermove",move);window.addEventListener("pointerup",done,{once:true});window.addEventListener("pointercancel",done,{once:true});
  };
  const anchorDrag=(event:ReactPointerEvent)=>{
    if(event.button!==0||(event.target as HTMLElement).closest("button,input"))return;
    if(current.wrap==="front"||current.wrap==="behind"){setDismissed(false);const pos=position();if(pos!==undefined)editor.commands.setNodeSelection(pos);drag(event,"move");return;}
    event.preventDefault();const pos=position();if(pos===undefined)return;
    setDismissed(false);editor.commands.setNodeSelection(pos);const start={x:event.clientX,y:event.clientY};let target:number|undefined,moved=false;
    const move=(e:PointerEvent)=>{if(Math.hypot(e.clientX-start.x,e.clientY-start.y)<6)return;moved=true;setInteracting(true);setMenu(null);target=editor.view.posAtCoords({left:e.clientX,top:e.clientY})?.pos;setGuide("Drop to move image");};
    const cleanup=()=>{window.removeEventListener("pointermove",move);window.removeEventListener("pointerup",up);window.removeEventListener("pointercancel",cleanup);setGuide("");setInteracting(false);activeCleanup.current=null;};
    const up=()=>{cleanup();const from=position();if(!moved||target===undefined||from===undefined||target>=from&&target<=from+node.nodeSize)return;
      const image=editor.state.doc.nodeAt(from);if(!image||image.type.name!=="image")return;
      const tr=editor.state.tr.delete(from,from+image.nodeSize),to=tr.mapping.map(target);tr.insert(to,image);tr.setSelection(NodeSelection.create(tr.doc,to));editor.view.dispatch(closeHistory(tr));editor.view.focus();
    };
    activeCleanup.current?.();activeCleanup.current=cleanup;window.addEventListener("pointermove",move);window.addEventListener("pointerup",up,{once:true});window.addEventListener("pointercancel",cleanup,{once:true});
  };
  const replace=()=>{const input=document.createElement("input");input.type="file";input.accept=IMAGE_ACCEPT;input.onchange=async()=>{if(!input.files?.[0])return;try{const replacement=await readImage(input.files[0]);commit({...replacement,crop:{l:0,t:0,r:0,b:0},rotation:0});}catch(error){imageNotice(editor,error instanceof Error?error.message:"Unable to replace image.");}};input.click();};
  const arrange=(action:"forward"|"backward"|"front"|"back")=>{const pos=position();if(pos!==undefined)arrangeImage(editor,pos,action);setMenu(null);};
  const number=(label:string,key:"width"|"height"|"rotation"|"offsetX"|"offsetY"|"distance",min:number,max:number)=><label>{label}<input aria-label={label} type="number" min={min} max={max} step={key==="rotation"?1:0.1} key={String(node.attrs[key])} defaultValue={settings[key]} onKeyDown={e=>{if(e.key==="Enter")e.currentTarget.blur();}} onBlur={e=>{const v=Number(e.currentTarget.value);if(!Number.isFinite(v)||v<min||v>max){e.currentTarget.value=String(settings[key]);return;}const change:Record<string,unknown>={[key]:v};if(settings.aspectLock&&key==="width")change.height=v*settings.height/settings.width;if(settings.aspectLock&&key==="height")change.width=v*settings.width/settings.height;commit(change);}}/></label>;
  return <NodeViewWrapper as="span" ref={root} draggable data-editor-image="true" data-wrap={settings.wrap} data-drag-handle className={`zd-image-node ${selected?"is-selected":""}`} style={view.outer as CSSProperties} contentEditable={false} onPointerDown={anchorDrag} onDoubleClick={(event:React.MouseEvent)=>{if((event.target as HTMLElement).closest("button"))return;event.preventDefault();event.stopPropagation();setRatio("free");setCrop({...settings.crop});setMenu(null);}}>
    <span data-image-frame style={view.frame as CSSProperties}><img src={String(node.attrs.src)} alt={String(node.attrs.alt||"")} title={String(node.attrs.title||"")} draggable={false} style={view.picture as CSSProperties} onLoad={e=>{
      const image=e.currentTarget;
      const pos=position();if(pos===undefined)return;const fit=fitImage({...settings,originalWidth:image.naturalWidth,originalHeight:image.naturalHeight,originalRef:settings.originalRef||"image-"+crypto.randomUUID()},bounds().width-2,bounds().height-4);
      if(settings.originalWidth&&settings.originalHeight&&Math.abs(fit.width-settings.width)<.1&&Math.abs(fit.height-settings.height)<.1)return;
      const wasSelected=editor.state.selection.toJSON().type==="node"&&editor.state.selection.from===pos;
      const tr=editor.state.tr.setNodeMarkup(pos,undefined,{...node.attrs,...fit}).setMeta("addToHistory",false);
      // Replacing an image's attributes maps NodeSelection to a text cursor.
      // Loading dimensions must not dismiss the user's editing controls.
      if(wasSelected)tr.setSelection(NodeSelection.create(tr.doc,pos));
      editor.view.dispatch(tr);
    }}/></span>
    {selected&&handles.map(handle=><button key={handle} tabIndex={-1} data-image-control aria-label={`Resize image ${handle}`} className={`zd-image-handle ${handle}`} onPointerDown={e=>drag(e,handle)}/>)}
    {selected&&<button type="button" data-image-control className="zd-image-rotation-handle" aria-label="Rotate image handle" title="Drag to rotate · hold Shift to snap" onPointerDown={e=>drag(e,"rotate")}><RotateCw size={12}/></button>}
    {guide&&<span className="zd-image-guide" data-image-control>{guide}</span>}
    {selected&&!dismissed&&!interacting&&!crop&&createPortal(<div ref={toolbarRef} role="toolbar" aria-label="Image editing" className="zd-image-toolbar zd-image-toolbar-compact" data-placement={toolbar.above?"above":"below"} style={{left:toolbar.left,top:toolbar.top,maxWidth:toolbar.maxWidth,"--image-toolbar-width":`${toolbar.maxWidth}px`,"--image-popover-space":`${toolbar.space}px`} as CSSProperties} onMouseDown={e=>{if(!(e.target instanceof HTMLInputElement)&&!(e.target instanceof HTMLSelectElement))e.preventDefault();}}>
      <div className="zd-image-main-actions">
        <button title="Crop image · double-click image" aria-label="Crop image" onClick={()=>{setRatio("free");setCrop({...settings.crop});setMenu(null);}}><CropIcon size={17}/><span>Crop</span></button>
        <button title="Choose text wrapping" aria-label="Wrap text" aria-haspopup="dialog" aria-expanded={menu==="wrap"} onClick={()=>setMenu(menu==="wrap"?null:"wrap")}><WrapText size={17}/><span>Wrap Text <ChevronDown size={10}/></span></button>
        <button title="Rotate image" aria-label="Rotate image" aria-haspopup="dialog" aria-expanded={menu==="rotate"} onClick={()=>setMenu(menu==="rotate"?null:"rotate")}><RotateCw size={17}/><span>Rotate <ChevronDown size={10}/></span></button>
        <button title="Flip image" aria-label="Flip image" aria-haspopup="dialog" aria-expanded={menu==="flip"} onClick={()=>setMenu(menu==="flip"?null:"flip")}><FlipHorizontal size={17}/><span>Flip <ChevronDown size={10}/></span></button>
        <button title="Arrange overlapping images" aria-label="Arrange image" aria-haspopup="dialog" aria-expanded={menu==="arrange"} onClick={()=>setMenu(menu==="arrange"?null:"arrange")}><Layers size={17}/><span>Arrange <ChevronDown size={10}/></span></button>
        <button title="Replace image" aria-label="Replace image" onClick={replace}><Replace size={17}/><span>Replace</span></button>
        <button title="Size, positioning and more options" aria-label="More Options" aria-haspopup="dialog" aria-expanded={menu==="more"} onClick={()=>setMenu(menu==="more"?null:"more")}><MoreHorizontal size={17}/><span>More</span></button>
        <button className="zd-image-delete" title="Delete image" aria-label="Delete image" onClick={deleteNode}><Trash2 size={17}/><span>Delete</span></button>
      </div>
      {menu&&<div role="dialog" aria-label={menu==="more"?"Image options":menu==="wrap"?"Text wrapping":menu==="arrange"?"Arrange images":menu==="rotate"?"Image rotation options":"Image flip options"} className={`zd-image-popover ${menu==="more"?"advanced":""}`}>
        {menu==="arrange"&&([['forward','Bring Forward'],['front','Bring to Front'],['backward','Send Backward'],['back','Send to Back']] as const).map(([action,label])=><button key={action} className="zd-image-menu-option" title={label} aria-label={label} onClick={()=>arrange(action)}><Layers size={16}/><span>{label}</span></button>)}
        {menu==="wrap"&&wrapOptions.map(([mode,label],i)=>{const Icon=[AlignLeft,WrapText,AlignCenter,Layers,Copy][i];return <button className="zd-image-menu-option" key={mode} title={label} aria-label={`Wrap: ${label}`} aria-pressed={settings.wrap===mode} onClick={()=>{commit({wrap:mode});setMenu(null);}}><Icon size={16}/><span>{label}</span>{settings.wrap===mode&&<Check size={14}/>}</button>;})}
        {menu==="rotate"&&<><button className="zd-image-menu-option" title="Rotate clockwise 90°" aria-label="Rotate image 90 degrees" onClick={()=>{commit({rotation:settings.rotation+90});setMenu(null);}}><RotateCw size={16}/>90° clockwise</button><button className="zd-image-menu-option" title="Rotate counterclockwise 90°" aria-label="Rotate image counterclockwise" onClick={()=>{commit({rotation:settings.rotation-90});setMenu(null);}}><RotateCcw size={16}/>90° counterclockwise</button></>}
        {menu==="flip"&&<><button className="zd-image-menu-option" title="Flip horizontally" aria-label="Flip image horizontally" onClick={()=>{commit({flipX:!settings.flipX});setMenu(null);}}><FlipHorizontal size={16}/>Flip horizontally</button><button className="zd-image-menu-option" title="Flip vertically" aria-label="Flip image vertically" onClick={()=>{commit({flipY:!settings.flipY});setMenu(null);}}><FlipVertical size={16}/>Flip vertically</button></>}
        {menu==="more"&&<><strong>Image options</strong><div className="zd-image-toolbar-row">{number("Image width","width",16,5000)}{number("Image height","height",16,5000)}<button title="Lock aspect ratio" aria-label="Lock image aspect ratio" aria-pressed={settings.aspectLock} onClick={()=>commit({aspectLock:!settings.aspectLock})}><LockKeyhole size={14}/></button></div><div className="zd-image-toolbar-row">{number("Image rotation","rotation",0,359)}{number("Distance from text","distance",0,96)}</div><div className="zd-image-toolbar-row">{number("Horizontal position","offsetX",0,5000)}{number("Vertical position","offsetY",0,5000)}</div>
          <div className="zd-image-toolbar-row">{(["left","center","right"] as const).map((alignment,i)=>{const Icon=[AlignLeft,AlignCenter,AlignRight][i];return <button key={alignment} title={`Align ${alignment}`} aria-label={`Align image ${alignment}`} aria-pressed={settings.alignment===alignment} onClick={()=>{const limit=bounds();commit({alignment,offsetX:limit.minX+(alignment==="center"?(limit.width-settings.width)/2:alignment==="right"?limit.width-settings.width:0)});}}><Icon size={15}/></button>;})}{(settings.wrap==="front"||settings.wrap==="behind")&&<button title="Drag to position" aria-label="Move anchored image" onPointerDown={e=>drag(e,"move")}><Move size={15}/></button>}</div>
          <label>Alt text<input aria-label="Image alt text" key={String(node.attrs.alt)} defaultValue={String(node.attrs.alt||"")} onBlur={e=>commit({alt:e.target.value.slice(0,1000)})}/></label><label>Title<input aria-label="Image title" key={String(node.attrs.title)} defaultValue={String(node.attrs.title||"")} onBlur={e=>commit({title:e.target.value.slice(0,1000)})}/></label><button className="zd-image-menu-option" title="Duplicate image" aria-label="Duplicate image" onClick={()=>{const pos=position();if(pos!==undefined)editor.chain().insertContentAt(pos+node.nodeSize,{type:"image",attrs:{...node.attrs,imageId:null,offsetX:settings.offsetX+12,offsetY:settings.offsetY+12}}).run();setMenu(null);}}><Copy size={15}/>Duplicate image</button><small>Drag the image to move its anchor. Tight/through imports preview inline.</small>
        </>}
      </div>}
    </div>,document.body)}
    {crop&&createPortal(<div className="zd-image-modal-backdrop"><div role="dialog" aria-modal="true" aria-label="Crop image" className="zd-image-crop-dialog"><h3>Crop image</h3><p>Original image data is preserved.</p><div ref={cropArea} className="zd-crop-area" style={{aspectRatio:`${settings.originalWidth||settings.width} / ${settings.originalHeight||settings.height}`}}><img alt="Crop preview" src={String(node.attrs.src)}/><div className="zd-crop-selection" style={{left:`${crop.l*100}%`,top:`${crop.t*100}%`,right:`${crop.r*100}%`,bottom:`${crop.b*100}%`}}>{handles.map(handle=><button key={handle} aria-label={`Crop ${handle}`} className={`zd-image-handle ${handle}`} onPointerDown={e=>cropDrag(e,handle)}/>)}</div></div><label>Crop aspect ratio<select aria-label="Crop aspect ratio" value={ratio} onChange={e=>{const value=e.target.value;setRatio(value);if(value==="free")return;const ratio=Number(value)*(settings.originalHeight||settings.height)/(settings.originalWidth||settings.width);const width=Math.min(1,ratio),height=Math.min(1,1/ratio);setCrop({l:(1-width)/2,r:(1-width)/2,t:(1-height)/2,b:(1-height)/2});}}><option value="free">Free</option><option value="1">1:1</option><option value={4/3}>4:3</option><option value={16/9}>16:9</option></select></label><div className="zd-image-toolbar-row"><button onClick={()=>setCrop(null)}>Cancel crop</button><button className="zd-image-apply" onClick={()=>{commit({crop,width:settings.width*(1-crop.l-crop.r)/(1-settings.crop.l-settings.crop.r),height:settings.height*(1-crop.t-crop.b)/(1-settings.crop.t-settings.crop.b)});setCrop(null);}}>Apply crop</button></div></div></div>,document.body)}
  </NodeViewWrapper>;
}
