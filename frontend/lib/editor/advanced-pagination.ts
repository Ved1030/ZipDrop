import { DOMSerializer, type Node as ModelNode } from '@tiptap/pm/model';
import type { Editor } from '@tiptap/react';
import type { MeasuredPage, PageMargins } from './paginated-types';
import type { PaginationSpace } from './measured-pagination';
import { sectionsFor } from './document-layout';

const unit = (n: number) => Math.round(n * 64) / 64;
const serializedNodes = new WeakMap<ModelNode,string>();
interface Line { from: number; to: number; y: number; bottom: number; height: number }
interface Config { width: number; height: number; margins: PageMargins; scale: number; gap: number; noteReserves?:Record<number,number> }

/** Measure an unpaginated copy, without touching the live selection or document. */
function paragraphLines(element: HTMLElement, position: number, root: HTMLElement): { lines: Line[]; height: number; leading: number } | null {
  if (element.querySelector('img,video,svg,input')) return null;
  const holder = document.createElement('div');
  holder.className = 'zd-tiptap-document zd-stage01b-measure';
  holder.style.cssText = `position:fixed;left:-100000px;top:0;visibility:hidden;pointer-events:none;width:${root.clientWidth}px;min-height:0;display:flex;flex-direction:column;`;
  const copy = element.cloneNode(true) as HTMLElement;
  copy.querySelectorAll('.zd-pagination-spacer,.ProseMirror-separator').forEach(el => el.remove());
  holder.append(copy);document.body.append(holder);
  try {
    const pieces: Line[] = [];
    const walker = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
    let current: globalThis.Node | null, offset = position + 1;
    while ((current = walker.nextNode())) {
      if (current.nodeType === Node.ELEMENT_NODE && (current as HTMLElement).tagName === 'BR') {
        const r = (current as HTMLElement).getBoundingClientRect();
        if (r.height) pieces.push({from:offset,to:offset+1,y:r.top,bottom:r.bottom,height:0});
        offset++;continue;
      }
      if (current.nodeType !== Node.TEXT_NODE) continue;
      const text = current as Text, range = document.createRange();
      const rectAt = (index: number) => { range.setStart(text,index);range.setEnd(text,index+1);return range.getBoundingClientRect(); };
      let start = 0;
      while (start < text.length) {
        const first = rectAt(start);
        let low = start, high = text.length-1;
        while (low < high) {
          const mid = Math.ceil((low+high)/2);
          if (Math.abs(rectAt(mid).top-first.top) < 1) low=mid; else high=mid-1;
        }
        pieces.push({from:offset+start,to:offset+low+1,y:first.top,bottom:first.bottom,height:0});start=low+1;
      }
      offset += text.length;
    }
    const lines: Line[] = [];
    for (const piece of pieces) {
      const last = lines[lines.length-1];
      if (last && Math.min(last.bottom,piece.bottom)-Math.max(last.y,piece.y)>1) {
        last.to=piece.to;last.y=Math.min(last.y,piece.y);last.bottom=Math.max(last.bottom,piece.bottom);
      } else lines.push({...piece});
    }
    const box=copy.getBoundingClientRect(),height = unit(box.height);
    if (!lines.length) return null;
    const origin = lines[0].y;
    lines.forEach((line,i)=>{line.y=unit(line.y-origin);line.height=unit((i+1<lines.length ? lines[i+1].y-origin : height)-line.y);});
    if (lines.some(line=>line.height<=0)) return null;
    return {lines,height,leading:unit(origin-box.top)};
  } finally { holder.remove(); }
}

export function advancedLayout(editor: Editor, config: Config) {
  let {width,height,margins}=config;const {gap}=config;
  let usable=Math.max(40,height-margins.top-margins.bottom),sectionIndex=0;
  const sections=sectionsFor(editor);
  if(sections[0]){width=sections[0].width;height=sections[0].height;margins=sections[0].margins;usable=Math.max(40,height-margins.top-margins.bottom);}
  const serializer=DOMSerializer.fromSchema(editor.schema);
  const htmlFor=(node:ModelNode)=>{const cached=serializedNodes.get(node);if(cached!==undefined)return cached;const host=document.createElement('div');host.append(serializer.serializeNode(node));const html=host.innerHTML;serializedNodes.set(node,html);return html;};
  const pages:MeasuredPage[]=[],spaces:PaginationSpace[]=[];
  let used=0,top=0,from=0,to=0,html='',pending=false;
  const pageUsable=()=>Math.max(40,height-margins.top-margins.bottom-(config.noteReserves?.[pages.length]||0));
  usable=pageUsable();
  let fragments:NonNullable<MeasuredPage['fragments']>=[],warnings:string[]=[];
  const finish=()=>{
    pages.push({index:pages.length,number:pages.length+1,sectionIndex,top,width,height:Math.max(height,used+margins.top+margins.bottom),margins:{...margins},contentHeight:used,usableWidth:width-margins.left-margins.right,usableHeight:usable,from,to,html,oversized:used>usable+.5,fragments,warnings});
    top+=pages[pages.length-1].height+gap;used=0;html='';fragments=[];warnings=[];usable=pageUsable();
  };
  const next=(pos:number,kind?:PaginationSpace['kind'],columns?:number)=>{
    if(!fragments.length)return;
    spaces.push({pos,height:unit(Math.max(0,usable-used)+(config.noteReserves?.[pages.length]||0)+margins.bottom+gap+margins.top),kind,columns});
    to=pos;finish();from=pos;
    spaces[spaces.length-1].targetTop=top+margins.top;
  };
  const add=(fragmentHtml:string,start:number,end:number,block:number,kind:string,h:number)=>{
    if(!fragments.length)from=start;
    const previous=fragments[fragments.length-1];
    if(kind.startsWith('table-')&&previous?.kind.startsWith('table-')&&previous.block===block&&html.endsWith('</table>')){
      const holder=document.createElement('div');holder.innerHTML=fragmentHtml;
      const rows=holder.querySelector('tbody')?.innerHTML,at=html.lastIndexOf('</tbody>');
      if(rows&&at>=0)html=html.slice(0,at)+rows+html.slice(at);else html+=fragmentHtml;
    }else html+=fragmentHtml;
    to=end;used=unit(used+h);fragments.push({from:start,to:end,kind,block});
  };
  const shadow=document.createElement('div');shadow.className='zd-measured-flow';
  shadow.style.cssText=`position:fixed;left:-100000px;top:0;width:${editor.view.dom.clientWidth}px;visibility:hidden;pointer-events:none;`;
  shadow.style.setProperty('--stage01a-content-height',getComputedStyle(editor.view.dom).getPropertyValue('--stage01a-content-height'));
  const clean=editor.view.dom.cloneNode(true) as HTMLElement;
  clean.contentEditable='false';clean.style.minHeight='0';clean.style.width=`${editor.view.dom.clientWidth}px`;
  clean.querySelectorAll('.zd-pagination-spacer,.ProseMirror-gapcursor,.column-resize-handle,.ProseMirror-separator,[data-image-control]').forEach(el=>el.remove());
  shadow.append(clean);document.body.append(shadow);
  const blocks=Array.from(clean.children) as HTMLElement[];
  let previousBottom=clean.getBoundingClientRect().top,previousMargin=0;
  try { editor.state.doc.forEach((node,pos,index)=>{
    const el=blocks[index];
    if(!el?.getBoundingClientRect)return;
    if(node.type.name==='manualPageBreak'||node.type.name==='sectionBreak'){pending=true;to=pos+node.nodeSize;return;}
    const nextSection=Number(node.attrs.sectionIndex)||0;
    if(sections.length>1&&nextSection!==sectionIndex&&sections[nextSection]){
      const section=sections[nextSection];
      const continuous=section.breakType==='continuous'&&Math.abs(section.width-width)<.5&&Math.abs(section.height-height)<.5&&Object.keys(margins).every(k=>Math.abs(margins[k as keyof PageMargins]-section.margins[k as keyof PageMargins])<.5)&&section.columns===1;
      if(fragments.length&&!continuous){spaces.push({pos,height:unit(Math.max(0,usable-used)+margins.bottom+gap+section.margins.top)});to=pos;finish();from=pos;spaces[spaces.length-1].targetTop=top+section.margins.top;}
      width=section.width;height=section.height;margins=section.margins;usable=pageUsable();sectionIndex=nextSection;pending=false;
      if(section.breakType==='continuous'&&!continuous)warnings.push('Continuous section geometry differs; preview starts a new page.');
      if((section.breakType==='oddPage'&&(pages.length+1)%2===0)||(section.breakType==='evenPage'&&(pages.length+1)%2===1))finish();
    }
    if(pending){next(pos);pending=false;}
    if(node.attrs.pageBreakBefore && used>0)next(pos);
    const css=getComputedStyle(el),rect=el.getBoundingClientRect();
    let mt=unit(rect.top-previousBottom)-previousMargin;
    let mb=unit(parseFloat(css.marginBottom)||0);
    const natural=unit(rect.height);
    previousBottom=rect.bottom;previousMargin=mb;
    if(used>0&&node.attrs.keepLines&&natural+mt+mb<=usable&&used+natural+mt+mb>usable)next(pos);
    if(used>0&&node.attrs.keepNext&&blocks[index+1]){
      const following=blocks[index+1].getBoundingClientRect().height,needed=natural+mt+mb+following;
      if(needed<=usable&&used+needed>usable)next(pos);
    }
    if((node.type.name==='paragraph'||node.type.name==='heading') && natural+mt+mb+used>usable+.5){
      const measured=paragraphLines(el,pos,clean);
      if(measured && measured.lines.length>1){
        const lines=measured.lines;let index=0;
        while(index<lines.length){
          let end=index,sum=0;const room=usable-used-(index===0?mt:0);
          while(end<lines.length && sum+lines[end].height+(end===lines.length-1?mb:0)<=room+.5){sum+=lines[end].height;end++;}
          // Basic two-line widow/orphan control, only when the page can hold it.
          if(node.attrs.widowControl!==false && index===0 && end-index<2 && used>0){next(pos);continue;}
          if(node.attrs.widowControl!==false && lines.length-end===1 && end-index>2){end--;sum-=lines[end].height;}
          if(end===index){
            if(used>0){next(index?lines[index].from:pos,index?'inline':undefined);continue;}
            end=index+1;sum=lines[index].height;
            if(sum>usable)warnings.push('Single rendered line exceeds the configured content height.');
          }
          const startPos=index?lines[index].from:pos;
          const endPos=end<lines.length?lines[end].from:pos+node.nodeSize;
          const startOffset=index?lines[index].from-pos-1:0;
          const endOffset=end<lines.length?lines[end].from-pos-1:node.content.size;
          const part=node.cut(startOffset,endOffset);
          const preview=document.createElement('div');preview.innerHTML=htmlFor(part);
          const paragraph=preview.firstElementChild as HTMLElement;
          if(index>0)paragraph.style.marginTop='0';
          if(end<lines.length)paragraph.style.marginBottom='0';
          add(preview.innerHTML,startPos,endPos,pos,'paragraph',sum+(index===0?mt:0)+(end===lines.length?mb:0));
          index=end;if(index<lines.length){next(lines[index].from,'inline');const space=spaces[spaces.length-1];space.targetGlyph=true;space.glyphEnd=lines[index].to;space.targetTop=top+margins.top+Math.max(0,measured.leading);}
        }
        return;
      }
    }
    if(node.type.name==='table' && natural+mt+mb+used>usable+.5){
      const rowEls=Array.from(el.querySelectorAll<HTMLTableRowElement>('tr')).filter(row=>!row.closest('.zd-pagination-spacer')&&!row.parentElement?.closest('td,th'));
      const rows:Array<{node:ModelNode;pos:number;height:number;index:number}>=[];
      const forbidden=new Set<number>();let columns=0;
      node.forEach((row,offset,index)=>{
        let cols=0;row.forEach(cell=>{cols+=Number(cell.attrs.colspan)||1;for(let r=index+1;r<index+(Number(cell.attrs.rowspan)||1);r++)forbidden.add(r);});columns=Math.max(columns,cols);
        if(rowEls[index])rows.push({node:row,pos:pos+1+offset,height:unit(rowEls[index].getBoundingClientRect().height),index});
      });
      if(rows.length===node.childCount){
        mt+=unit(rowEls[0].getBoundingClientRect().top-rect.top);
        mb+=unit(rect.bottom-rowEls[rowEls.length-1].getBoundingClientRect().bottom);
        let headerCount=0;
        while(headerCount<rows.length){let all=true;rows[headerCount].node.forEach(cell=>{if(cell.type.name!=='tableHeader')all=false;});if(!all)break;headerCount++;}
        const headerHeight=rows.slice(0,headerCount).reduce((sum,row)=>sum+row.height,0);
        let headerHtml='';
        if(headerCount&&headerCount<rows.length&&!forbidden.has(headerCount)&&headerHeight<usable/3){
          const originalTable=el.matches('table')?el:el.querySelector('table');
          if(originalTable){
            const copy=originalTable.cloneNode(true) as HTMLTableElement;
            copy.querySelectorAll(':scope > tbody > tr,:scope > tr').forEach((row,index)=>{if(index>=headerCount)row.remove();});
            copy.querySelectorAll('.zd-pagination-spacer').forEach(row=>row.remove());
            const originalCols=Array.from(originalTable.querySelectorAll('colgroup > col'));
            copy.querySelectorAll<HTMLElement>('colgroup > col').forEach((col,index)=>{if(originalCols[index])col.style.width=`${originalCols[index].getBoundingClientRect().width}px`;});
            copy.style.cssText+=';width:100%;table-layout:fixed;margin:0;';copy.setAttribute('data-repeated-header','true');headerHtml=copy.outerHTML;
            copy.querySelectorAll(':scope > tbody > tr,:scope > tr').forEach(row=>row.setAttribute('data-repeated-header-row','true'));headerHtml=copy.outerHTML;
          }
        }
        let cursor=0,first=true;
        while(cursor<rows.length){
          let end=cursor+1;
          while(end<rows.length&&forbidden.has(end))end++;
          const group=rows.slice(cursor,end),groupHeight=group.reduce((sum,r)=>sum+r.height,0);
          // A single unmerged cell with one text paragraph has one synchronized
          // flow. General multi-cell rows do not, and remain an explicit fallback.
          const single=group.length===1&&!group[0].node.attrs.preventSplit&&groupHeight>usable&&group[0].node.childCount===1?group[0].node.firstChild:null;
          const paragraph=single&&Number(single.attrs.rowspan||1)===1&&single.childCount===1&&single.firstChild?.type.name==='paragraph'?single.firstChild:null;
          const paragraphEl=paragraph?rowEls[cursor].querySelector<HTMLElement>('td > p,th > p'):null;
          const paragraphPos=group[0].pos+2;
          const cellLines=paragraphEl?paragraphLines(paragraphEl,paragraphPos,paragraphEl):null;
          if(paragraph&&paragraphEl&&cellLines&&cellLines.lines.length>1){
            const rowRect=rowEls[cursor].getBoundingClientRect(),pRect=paragraphEl.getBoundingClientRect();
            const prefix=unit(pRect.top-rowRect.top)+(first?mt:0),suffix=unit(rowRect.bottom-pRect.bottom)+(end===rows.length?mb:0);
            const lines=cellLines.lines;let line=0;
            while(line<lines.length){
              let stop=line,sum=0;const room=usable-used-(line===0?prefix:0);
              while(stop<lines.length&&sum+lines[stop].height+(stop===lines.length-1?suffix:0)<=room+.5){sum+=lines[stop].height;stop++;}
              if(stop-line<2&&used>0){next(line?lines[line].from:first?pos:group[0].pos,line?'inline':first?undefined:'row',columns);if(!line&&headerHtml){const space=spaces[spaces.length-1];space.headerHtml=headerHtml;space.height+=headerHeight;space.targetTop=(space.targetTop||0)+headerHeight;used+=headerHeight;html+=headerHtml;fragments.push({from:group[0].pos,to:group[0].pos,kind:'table-row',block:pos});}continue;}
              if(lines.length-stop===1&&stop-line>2){stop--;sum-=lines[stop].height;}
              if(stop===line){stop++;sum=lines[line].height;}
              const part=paragraph.cut(line?lines[line].from-paragraphPos-1:0,stop<lines.length?lines[stop].from-paragraphPos-1:paragraph.content.size);
              const cell=single!.type.create(single!.attrs,part),row=group[0].node.type.create(group[0].node.attrs,cell),table=node.type.create(node.attrs,row);
              const holder=document.createElement('div');holder.innerHTML=htmlFor(table);
              const td=holder.querySelector<HTMLElement>('td,th')!;
              if(line)td.style.paddingTop='0';if(stop<lines.length)td.style.paddingBottom='0';
              const previewParagraph=td.querySelector('p')!;if(line)previewParagraph.style.marginTop='0';if(stop<lines.length)previewParagraph.style.marginBottom='0';
              add(holder.innerHTML,line?lines[line].from:first?pos:group[0].pos,stop<lines.length?lines[stop].from:end===rows.length?pos+node.nodeSize:rows[end].pos,pos,'table-cell-line',sum+(line===0?prefix:0)+(stop===lines.length?suffix:0));
              line=stop;if(line<lines.length){next(lines[line].from,'inline');const space=spaces[spaces.length-1];space.targetGlyph=true;space.glyphEnd=lines[line].to;space.targetTop=top+margins.top+Math.max(0,cellLines.leading);}
            }
            first=false;cursor=end;continue;
          }
          if(used+groupHeight+(first?mt:0)+mb>usable+.5&&used>0){
            next(first?pos:rows[cursor].pos,first?undefined:'row',columns);
            if(!first&&headerHtml){const last=spaces[spaces.length-1];last.height+=headerHeight;last.headerHtml=headerHtml;last.targetTop=(last.targetTop||0)+headerHeight;used+=headerHeight;html+=headerHtml;fragments.push({from:rows[cursor].pos,to:rows[cursor].pos,kind:'table-row',block:pos});}
          }
          if(groupHeight>usable)warnings.push('Oversized table row/rowspan group requires synchronized cell fragmentation.');
          const part=node.copy(node.content.cut(group[0].pos-pos-1,group[group.length-1].pos-pos-1+group[group.length-1].node.nodeSize));
          // Adjacent row fragments are separate preview tables only; the editable table stays one model node.
          add(htmlFor(part),first?pos:group[0].pos,end===rows.length?pos+node.nodeSize:rows[end].pos,pos,'table-row',groupHeight+(first?mt:0)+(end===rows.length?mb:0));
          first=false;cursor=end;
        }
        return;
      }
    }
    if(used+natural+mt+mb>usable+.5&&used>0)next(pos);
    if(natural+mt+mb>usable)warnings.push('Atomic block exceeds page height; retained without clipping.');
    add(htmlFor(node),pos,pos+node.nodeSize,pos,'block',natural+mt+mb);
  });
  finish();return {pages,spaces};
  } finally { shadow.remove(); }
}
