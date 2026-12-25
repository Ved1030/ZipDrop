"use client";
import MeasuredRuler from "./MeasuredRuler";
import CellFillColor from './CellFillColor';

import { useCallback, useEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import {
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  List,
  ListOrdered,
  CheckSquare,
  TableIcon,
  Image as ImageIcon,
  Link,
  Minus,
  Code,
  Undo2,
  Redo2,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Highlighter,
  RemoveFormatting,
  Indent,
  Outdent,
  MoreHorizontal,
  CaseUpper,
  CaseLower,
  Type,
  ImagePlus,
} from "lucide-react";
import { FontPicker, FontSizePicker, useEditorFonts } from "./FontControls";
import { chooseImage } from "@/lib/editor/image-files";
import {openLinkEditor} from './EditorLinkUI';
import {openInsertPicker} from './InsertPickers';
import {askText} from '@/lib/editor/dialogs';

interface ToolbarProps {
  editor: Editor | null;
  showRulers: boolean;
}

type ChainWithIndent = ReturnType<Editor["chain"]> & {
  indent: () => { run: () => boolean };
  outdent: () => { run: () => boolean };
};
type ChainWithImage = ReturnType<Editor["chain"]> & { setImageWidth: (width: string) => { run: () => boolean } };

function Btn({
  active,
  onClick,
  title,
  children,
  style: btnStyle,
  disabled,
}: {
  active?: boolean;
  onClick: () => void;
  title: string;
  children: React.ReactNode;
  style?: React.CSSProperties;
  disabled?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      onMouseDown={(e) => e.preventDefault()}
      title={title}
      aria-label={title}
      disabled={disabled}
      className="tb"
      style={{
        width: 32,
        height: 32,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        border: "none",
        background: active ? "var(--teal-light)" : "none",
        borderRadius: 4,
        cursor: disabled ? "not-allowed" : "pointer",
        fontSize: 14,
        color: disabled ? "#AAB6BF" : active ? "var(--primary-teal)" : "var(--text-primary)",
        transition: "all 0.1s",
        opacity: disabled ? 0.4 : 1,
        ...btnStyle,
      }}
    >
      {children}
    </button>
  );
}

function Sep() {
  return <div className="ed-toolbar-sep" style={{ width: 1, height: 22, background: "var(--border)", margin: "0 4px" }} />;
}

function Sel({
  value,
  onChange,
  options,
  width,
  title,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  width?: string;
  title: string;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="tb-sel"
      title={title}
      aria-label={title}
      style={{
        height: 30,
        border: "1px solid var(--border)",
        borderRadius: 4,
        fontSize: 13,
        padding: "0 6px",
        background: "#ffffff",
        color: "var(--text-primary)",
        cursor: "pointer",
        outline: "none",
        width: width || 100,
      }}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export default function Toolbar({ editor, showRulers }: ToolbarProps) {
  useEditorFonts(editor);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!moreOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    const escape=(event:KeyboardEvent)=>{if(event.key==='Escape')setMoreOpen(false);};document.addEventListener('keydown',escape);
    return () => {document.removeEventListener("mousedown", onDocClick);document.removeEventListener('keydown',escape);};
  }, [moreOpen]);

  const handleInsertLink = useCallback(() => {
    if (!editor) return;
    openLinkEditor();
  }, [editor]);

  const handleInsertTable = useCallback(() => {
    if (!editor) return;
    openInsertPicker('table',document.querySelector('[title="Insert table"]')?.getBoundingClientRect());
  }, [editor]);

  const handleInsertImage = useCallback(() => {
    if (!editor) return;
    chooseImage(editor);
  }, [editor]);

  const handleInsertCodeBlock = useCallback(() => {
    if (!editor) return;
    editor.chain().focus().toggleCode().run();
  }, [editor]);

  if (!editor || editor.isDestroyed) return null;

  const primaryActions = (
    <>
      <Btn
        onClick={() => editor.chain().focus().undo().run()}
        disabled={!editor.can().undo()}
        title="Undo"
      >
        <Undo2 size={16} />
      </Btn>
      <Btn
        onClick={() => editor.chain().focus().redo().run()}
        disabled={!editor.can().redo()}
        title="Redo"
      >
        <Redo2 size={16} />
      </Btn>
      <Sep />
      <FontPicker editor={editor} />
      <FontSizePicker editor={editor} />
      <CellFillColor editor={editor}/>
      <Sep />
      <Btn active={editor.isActive("bold")} onClick={() => editor.chain().focus().toggleBold().run()} title="Bold (Ctrl+B)">
        <Bold size={16} />
      </Btn>
      <Btn active={editor.isActive("italic")} onClick={() => editor.chain().focus().toggleItalic().run()} title="Italic (Ctrl+I)">
        <Italic size={16} />
      </Btn>
      <Btn active={editor.isActive("underline")} onClick={() => editor.chain().focus().toggleUnderline().run()} title="Underline (Ctrl+U)">
        <Underline size={16} />
      </Btn>
      <Sep />
      <Btn active={editor.isActive("bulletList")} onClick={() => editor.chain().focus().toggleBulletList().run()} title="Bullet list">
        <List size={16} />
      </Btn>
      <Btn active={editor.isActive("orderedList")} onClick={() => editor.chain().focus().toggleOrderedList().run()} title="Numbered list">
        <ListOrdered size={16} />
      </Btn>
    </>
  );

  const secondaryActions = (
    <>
      <label
        title="Text color"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 2,
          padding: "0 4px",
          cursor: "pointer",
          fontSize: 13,
          color: "var(--text-primary)",
        }}
      >
        A
        <input
          type="color"
          value={editor.getAttributes("textStyle").color || "#000000"}
          onChange={(e) => editor.chain().focus().setColor(e.target.value).run()}
          aria-label="Text color"
          style={{ width: 20, height: 20, border: "none", borderRadius: 3, cursor: "pointer", padding: 0, background: "none" }}
        />
      </label>
      <Btn active={editor.isActive("highlight")} onClick={() => editor.chain().focus().toggleHighlight().run()} title="Highlight">
        <Highlighter size={16} />
      </Btn>
      <input
        type="color"
        defaultValue="#fff1a8"
        onChange={(e) => editor.chain().focus().setHighlight({ color: e.target.value }).run()}
        aria-label="Highlight color"
        title="Highlight color"
        style={{ width: 20, height: 20, border: "none", padding: 0, background: "none", cursor: "pointer" }}
      />
      <Sep />
      <Btn active={editor.isActive("strike")} onClick={() => editor.chain().focus().toggleStrike().run()} title="Strikethrough">
        <Strikethrough size={16} />
      </Btn>
      <Btn active={editor.isActive("superscript")} onClick={() => editor.chain().focus().toggleSuperscript().run()} title="Superscript" style={{ fontSize: 11 }}>
        X&#178;
      </Btn>
      <Btn active={editor.isActive("subscript")} onClick={() => editor.chain().focus().toggleSubscript().run()} title="Subscript" style={{ fontSize: 11 }}>
        X&#8322;
      </Btn>
      <Btn onClick={() => editor.chain().focus().clearNodes().unsetAllMarks().run()} title="Clear formatting">
        <RemoveFormatting size={16} />
      </Btn>
      <Btn onClick={() => editor.chain().focus().transformCase("upper").run()} title="Uppercase selection"><CaseUpper size={16} /></Btn>
      <Btn onClick={() => editor.chain().focus().transformCase("lower").run()} title="Lowercase selection"><CaseLower size={16} /></Btn>
      <Btn onClick={() => editor.chain().focus().transformCase("title").run()} title="Title Case selection"><Type size={16} /></Btn>
      <Sep />
      <Btn active={editor.isActive("textAlign", { align: "left" })} onClick={() => editor.chain().focus().setTextAlign("left").run()} title="Align left">
        <AlignLeft size={16} />
      </Btn>
      <Btn active={editor.isActive("textAlign", { align: "center" })} onClick={() => editor.chain().focus().setTextAlign("center").run()} title="Center">
        <AlignCenter size={16} />
      </Btn>
      <Btn active={editor.isActive("textAlign", { align: "right" })} onClick={() => editor.chain().focus().setTextAlign("right").run()} title="Align right">
        <AlignRight size={16} />
      </Btn>
      <Btn active={editor.isActive("textAlign", { align: "justify" })} onClick={() => editor.chain().focus().setTextAlign("justify").run()} title="Justify">
        <AlignJustify size={16} />
      </Btn>
      <Sep />
      <Btn active={editor.isActive("taskList")} onClick={() => editor.chain().focus().toggleTaskList().run()} title="Checklist">
        <CheckSquare size={16} />
      </Btn>
      <Btn onClick={() => (editor.chain().focus() as ChainWithIndent).indent().run()} title="Increase indent">
        <Indent size={16} />
      </Btn>
      <Btn onClick={() => (editor.chain().focus() as ChainWithIndent).outdent().run()} title="Decrease indent">
        <Outdent size={16} />
      </Btn>
      <Sep />
      <Btn active={editor.isActive("code")} onClick={handleInsertCodeBlock} title="Inline code">
        <Code size={16} />
      </Btn>
      <Btn onClick={() => editor.chain().focus().setHorizontalRule().run()} title="Horizontal rule">
        <Minus size={16} />
      </Btn>
      <Sep />
      <Btn onClick={handleInsertTable} title="Insert table">
        <TableIcon size={16} />
      </Btn>
      <Btn onClick={handleInsertImage} title="Insert image">
        <ImageIcon size={16} />
      </Btn>
      <Btn disabled={!editor.isActive("image")} onClick={async () => {
        const width = await askText("Image width in pixels", String(editor.getAttributes("image").width || 420));
        if (width && /^\d+$/.test(width)) (editor.chain().focus() as ChainWithImage).setImageWidth(width).run();
      }} title="Resize selected image"><ImagePlus size={16} /></Btn>
      <Btn onClick={handleInsertLink} title="Insert link">
        <Link size={16} />
      </Btn>
      <Btn disabled={!editor.isActive("link")} onClick={() => editor.chain().focus().unsetLink().run()} title="Remove link"><Link size={16} /></Btn>
      <Sep />
      <Sel value={editor.getAttributes("paragraph").lineHeight || "1.7"} onChange={(v) => editor.chain().focus().setParagraphLayout({ lineHeight: v }).run()} options={["1.0", "1.15", "1.5", "1.7", "2.0"].map((value) => ({ value, label: `Line ${value}` }))} width="80px" title="Line spacing" />
      <Sel value={String(editor.getAttributes("paragraph").spaceAfter || "10")} onChange={(v) => editor.chain().focus().setParagraphLayout({ spaceAfter: v }).run()} options={["0", "6", "10", "16", "24"].map((value) => ({ value, label: `After ${value}` }))} width="82px" title="Paragraph spacing after" />
    </>
  );

  return (
    <>
      <div
        id="toolbar"
        style={{
          background: "var(--bg-card)",
          borderBottom: "1px solid var(--border)",
          padding: "5px 12px",
          display: "flex",
          alignItems: "center",
          gap: 2,
          flexWrap: "wrap",
          flexShrink: 0,
        }}
      >
        <div className="ed-toolbar-primary" style={{ display: "flex", alignItems: "center", gap: 2 }}>
          {primaryActions}
        </div>
        <div className="ed-toolbar-secondary" style={{ display: "flex", alignItems: "center", gap: 2 }}>
          {secondaryActions}
        </div>
        <div className="ed-toolbar-more" ref={moreRef} style={{ display: "none", position: "relative", marginLeft: "auto" }}>
          <button
            type="button"
            id="ed-toolbar-more-btn"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setMoreOpen((open) => !open)}
            aria-label="More formatting options"
            aria-expanded={moreOpen}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 4,
              padding: "6px 8px",
              border: "1px solid var(--border)",
              borderRadius: 4,
              background: moreOpen ? "var(--teal-light)" : "var(--bg-card)",
              color: "var(--text-primary)",
              fontSize: 12,
              cursor: "pointer",
            }}
          >
            <MoreHorizontal size={16} />
            More
          </button>
          {moreOpen && (
            <div
              id="ed-toolbar-more-panel"
              style={{
                position: "absolute",
                top: "calc(100% + 4px)",
                right: 0,
                width: "min(280px, calc(100vw - 16px))",
                maxHeight: "60dvh",
                overflowY: "auto",
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                gap: 2,
                padding: 8,
                background: "var(--bg-card)",
                border: "1px solid var(--border)",
                borderRadius: 6,
                boxShadow: "0 2px 8px rgba(var(--text-primary-rgb),0.10), 0 8px 24px rgba(var(--text-primary-rgb),0.06)",
                zIndex: 400,
              }}
            >
              {secondaryActions}
            </div>
          )}
        </div>
      </div>

      {showRulers && <MeasuredRuler />}
    </>
  );
}
