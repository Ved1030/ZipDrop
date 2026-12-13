import { Extension } from '@tiptap/core';
import { Node } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

export const paginationKey = new PluginKey<DecorationSet>('measuredPagination');
export interface PaginationSpace {
  pos: number;
  height: number;
  kind?: 'inline' | 'row';
  columns?: number;
  headerHtml?: string;
  targetTop?: number;
  targetGlyph?: boolean;
  glyphEnd?: number;
}
export function paginationSpaceKey(space: PaginationSpace) {
  let hash=0;for(const character of space.headerHtml||'')hash=Math.imul(hash,31)+character.charCodeAt(0)|0;
  return `gap-${space.pos}-${space.height}${space.kind?`-${space.kind}`:''}${space.headerHtml?`-${hash}`:''}`;
}
export const manualPageBreak = Node.create({
  name: 'manualPageBreak', priority: 900, group: 'block', atom: true,
  parseHTML: () => [{ tag: 'hr[data-page-break]',priority:1100 }],
  renderHTML: () => ['hr', { 'data-page-break': 'true' }],
  addKeyboardShortcuts() { return { 'Mod-Enter': () => this.editor.commands.insertContent({ type: 'manualPageBreak' }) }; },
});
export const measuredPagination = Extension.create({
  name: 'measuredPagination',
  addProseMirrorPlugins() {
    return [new Plugin({
      key: paginationKey,
      state: {
        init: () => DecorationSet.empty,
        apply(transaction, previous) {
          const spaces = transaction.getMeta(paginationKey) as PaginationSpace[] | undefined;
          if (!spaces) return previous.map(transaction.mapping, transaction.doc);
          return DecorationSet.create(transaction.doc, spaces.map(space => Decoration.widget(space.pos, () => {
            const {height,kind,columns,headerHtml}=space;
            const spacer = document.createElement(kind === 'inline' ? 'span' : kind === 'row' ? 'tr' : 'div');
            spacer.contentEditable = 'false';
            spacer.setAttribute('aria-hidden', 'true');
            spacer.className = 'zd-pagination-spacer';
            spacer.dataset.paginationPosition=String(space.pos);
            spacer.style.cssText = `height:${height}px;display:block;pointer-events:none;`;
            if (kind === 'row') {
              spacer.style.display = 'table-row';
              const cell = document.createElement('td');
              cell.colSpan = columns || 1;
              cell.style.cssText = `height:${height}px;padding:0;border:0;background:transparent;position:relative;`;
              if(headerHtml){const header=document.createElement('div');header.className='zd-repeated-table-header';header.style.cssText='position:absolute;bottom:0;left:0;width:100%;pointer-events:none;';header.innerHTML=headerHtml;cell.append(header);}
              spacer.appendChild(cell);
            }
            return spacer;
          }, { side: -1, key: paginationSpaceKey(space), marks: [], ignoreSelection: true })));
        },
      },
      props: { decorations: state => paginationKey.getState(state) },
    })];
  },
});
