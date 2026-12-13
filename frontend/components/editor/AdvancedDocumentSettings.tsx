"use client";
import { useEffect, useState } from 'react';
import type { Editor } from '@tiptap/react';
import { layoutData, noteReferences, sectionsFor, updateContents, updateLayout,headerOptions,activeSection } from '@/lib/editor/document-layout';
import type { MeasuredPage } from '@/lib/editor/paginated-types';
import type { SectionSettings } from '@/lib/editor/docx/types';
import { TextSelection } from '@tiptap/pm/state';
import {askText} from '@/lib/editor/dialogs';
import {createPortal} from 'react-dom';

const fallback:SectionSettings={index:0,width:794,height:1123,orientation:'portrait',margins:{top:76,right:76,bottom:76,left:76},headerDistance:28,footerDistance:28,columns:1,breakType:'nextPage',headers:{},footers:{}};
export default function AdvancedDocumentSettings({editor}:{editor:Editor|null}){
  const [open,setOpen]=useState(false),[,refresh]=useState(0),[scope]=useState('section'),[panel,setPanel]=useState('regions'),[notice,setNotice]=useState('');
  useEffect(()=>{if(!editor)return;const update=()=>refresh(v=>v+1);editor.on('selectionUpdate',update);editor.on('update',update);return()=>{editor.off('selectionUpdate',update);editor.off('update',update);};},[editor]);
  useEffect(()=>{const escape=(e:KeyboardEvent)=>{if(e.key==='Escape')setOpen(false);};document.addEventListener('keydown',escape);return()=>document.removeEventListener('keydown',escape);},[]);
  useEffect(()=>{const open=(event:Event)=>{if((event as CustomEvent).detail.editor===editor){setPanel((event as CustomEvent).detail.panel||'regions');setOpen(true);}};window.addEventListener('zipdrop:advanced-settings',open);return()=>window.removeEventListener('zipdrop:advanced-settings',open);},[editor]);
  if(!editor)return null;
  const section=activeSection(editor);
  const sections=sectionsFor(editor),current=sections[section]||fallback,data=layoutData(editor);
  const headerSettings=headerOptions(editor);
  const setup=(patch:Partial<SectionSettings>)=>{
    if(scope!=='all'&&current.breakType==='continuous'&&['width','height','margins'].some(k=>k in patch)){setNotice('Continuous sections share page geometry. Apply to Whole Document, or use a Next Page section for different geometry.');return;}
    const values=(sections.length?sections:[fallback]).map((s,i)=>scope==='all'||i===section?{...s,...patch}:s);
    let tr=editor.state.tr.setDocAttribute('layoutData',{...data,sections:values});
    tr.doc.descendants((node,pos)=>{if(['paragraph','heading','table'].includes(node.type.name)){
      const s=values[Number(node.attrs.sectionIndex)||0]||values[0];
      tr=tr.setNodeMarkup(pos,undefined,{...node.attrs,ooxml:{...node.attrs.ooxml,sectionGeometry:{width:s.width-s.margins.left-s.margins.right,left:(values[0].width-s.width)/2+s.margins.left-values[0].margins.left}}});
    }});editor.view.dispatch(tr);
  };
  const insertSection=(type:string)=>{
    const index=(sections.length||1),values=[...(sections.length?sections:[fallback]),{...current,index,breakType:type}];
    editor.chain().focus().splitBlock().run();
    const at=editor.state.selection.$from.depth?editor.state.selection.$from.before(1):editor.state.selection.from;
    let tr=editor.state.tr;
    if(!tr.doc.nodeAt(at)?.isTextblock)tr=tr.insert(at,editor.schema.nodes.paragraph.create({sectionIndex:index}));
    tr.doc.forEach((node,pos)=>{if(pos>=at)tr=tr.setNodeMarkup(pos,undefined,{...node.attrs,sectionIndex:index});});
    tr=tr.insert(at,editor.schema.nodes.sectionBreak.create({sectionId:index,breakType:type})).setDocAttribute('layoutData',{...data,sections:values});
    tr=tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(at+2,tr.doc.content.size)),1));
    editor.view.dispatch(tr);setNotice('Section added. Page Setup applies to the selected section.');
  };
  const addNote=async(kind:'footnote'|'endnote')=>{
    const text=await askText(`Enter ${kind} text`);if(!text)return;
    const id=crypto.randomUUID();
    let tr=editor.state.tr.replaceSelectionWith(editor.schema.nodes.documentNote.create({id,kind,number:noteReferences(editor).filter(n=>n.kind===kind).length+1}));
    tr=tr.setDocAttribute('layoutData',{...data,notes:{...data.notes,[id]:{kind,text}}});editor.view.dispatch(tr);
  };
  const pages=()=>JSON.parse(document.querySelector('#editor-canvas')?.getAttribute('data-layout-map')||'[]') as MeasuredPage[];
  const buttonStyle={padding:'5px 8px',border:'1px solid var(--border)',borderRadius:4,background:'white',fontSize:12,color:'var(--text-primary)',cursor:'pointer'};
  if(!open)return null;
  return createPortal(<div className="zd-editor-dialog-backdrop" role="dialog" aria-modal="true" aria-label="Document settings" onClick={()=>setOpen(false)}><div className="zd-editor-dialog zd-document-settings" onClick={event=>event.stopPropagation()}><h3>{({regions:'Headers and footers',notes:'Footnotes and endnotes',breaks:'Section breaks',fields:'Fields and contents',paragraph:'Paragraph settings'} as Record<string,string>)[panel]}</h3>
{panel==='regions'&&<>      {(['headerDistance','footerDistance'] as const).map(key=><label key={key}>{key==='headerDistance'?'Header':'Footer'} distance (cm) <input type="number" min={0.2} max={5.2} step={0.1} value={Number((current[key]*2.54/96).toFixed(2))} onChange={e=>{const v=Number(e.target.value)*96/2.54;if(v>=8&&v<=200)setup({[key]:v});}} style={{width:65}}/></label>)}
      <label><input type="checkbox" checked={!!headerSettings.differentFirst?.[section]} onChange={e=>updateLayout(editor,{differentFirst:{...data.differentFirst,[section]:e.target.checked}})}/> Different first-page header/footer</label>
      <label><input type="checkbox" checked={!!headerSettings.differentEven} onChange={e=>updateLayout(editor,{differentEven:e.target.checked})}/> Different odd/even headers/footers</label>
      <button style={buttonStyle} disabled={section===0} onClick={()=>{const regions={...data.regions},linkedRegions={...data.linkedRegions};for(const kind of ['header','footer'])for(const variant of ['default','first','even']){delete regions[`${section}:${kind}:${variant}`];linkedRegions[`${section}:${kind}:${variant}`]=true;}updateLayout(editor,{regions,linkedRegions});}}>Link headers/footers to Previous</button></>}
{panel==='breaks'&&<>      <strong>Insert section break</strong><div style={{display:'flex',gap:4,flexWrap:'wrap'}}>{['nextPage','continuous','oddPage','evenPage'].map(type=><button style={buttonStyle} key={type} onClick={()=>insertSection(type)}>{({nextPage:'Next page',continuous:'Continuous',oddPage:'Odd page',evenPage:'Even page'})[type as 'nextPage']}</button>)}</div></>}
{panel==='notes'&&<>      <strong>Footnotes and endnotes</strong><div style={{display:'flex',gap:4}}><button style={buttonStyle} onClick={()=>addNote('footnote')}>Footnote</button><button style={buttonStyle} onClick={()=>addNote('endnote')}>Endnote</button></div>
      {noteReferences(editor).map(n=><div key={n.id} style={{display:'flex',gap:4}}><span>{n.kind} {n.number}: {n.text.slice(0,45)}</span><button style={buttonStyle} onClick={async()=>{const text=await askText('Edit note',n.text);if(text!==null)updateLayout(editor,{notes:{...data.notes,[n.id]:{kind:n.kind,text}}});}}>Edit</button><button style={buttonStyle} onClick={()=>editor.view.dispatch(editor.state.tr.delete(n.pos,n.pos+1))}>Delete</button></div>)}
</>}
{panel==='fields'&&<>      <div>{['PAGE','NUMPAGES','DATE'].map(kind=><button key={kind} style={buttonStyle} onClick={()=>editor.chain().focus().insertContent({type:'documentField',attrs:{kind,value:kind==='DATE'?new Date().toLocaleDateString():kind==='PAGE'?String(pages().find(p=>p.from<=editor.state.selection.from&&p.to>=editor.state.selection.from)?.number||1):String(pages().length)}}).run()}>{({PAGE:'Page number',NUMPAGES:'Total pages',DATE:'Date'} as Record<string,string>)[kind]}</button>)}</div>
      <button style={buttonStyle} onClick={()=>{if(!editor.state.doc.textContent){setNotice('Add headings first.');return;}if(!editor.state.doc.content.size)return;let has=false;editor.state.doc.descendants(n=>{if(n.type.name==='tableOfContents')has=true;});if(!has)editor.chain().focus().insertTableOfContents().run();updateContents(editor,pages());}}>Insert / Update Table of Contents</button>
</>}
{panel==='paragraph'&&<>      <strong>Paragraph pagination</strong>{(['keepNext','keepLines','pageBreakBefore','widowControl'] as const).map(key=><label key={key}><input type="checkbox" checked={key==='widowControl'?editor.getAttributes(editor.isActive('heading')?'heading':'paragraph')[key]!==false:!!editor.getAttributes(editor.isActive('heading')?'heading':'paragraph')[key]} onChange={e=>editor.chain().focus().updateAttributes(editor.isActive('heading')?'heading':'paragraph',{[key]:e.target.checked}).run()}/>{({keepNext:'Keep with next',keepLines:'Keep lines together',pageBreakBefore:'Page break before',widowControl:'Widow / orphan control'})[key]}</label>)}
</>}
{notice&&<p role="status">{notice}</p>}<div className="zd-editor-dialog-actions"><button className="primary" onClick={()=>setOpen(false)}>Done</button></div></div></div>,document.body);
}
