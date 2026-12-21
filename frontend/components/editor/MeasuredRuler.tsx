"use client";
import { useEffect, useRef, useState } from 'react';

/** Tracks the actual page rectangle, including zoom, sidebars and horizontal pan. */
export default function MeasuredRuler() {
  const ruler=useRef<HTMLDivElement>(null);
  const [metrics,setMetrics]=useState({left:0,width:0,scale:1,start:0,end:0});
  useEffect(()=>{
    let frame=0,disposed=false,canvas:HTMLElement|null=null;
    let observer:MutationObserver|undefined,resize:ResizeObserver|undefined;
    const measure=()=>{
      frame=0;if(disposed)return;
      if(!ruler.current||!canvas)return;
      const presentation=canvas.dataset.viewMode&&canvas.dataset.viewMode!=='single';
      const pages=JSON.parse((presentation?canvas.dataset.viewLayoutMap:canvas.dataset.layoutMap)||'[]');
      const zoom=Number(canvas.dataset.viewScale)||Number(canvas.dataset.zoom||100)/100;
      const page=pages.filter((p:{top:number})=>p.top<=canvas!.scrollTop/zoom+100).at(-1)||pages[0];if(!page)return;
      const card=document.querySelector<HTMLElement>(presentation?`[data-view-page="${page.index}"]`:`[data-page-card="${page.index}"]`);if(!card)return;
      const rect=card.getBoundingClientRect(),bounds=ruler.current.getBoundingClientRect(),scale=rect.width/page.width;
      setMetrics({left:rect.left-bounds.left,width:rect.width,scale,start:page.margins.left*scale,end:page.margins.right*scale});
    };
    const schedule=()=>{if(!frame)frame=requestAnimationFrame(measure);};
    const connect=()=>{
      if(disposed)return;
      canvas=document.querySelector('#editor-canvas');
      if(!canvas){frame=requestAnimationFrame(connect);return;}
      frame=0;canvas.addEventListener('scroll',schedule,{passive:true});
      observer=new MutationObserver(schedule);observer.observe(canvas,{attributes:true,attributeFilter:['data-layout-map','data-view-layout-map','data-view-mode','data-view-scale']});
      resize=new ResizeObserver(schedule);resize.observe(canvas);window.addEventListener('resize',schedule);schedule();
    };
    connect();return()=>{disposed=true;cancelAnimationFrame(frame);canvas?.removeEventListener('scroll',schedule);observer?.disconnect();resize?.disconnect();window.removeEventListener('resize',schedule);};
  },[]);
  return <div id="ruler" ref={ruler} aria-label="Document ruler in centimetres" style={{height:24,position:'relative',overflow:'hidden',flexShrink:0,background:'var(--editor-workspace)',borderBottom:'1px solid var(--border)'}}>
    <div data-ruler-page style={{position:'absolute',left:metrics.left,width:metrics.width,height:24,borderLeft:'1px solid var(--border)',borderRight:'1px solid var(--border)'}}>
      <div style={{position:'absolute',left:0,width:metrics.start,height:24,background:'rgba(var(--text-primary-rgb),.06)'}}/>
      <div style={{position:'absolute',right:0,width:metrics.end,height:24,background:'rgba(var(--text-primary-rgb),.06)'}}/>
      {Array.from({length:Math.ceil(metrics.width/(37.795*metrics.scale))},(_,i)=><span key={i} style={{position:'absolute',left:i*37.795*metrics.scale,fontSize:10,color:'var(--text-muted)',height:8,borderLeft:'1px solid var(--border)',top:8,paddingLeft:3}}>{i}</span>)}
    </div>
  </div>;
}
