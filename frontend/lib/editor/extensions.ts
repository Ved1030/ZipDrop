import StarterKit from "@tiptap/starter-kit";
import TextAlign from "@tiptap/extension-text-align";
import { TextStyle } from "@tiptap/extension-text-style";
import FontFamily from "@tiptap/extension-font-family";
import { Color } from "@tiptap/extension-color";
import Highlight from "@tiptap/extension-highlight";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import Placeholder from "@tiptap/extension-placeholder";
import { Table } from "@tiptap/extension-table";
import { TableRow } from "@tiptap/extension-table-row";
import { TableCell } from "@tiptap/extension-table-cell";
import { TableHeader } from "@tiptap/extension-table-header";
import Subscript from "@tiptap/extension-subscript";
import Superscript from "@tiptap/extension-superscript";
import Underline from "@tiptap/extension-underline";
import CharacterCount from "@tiptap/extension-character-count";
import Typography from "@tiptap/extension-typography";
import { Extension, Mark, Node as TiptapNode, type CommandProps } from "@tiptap/core";
import { EditableImage, ImageAnchorAttributes } from "./images";
import { fontPixels, fontStack } from "./fonts";
import { NativeImportAttributes, OoxmlRun, ImportBookmark, ImportField, ImportUnsupported, ImportRule } from "./docx/extension";

const MappedFontFamily = FontFamily.extend({
  addGlobalAttributes() {
    return [{types:["textStyle"],attributes:{fontFamily:{default:null,
      parseHTML:(element:HTMLElement)=>element.getAttribute("data-original-font-family") || element.style.fontFamily || null,
      renderHTML:(attributes:Record<string,string>)=>attributes.fontFamily ? {"data-original-font-family":attributes.fontFamily,style:`font-family:${fontStack(attributes.fontFamily)}`} : {},
    }}}];
  },
});

const FontSize = Extension.create({
  name: "fontSize",
  addGlobalAttributes() {
    return [{types:["textStyle"],attributes:{
      fontSize: {
        default: null,
        renderHTML: (attributes) => {
          if (!attributes.fontSize) return {};
          const px=fontPixels(attributes.fontSize);
          return px ? { style: `font-size: ${px}px` } : {};
        },
        parseHTML: (element) =>
          fontPixels(element.style.fontSize)?.toString() || null,
      },
    }}];
  },
  addCommands() {
    return {
      setFontSize:
        (fontSize: string) =>
        ({ commands }: CommandProps) => {
          return commands.setMark("textStyle", { fontSize });
        },
      unsetFontSize:
        () =>
        ({ commands }: CommandProps) => {
          return commands.setMark("textStyle", { fontSize: null });
        },
    };
  },
});

function paragraphSpacingLength(value: string | null): string | undefined {
  if (value === null || value === '') return undefined;
  const text=String(value).trim();
  if (/^-?\d+(?:\.\d+)?$/.test(text)) return `${text}px`;
  if (/^-?\d+(?:\.\d+)?(?:px|pt|pc|in|cm|mm|em|rem|%)$/.test(text)) return text;
  return undefined;
}

const ParagraphLayout = Extension.create({
  name: "paragraphLayout",
  addGlobalAttributes() {
    return [{
      types: ["paragraph", "heading"],
      attributes: {
        lineHeight: {
          default: null,
          parseHTML: (element: HTMLElement) => element.style.lineHeight || null,
          renderHTML: (attributes: Record<string, string | null>) => attributes.lineHeight ? { style: `line-height:${attributes.lineHeight}` } : {},
        },
        spaceBefore: {
          default: null,
          parseHTML: (element: HTMLElement) => element.style.marginTop?.replace("px", "") || null,
          renderHTML: (attributes: Record<string, string | null>) => paragraphSpacingLength(attributes.spaceBefore) ? { style: `margin-top:${paragraphSpacingLength(attributes.spaceBefore)}` } : {},
        },
        spaceAfter: {
          default: null,
          parseHTML: (element: HTMLElement) => element.style.marginBottom?.replace("px", "") || null,
          renderHTML: (attributes: Record<string, string | null>) => paragraphSpacingLength(attributes.spaceAfter) ? { style: `margin-bottom:${paragraphSpacingLength(attributes.spaceAfter)}` } : {},
        },
        paragraphBorder: {
          default: null,
          parseHTML: (element: HTMLElement) => element.style.border || null,
          renderHTML: (attributes: Record<string, string | null>) => attributes.paragraphBorder ? { style: `border:${attributes.paragraphBorder}` } : {},
        },
        paragraphShading: {
          default: null,
          parseHTML: (element: HTMLElement) => element.style.backgroundColor || null,
          renderHTML: (attributes: Record<string, string | null>) => attributes.paragraphShading ? { style: `background-color:${attributes.paragraphShading}` } : {},
        },
      },
    }];
  },
  addCommands() {
    return {
      setParagraphLayout:
        (attrs: Record<string, string | null>) =>
        ({ commands }: CommandProps) => commands.updateAttributes("paragraph", attrs) || commands.updateAttributes("heading", attrs),
    };
  },
});

const CaseTransform = Extension.create({
  name: "caseTransform",
  addCommands() {
    return {
      transformCase:
        (mode: "upper" | "lower" | "title") =>
        ({ state, dispatch }: CommandProps) => {
          const { from, to } = state.selection;
          const selected = state.doc.textBetween(from, to, "\n");
          if (!selected) return false;
          const transformed = mode === "upper"
            ? selected.toLocaleUpperCase()
            : mode === "lower"
              ? selected.toLocaleLowerCase()
              : selected.toLocaleLowerCase().replace(/(^|\s|[-–—])([\p{L}\p{N}])/gu, (_m, prefix, letter) => `${prefix}${letter.toLocaleUpperCase()}`);
          if (dispatch) dispatch(state.tr.insertText(transformed, from, to));
          return true;
        },
    };
  },
});

/** Review metadata is kept in the document model instead of being painted into a preview. */
const CommentMark = Mark.create({
  name: "comment",
  inclusive: false,
  addAttributes() {
    return {
      commentId: { default: null },
      author: { default: "You" },
      commentText: { default: "" },
      resolved: { default: false },
    };
  },
  parseHTML() { return [{ tag: "span[data-comment-id]" }]; },
  renderHTML({ HTMLAttributes }) {
    return ["span", { ...HTMLAttributes, "data-comment-id": HTMLAttributes.commentId, "data-comment-author": HTMLAttributes.author, "data-comment-text": HTMLAttributes.commentText, "data-comment-resolved": String(Boolean(HTMLAttributes.resolved)), class: "zd-comment" }, 0];
  },
  addCommands() {
    return {
      addComment: (attrs: { commentId?: string; author?: string; commentText: string }) => ({ commands }: CommandProps) => commands.setMark(this.name, { commentId: attrs.commentId || `comment-${Date.now()}`, author: attrs.author || "You", commentText: attrs.commentText, resolved: false }),
      editComment: (commentText: string) => ({ commands }: CommandProps) => commands.updateAttributes(this.name, { commentText, resolved: false }),
      resolveComment: () => ({ commands }: CommandProps) => commands.updateAttributes(this.name, { resolved: true }),
      removeComment: () => ({ commands }: CommandProps) => commands.unsetMark(this.name),
    };
  },
});

const TrackChangeMark = Mark.create({
  name: "trackChange",
  inclusive: false,
  addAttributes() {
    return { changeId: { default: null }, changeType: { default: "insertion" }, author: { default: "You" } };
  },
  parseHTML() {
    return [
      { tag: "ins[data-change-id]", getAttrs: (element) => ({ changeType: (element as HTMLElement).getAttribute("data-change-type") || "insertion" }) },
      { tag: "del[data-change-id]", getAttrs: (element) => ({ changeType: "deletion" }) },
    ];
  },
  renderHTML({ HTMLAttributes }) {
    const tag = HTMLAttributes.changeType === "deletion" ? "del" : "ins";
    return [tag, { ...HTMLAttributes, "data-change-id": HTMLAttributes.changeId, "data-change-type": HTMLAttributes.changeType, "data-change-author": HTMLAttributes.author, class: `zd-track-${HTMLAttributes.changeType}` }, 0];
  },
  addCommands() {
    return {
      markChange: (changeType: "insertion" | "deletion") => ({ commands }: CommandProps) => commands.setMark(this.name, { changeId: `change-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, changeType, author: "You" }),
      acceptAllChanges: () => ({ state, dispatch }: CommandProps) => {
        const mark = state.schema.marks.trackChange;
        if (!mark) return false;
        const ranges: { from: number; to: number; remove: boolean }[] = [];
        state.doc.nodesBetween(0, state.doc.content.size, (node, pos) => {
          if (!node.isText) return;
          const change = node.marks.find((item) => item.type === mark);
          if (change) ranges.push({ from: pos, to: pos + node.nodeSize, remove: false });
        });
        if (dispatch) {
          const tr = state.tr;
          ranges.reverse().forEach(({ from, to }) => tr.removeMark(from, to, mark));
          dispatch(tr);
        }
        return ranges.length > 0;
      },
      rejectAllChanges: () => ({ state, dispatch }: CommandProps) => {
        const mark = state.schema.marks.trackChange;
        if (!mark) return false;
        const ranges: { from: number; to: number; remove: boolean }[] = [];
        state.doc.nodesBetween(0, state.doc.content.size, (node, pos) => {
          if (!node.isText) return;
          const change = node.marks.find((item) => item.type === mark);
          if (change) ranges.push({ from: pos, to: pos + node.nodeSize, remove: change.attrs.changeType === "insertion" });
        });
        if (dispatch) {
          const tr = state.tr;
          ranges.reverse().forEach(({ from, to, remove }) => remove ? tr.delete(from, to) : tr.removeMark(from, to, mark));
          dispatch(tr);
        }
        return ranges.length > 0;
      },
    };
  },
});

const TableOfContents = TiptapNode.create({
  name: "tableOfContents",
  group: "block",
  atom: true,
  selectable: true,
  addAttributes() { return { items: { default: [] }, entries: { default: [] } }; },
  parseHTML() { return [{ tag: "nav[data-table-of-contents]" }]; },
  renderHTML({ node }) {
    if (node.attrs.entries?.length) return ["nav", { "data-table-of-contents": "true", class: "zd-table-of-contents" }, ["strong", {}, "Table of contents"], ...node.attrs.entries.map((item: {level:number;title:string;pos:number;page:number}) => ["div", {style:`padding-left:${(item.level-1)*16}px`}, ["a", {href:`#heading-${item.pos}`, "data-heading-position":String(item.pos), style:"display:flex;justify-content:space-between"}, ["span",{},item.title], ["span",{},String(item.page)]]])];
    const items = Array.isArray(node.attrs.items) ? node.attrs.items : [];
    return ["nav", { "data-table-of-contents": "true", class: "zd-table-of-contents" }, ["strong", {}, "Table of contents"], ["ol", {}, ...items.map((item: { level: number; text: string }, index: number) => ["li", { "data-toc-index": String(index), style: `margin-left:${Math.max(0, item.level - 1) * 16}px` }, item.text])]];
  },
  addCommands() {
    return {
      insertTableOfContents: () => ({ state, commands }: CommandProps) => {
        const items: { level: number; text: string }[] = [];
        state.doc.descendants((node) => { if (node.type.name === "heading") items.push({ level: node.attrs.level, text: node.textContent }); });
        return commands.insertContent({ type: this.name, attrs: { items } });
      },
    };
  },
});

const SectionBreak = TiptapNode.create({
  name: "sectionBreak",
  group: "block",
  atom: true,
  selectable: true,
  addAttributes() { return { sectionId: { default: null }, pageSize: { default: null }, orientation: { default: null }, breakType: {default:'nextPage'} }; },
  parseHTML() { return [{ tag: "hr[data-section-break]" }]; },
  renderHTML({ HTMLAttributes }) { return ["hr", { ...HTMLAttributes, "data-section-break": "true", class: "zd-section-break" }]; },
  addCommands() {
    return { insertSectionBreak: () => ({ commands }: CommandProps) => commands.insertContent({ type: this.name, attrs: { sectionId: `section-${Date.now()}` } }) };
  },
});

const ResizableImage = EditableImage;

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    indent: {
      indent: () => ReturnType;
      outdent: () => ReturnType;
    };
    fontSize: {
      setFontSize: (fontSize: string) => ReturnType;
      unsetFontSize: () => ReturnType;
    };
    paragraphLayout: {
      setParagraphLayout: (attrs: Record<string, string | null>) => ReturnType;
    };
    caseTransform: {
      transformCase: (mode: "upper" | "lower" | "title") => ReturnType;
    };
    comment: {
      addComment: (attrs: { commentId?: string; author?: string; commentText: string }) => ReturnType;
      editComment: (commentText: string) => ReturnType;
      resolveComment: () => ReturnType;
      removeComment: () => ReturnType;
    };
    trackChange: {
      markChange: (changeType: "insertion" | "deletion") => ReturnType;
      acceptAllChanges: () => ReturnType;
      rejectAllChanges: () => ReturnType;
    };
    tableOfContents: { insertTableOfContents: () => ReturnType };
    sectionBreak: { insertSectionBreak: () => ReturnType };
  }
}

const Indent = Extension.create({
  name: "indent",
  addOptions() {
    return {
      types: ["heading", "paragraph"],
      minLevel: 0,
      maxLevel: 8,
    };
  },
  addGlobalAttributes() {
    return [
      {
        types: this.options.types,
        attributes: {
          indent: {
            default: 0,
            parseHTML: (element) => {
              const level =
                parseInt(element.style.marginLeft || "0", 10) / 40;
              return Math.min(Math.max(level, 0), 8);
            },
            renderHTML: (attributes) => {
              if (!attributes.indent || attributes.indent <= 0) return {};
              return {
                style: `margin-left: ${attributes.indent * 40}px`,
              };
            },
          },
        },
      },
    ];
  },
  addCommands() {
    return {
      indent:
        () =>
        ({
          tr,
          state,
          dispatch,
        }: CommandProps) => {
          const { selection } = state;
          const pos = selection.$from;
          const node = pos.node(pos.depth === 0 ? 0 : pos.depth);
          if (!node) return false;
          const currentIndent = node.attrs.indent || 0;
          if (currentIndent >= 8) return false;
          if (dispatch) {
            tr.setNodeMarkup(
              pos.before(pos.depth === 0 ? 1 : pos.depth),
              undefined,
              { ...node.attrs, indent: currentIndent + 1 }
            );
            dispatch(tr);
          }
          return true;
        },
      outdent:
        () =>
        ({
          tr,
          state,
          dispatch,
        }: CommandProps) => {
          const { selection } = state;
          const pos = selection.$from;
          const node = pos.node(pos.depth === 0 ? 0 : pos.depth);
          if (!node) return false;
          const currentIndent = node.attrs.indent || 0;
          if (currentIndent <= 0) return false;
          if (dispatch) {
            tr.setNodeMarkup(
              pos.before(pos.depth === 0 ? 1 : pos.depth),
              undefined,
              { ...node.attrs, indent: currentIndent - 1 }
            );
            dispatch(tr);
          }
          return true;
        },
    };
  },
  addKeyboardShortcuts() {
    return {
      Tab: () => this.editor.commands.indent(),
      "Shift-Tab": () => this.editor.commands.outdent(),
    };
  },
});

import { DocumentLayout, DocumentField, DocumentNote } from './document-layout';
import {TableInteractions} from './table-actions';

export const editorExtensions = [
  DocumentLayout, DocumentField, DocumentNote,
  TableInteractions,
  StarterKit.configure({
    heading: { levels: [1, 2, 3, 4, 5, 6] },
    codeBlock: false,
    link: {
      openOnClick: false,
      autolink: true,
      linkOnPaste: true,
      validate: (href: string) => /^(https?:|mailto:)/i.test(href.trim()),
      HTMLAttributes: {
        rel: "noopener noreferrer nofollow",
        target: "_blank",
      },
    },
  }),
  TextStyle,
  MappedFontFamily,
  FontSize,
  TextAlign.configure({ types: ["heading", "paragraph"] }),
  Color,
  Highlight.configure({ multicolor: true }),
  Subscript,
  Superscript,
  Underline,
  TaskList,
  TaskItem.configure({ nested: true }),
  Placeholder.configure({ placeholder: "Start typing..." }),
  ResizableImage.configure({ inline: true, allowBase64: true }),
  ImageAnchorAttributes,
  Table.configure({ resizable: true }),
  TableRow,
  TableCell,
  TableHeader,
  Indent,
  CharacterCount,
  Typography,
  ParagraphLayout,
  CaseTransform,
  CommentMark,
  TrackChangeMark,
  TableOfContents,
  SectionBreak,
  NativeImportAttributes, OoxmlRun, ImportBookmark, ImportField, ImportUnsupported, ImportRule,
];

export const FONT_FAMILIES = [
  "Arial", "Arial Narrow", "Arial Black", "Calibri", "Cambria", "Candara",
  "Century Gothic", "Comic Sans MS", "Consolas", "Courier New", "Georgia",
  "Garamond", "Helvetica", "Impact", "Lucida Console", "Lucida Sans Unicode",
  "Microsoft Sans Serif", "Palatino", "Rockwell", "Segoe UI", "Segoe UI Light",
  "Segoe UI Semibold", "Tahoma", "Times New Roman", "Trebuchet MS", "Verdana",
  "Book Antiqua", "Baskerville", "Franklin Gothic Medium", "Gill Sans", "Symbol",
];

export const FONT_SIZES = [
  "8", "9", "10", "11", "12", "14", "16", "18",
  "20", "22", "24", "28", "32", "36", "48", "64", "72",
];
