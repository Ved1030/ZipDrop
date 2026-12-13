import type {Editor} from '@tiptap/core';
import {Extension} from '@tiptap/core';
import {CellSelection,TableMap,addRowAfter,addRowBefore,addColumnAfter,addColumnBefore} from '@tiptap/pm/tables';
import {Plugin,TextSelection, type EditorState, type Transaction} from '@tiptap/pm/state';
import type {Node as ModelNode} from '@tiptap/pm/model';
const allowedCellMarks=new Set(['bold','italic','underline','strike','textStyle','highlight','subscript','superscript']);
export function tableContext(state:EditorState){const $p=state.selection.$from;for(let d=$p.depth;d>0;d--)if($p.node(d).type.name==='table')return {node:$p.node(d),pos:$p.before(d),map:TableMap.get($p.node(d))};return null;}
export function selectTablePart(editor:Editor,kind:'cell'|'row'|'column'|'table',position?:number){
 const doc=editor.state.doc;let $p=doc.resolve(position??editor.state.selection.from),cell:number|undefined;
 for(let d=$p.depth;d>0;d--)if(['tableCell','tableHeader'].includes($p.node(d).type.name)){cell=$p.before(d);break;}
 if(cell===undefined){const node=doc.nodeAt($p.pos);if(node&&['tableCell','tableHeader'].includes(node.type.name))cell=$p.pos;}
 if(cell===undefined)return false;$p=doc.resolve(cell);
 let selection:CellSelection;
 if(kind==='row')selection=CellSelection.rowSelection($p,$p);else if(kind==='column')selection=CellSelection.colSelection($p,$p);else if(kind==='table'){let depth=$p.depth;while(depth&&$p.node(depth).type.name!=='table')depth--;if(!depth)return false;const table=$p.node(depth),base=$p.start(depth),map=TableMap.get(table);selection=CellSelection.create(doc,base+map.map[0],base+map.map[map.map.length-1]);}else selection=CellSelection.create(doc,cell);
 editor.view.dispatch(editor.state.tr.setSelection(selection));editor.view.focus();return true;
}
export function setSelectedCellStyle(editor:Editor,change:Record<string,unknown>){const selection=editor.state.selection;if(selection instanceof CellSelection){let tr=editor.state.tr;selection.forEachCell((node,pos)=>{tr=tr.setNodeMarkup(pos,undefined,{...node.attrs,ooxml:{...node.attrs.ooxml,...change}});});editor.view.dispatch(tr);return true;}const type=editor.isActive('tableHeader')?'tableHeader':'tableCell';return editor.commands.updateAttributes(type,{ooxml:{...editor.getAttributes(type).ooxml,...change}});}
function inheritedInsert(state:EditorState,dispatch:((tr:Transaction)=>void)|undefined,name:'addRowAfter'|'addRowBefore'|'addColumnAfter'|'addColumnBefore'){
 const ctx=tableContext(state);if(!ctx)return false;const selected=state.selection instanceof CellSelection?state.selection.$anchorCell:state.selection.$from;
 let cellPos=selected.pos;for(let d=selected.depth;d>0;d--)if(['tableCell','tableHeader'].includes(selected.node(d).type.name)){cellPos=selected.before(d);break;}
 const rect=ctx.map.findCell(cellPos-ctx.pos-1),row=name.startsWith('addRow'),index=row?(name==='addRowAfter'?rect.bottom:rect.top):(name==='addColumnAfter'?rect.right:rect.left);
 let tr:Transaction|undefined;const command={addRowAfter,addRowBefore,addColumnAfter,addColumnBefore}[name];if(!dispatch)return command(state);if(!command(state,next=>{tr=next;})||!tr)return false;
 const nextTable=tr.doc.nodeAt(ctx.pos)!;const map=TableMap.get(nextTable),base=ctx.pos+1,seen=new Set<number>();
 const inherit=(initial:ModelNode,source:ModelNode,pos:number)=>{
   let node=initial;if(node.childCount===1&&node.firstChild?.type.name==='manualPageBreak'){tr=tr!.replaceWith(pos+1,pos+node.nodeSize-1,state.schema.nodes.paragraph.create());node=tr.doc.nodeAt(pos)!;}
   const attrs:Record<string,unknown>={...node.attrs,...source.attrs,colspan:node.attrs.colspan,rowspan:node.attrs.rowspan,originId:null};
   attrs.colwidth=Array.isArray(source.attrs.colwidth)?Array.from({length:Number(node.attrs.colspan)||1},(_,i)=>source.attrs.colwidth[Math.min(i,source.attrs.colwidth.length-1)]||0):null;
   tr=tr!.setNodeMarkup(pos,undefined,attrs);
   if(node.firstChild?.isTextblock&&node.firstChild.content.size===0&&source.firstChild?.isTextblock){const p=source.firstChild,marks=p.firstChild?.marks.filter(m=>!['ooxmlRun','link','comment','trackChange'].includes(m.type.name)).map(m=>m.toJSON())||p.attrs.cellTextStyle||[];tr=tr!.setNodeMarkup(pos+1,undefined,{...p.attrs,originId:null,imageAnchorId:null,cellTextStyle:marks});}
 };
 const targets:Array<{offset:number;r:number;c:number}>=[];for(let r=0;r<map.height;r++)for(let c=0;c<map.width;c++)if(row?r===index:c===index){const offset=map.map[r*map.width+c];if(!seen.has(offset)){seen.add(offset);targets.push({offset,r,c});}}
 for(const {offset,r,c}of targets.sort((a,b)=>b.offset-a.offset)){const oldR=row?Math.max(0,Math.min(ctx.map.height-1,index-1)):Math.min(r,ctx.map.height-1),oldC=row?Math.min(c,ctx.map.width-1):Math.max(0,Math.min(ctx.map.width-1,index-1));const source=ctx.node.nodeAt(ctx.map.map[oldR*ctx.map.width+oldC]),node=tr.doc.nodeAt(base+offset);if(source&&node)inherit(node,source,base+offset);}
 if(row){let offset=ctx.pos+1;nextTable.forEach((node,_offset,i)=>{if(i===index){const neighbour=ctx.node.child(Math.max(0,Math.min(ctx.node.childCount-1,index-1)));tr=tr!.setNodeMarkup(offset,undefined,{...neighbour.attrs,originId:null});}offset+=node.nodeSize;});}
 if(!row){const table=tr!.doc.nodeAt(ctx.pos)!;const oldGrid=ctx.node.attrs.ooxml?.grid as number[]|undefined;if(oldGrid){const grid=[...oldGrid];grid.splice(index,0,oldGrid[Math.max(0,index-1)]||160);tr=tr!.setNodeMarkup(ctx.pos,undefined,{...table.attrs,ooxml:{...table.attrs.ooxml,grid}});}}
 dispatch(tr!);return true;
}
export const TableInteractions=Extension.create({name:'zipdropTableInteractions',priority:50,
 addGlobalAttributes(){return [{types:['paragraph','heading'],attributes:{cellTextStyle:{default:null,parseHTML:el=>{try{const raw=el.dataset.cellTextStyle||'';if(raw.length>5000)return null;const parsed=JSON.parse(raw);return Array.isArray(parsed)?parsed.slice(0,12).filter(m=>m&&allowedCellMarks.has(m.type)):null;}catch{return null;}},renderHTML:a=>a.cellTextStyle?{'data-cell-text-style':JSON.stringify(a.cellTextStyle)}:{}}}}];},
 addCommands(){return {insertTable:({rows=3,cols=3,withHeaderRow=true}={})=>({state,tr,dispatch})=>{if(!Number.isInteger(rows)||!Number.isInteger(cols)||rows<1||rows>100||cols<1||cols>20||rows*cols>1000)return false;const content=Array.from({length:rows},(_,r)=>state.schema.nodes.tableRow.create(null,Array.from({length:cols},()=>state.schema.nodes[withHeaderRow&&r===0?'tableHeader':'tableCell'].create(null,state.schema.nodes.paragraph.create()))));if(dispatch){const offset=tr.selection.from+1;tr.replaceSelectionWith(state.schema.nodes.table.create(null,content)).scrollIntoView().setSelection(TextSelection.near(tr.doc.resolve(offset)));}return true;},addRowAfter:()=>({state,dispatch})=>inheritedInsert(state,dispatch,'addRowAfter'),addRowBefore:()=>({state,dispatch})=>inheritedInsert(state,dispatch,'addRowBefore'),addColumnAfter:()=>({state,dispatch})=>inheritedInsert(state,dispatch,'addColumnAfter'),addColumnBefore:()=>({state,dispatch})=>inheritedInsert(state,dispatch,'addColumnBefore')};},
 addProseMirrorPlugins(){return [new Plugin({appendTransaction(transactions,_old,state){if(!transactions.some(t=>t.selectionSet)||!state.selection.$from.parent.isTextblock||state.selection.$from.parent.content.size)return null;const attrs=state.selection.$from.parent.attrs.cellTextStyle;if(!Array.isArray(attrs)||!attrs.length)return null;const marks=attrs.slice(0,12).filter(m=>m&&allowedCellMarks.has(m.type)&&state.schema.marks[m.type]).map((m:unknown)=>state.schema.markFromJSON(m));if(state.storedMarks&&state.storedMarks.length===marks.length&&state.storedMarks.every((m,i)=>m.eq(marks[i])))return null;return state.tr.setStoredMarks(marks).setMeta('addToHistory',false);}})];}
});
