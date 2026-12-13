import { Extension, Node, mergeAttributes } from '@tiptap/core';
import type { Editor } from '@tiptap/core';
import type { ImportNode, SectionSettings } from './docx/types';
import type { MeasuredPage } from './paginated-types';

export interface LayoutData {
  sections?: SectionSettings[];
  regions?: Record<string, ImportNode[]>;
  differentFirst?: Record<number, boolean>;
  differentEven?: boolean;
  linkedRegions?: Record<string,boolean>;
  notes?: Record<string, { kind: 'footnote' | 'endnote'; text: string }>;
}
export const layoutData = (editor: Editor): LayoutData => editor.state.doc.attrs.layoutData || {};
export function activeSection(editor:Editor){const selection=editor.state.selection.$from;return Number((selection.depth?selection.node(1):selection.nodeAfter||selection.nodeBefore)?.attrs.sectionIndex)||0;}
export function headerOptions(editor:Editor){const data=layoutData(editor),source=editor.state.doc.attrs.importMetadata?.headerOptions;return {differentFirst:{...source?.differentFirst,...data.differentFirst},differentEven:data.differentEven??source?.differentEven??false};}
export function updateLayout(editor: Editor, patch: Partial<LayoutData>) {
  editor.view.dispatch(editor.state.tr.setDocAttribute('layoutData', { ...layoutData(editor), ...patch }));
}
export function sectionsFor(editor: Editor): SectionSettings[] {
  return layoutData(editor).sections || editor.state.doc.attrs.importMetadata?.sections || [];
}
export function regionFor(editor: Editor, section: number, kind: 'header' | 'footer', variant: string): ImportNode[] {
  const data = layoutData(editor), sections = sectionsFor(editor);
  for (let i = section; i >= 0; i--) {
    const key = `${i}:${kind}:${variant}`;
    if(data.linkedRegions?.[key])continue;
    if (data.regions?.[key] !== undefined) return data.regions[key];
    const part = sections[i]?.[kind === 'header' ? 'headers' : 'footers']?.[variant];
    if (part) return editor.state.doc.attrs.importMetadata?.headersFooters?.[part] || [];
  }
  return [];
}
export function regionVariant(editor: Editor, page: MeasuredPage, pages: MeasuredPage[]) {
  const section = page.sectionIndex || 0, data = headerOptions(editor);
  const first = pages.find(p => (p.sectionIndex || 0) === section)?.index === page.index;
  const hasFirst=data.differentFirst?.[section] ?? !!(sectionsFor(editor)[section]?.headers.first||sectionsFor(editor)[section]?.footers.first);
  return first && hasFirst ? 'first' : data.differentEven && page.number % 2 === 0 ? 'even' : 'default';
}
export function noteReferences(editor: Editor) {
  const refs: Array<{ id: string; kind: 'footnote' | 'endnote'; pos: number; number: number; text: string }> = [];
  const counts = { footnote: 0, endnote: 0 }, seen = new Map<string, number>();
  editor.state.doc.descendants((node, pos) => {
    const instruction = String(node.attrs.instruction || '');
    if (node.type.name !== 'documentNote' && !/^(footnoteReference|endnoteReference):/.test(instruction)) return;
    const kind = node.type.name === 'documentNote' ? node.attrs.kind as 'footnote' | 'endnote' : instruction.startsWith('footnote') ? 'footnote' : 'endnote';
    const id = node.type.name === 'documentNote' ? String(node.attrs.id) : instruction;
    const number = seen.get(id) || ++counts[kind]; seen.set(id, number);
    const imported = editor.state.doc.attrs.importMetadata?.notes || {};
    refs.push({ id, kind, pos, number, text: layoutData(editor).notes?.[id]?.text ?? imported[instruction] ?? imported[instruction.replace('Reference', 's')] ?? '' });
  });
  return refs;
}
export function updateContents(editor: Editor, pages: MeasuredPage[],automatic=false) {
  const entries: Array<{ title: string; level: number; pos: number; page: number }> = [];
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === 'heading' && node.textContent.trim()) entries.push({ title: node.textContent, level: Number(node.attrs.level) || 1, pos, page: pages.find(p => p.from <= pos && p.to > pos)?.number || pages.at(-1)?.number || 1 });
  });
  let tr = editor.state.tr;
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === 'tableOfContents'&&JSON.stringify(node.attrs.entries)!==JSON.stringify(entries)) tr = tr.setNodeMarkup(pos, undefined, { ...node.attrs, entries });
  });
  if (tr.docChanged) editor.view.dispatch(automatic?tr.setMeta('addToHistory',false):tr);
}
export const DocumentLayout = Extension.create({
  name: 'advancedDocumentLayout',
  addStorage(){return {printPages:[] as string[]};},
  addGlobalAttributes() { return [
    { types: ['doc'], attributes: { layoutData: { default: null, renderHTML: () => ({}) } } },
    { types: ['paragraph', 'heading'], attributes: { widowControl: { default: true, renderHTML: () => ({}) } } },
    {types:['heading'],attributes:{linkId:{default:null,parseHTML:el=>el.getAttribute('id'),renderHTML:a=>a.linkId?{id:a.linkId}:{}}}},
    { types: ['tableRow'], attributes: { preventSplit: { default: false, renderHTML: a => a.preventSplit ? { 'data-prevent-split': 'true' } : {}, parseHTML: el => el.hasAttribute('data-prevent-split') } } },
    { types: ['tableCell','tableHeader'], attributes: { backgroundColor: {default:null,parseHTML:el=>el.style.backgroundColor||null,renderHTML:a=>a.backgroundColor?{style:`background-color:${a.backgroundColor}`}:{}} } },
  ]; },
});
export const DocumentField = Node.create({
  name: 'documentField', inline: true, group: 'inline', atom: true,
  addAttributes() { return { kind: { default: 'PAGE' }, value: { default: '1' } }; },
  parseHTML() { return [{ tag: 'span[data-document-field]' }]; },
  renderHTML({ node, HTMLAttributes }) { return ['span', mergeAttributes(HTMLAttributes, { 'data-document-field': node.attrs.kind, contenteditable: 'false' }), String(node.attrs.value)]; },
});
export const DocumentNote = Node.create({
  name: 'documentNote', inline: true, group: 'inline', atom: true,
  addAttributes() { return { id: { default: '' }, kind: { default: 'footnote' }, number: { default: 1 } }; },
  parseHTML() { return [{ tag: 'sup[data-document-note]' }]; },
  renderHTML({ node, HTMLAttributes }) { return ['sup', mergeAttributes(HTMLAttributes, { 'data-document-note': node.attrs.id, title: 'Edit this note using Layout → Notes', contenteditable: 'false' }), String(node.attrs.number)]; },
});
