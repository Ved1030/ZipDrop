"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import type { Editor } from "@tiptap/react";
import {createPortal} from 'react-dom';
import WordMobileSheet from './WordMobileSheet';
import MobileWordFormat from './MobileWordFormat';
import AdvancedLayoutControls from './AdvancedLayoutControls';
import AdvancedDocumentSettings from './AdvancedDocumentSettings';
import TableControls from './TableControls';
import FormatMenu from './WordFormatMenu';
import { chooseImage } from '@/lib/editor/image-files';
import {askText,showMessage} from '@/lib/editor/dialogs';
import {openInsertPicker} from './InsertPickers';
import {openLinkEditor} from './EditorLinkUI';
import {WordDownloadMenu,type MenuAnchor} from './WordMenu';
import {FilePlus2,FolderOpen,Save,Download,Printer,Undo2,Redo2,MousePointer2,ImagePlus,Table2,Link2,Smile,Omega,Minus,Heading1,Heading2,Bold,Italic,Underline,Type,Search,MessageSquare,Check,X,ZoomIn,ZoomOut,HelpCircle,FileText,ChevronRight} from 'lucide-react';
function menuIcon(label:string){if(label.includes('New Document'))return FilePlus2;if(label==='Open File')return FolderOpen;if(/Rename|Save As/.test(label))return Save;if(label.startsWith('Download'))return Download;if(label==='Print')return Printer;if(label==='Undo')return Undo2;if(label==='Redo')return Redo2;if(label==='Select All')return MousePointer2;if(label==='Image')return ImagePlus;if(label==='Table')return Table2;if(label==='Link')return Link2;if(label==='Emoji')return Smile;if(label==='Special characters')return Omega;if(label==='Horizontal Rule')return Minus;if(label==='Heading 1')return Heading1;if(label==='Heading 2')return Heading2;if(label==='Bold')return Bold;if(label==='Italic')return Italic;if(label==='Underline')return Underline;if(/case|Formatting/.test(label))return Type;if(label==='Find and replace')return Search;if(/comment/.test(label))return MessageSquare;if(/Accept/.test(label))return Check;if(/Reject/.test(label))return X;if(label==='Zoom In')return ZoomIn;if(label==='Zoom Out')return ZoomOut;if(/Help|shortcuts/.test(label))return HelpCircle;return FileText;}
const shortcuts:Record<string,string>={'New Document':'','Undo':'Ctrl+Z','Redo':'Ctrl+Y','Bold':'Ctrl+B','Italic':'Ctrl+I','Underline':'Ctrl+U','Link':'Ctrl+K','Select All':'Ctrl+A','Print':'Ctrl+P','Find and replace':'Ctrl+F','Page Break':'Ctrl+Enter'};

const ITEMS = ["Layout", "File", "Edit", "Insert", "Format", "Tools", "View", "Help"];

interface MenuBarProps {
  actions?:import("react").ReactNode;
  editor: Editor | null;
  onNewDocument: () => void;
  onOpenFile: () => void;
  onDownload: (format: string) => void;
  onZoom: (delta: number) => void;
  onFindReplace: () => void;
  onRename?: () => void;
  onPrint?: () => void;
  onSaveAs?: () => void;
  onViewModeChange?:(mode:'single'|'multiple'|'reading')=>void;
}

export default function MenuBar({
  actions,
  editor,
  onNewDocument,
  onOpenFile,
  onDownload,
  onZoom,
  onFindReplace,
  onRename,
  onPrint,
  onSaveAs,
  onViewModeChange,
}: MenuBarProps) {
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [mobilePanel,setMobilePanel]=useState<string|null>(null);
  const closeMobile=useCallback(()=>setMobilePanel(null),[]);
  useEffect(()=>{const open=(event:Event)=>setMobilePanel((event as CustomEvent<string>).detail);window.addEventListener('zipdrop:mobile-word-menu',open);return()=>window.removeEventListener('zipdrop:mobile-word-menu',open);},[]);
  const [downloadAnchor,setDownloadAnchor]=useState<MenuAnchor|null>(null);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openMenu) return;
    const onDocClick = (e: MouseEvent) => {
      if((e.target as Element).closest('.zd-format-menu'))return;
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    const escape=(event:KeyboardEvent)=>{if(event.key==='Escape')setOpenMenu(null);};document.addEventListener('keydown',escape);
    return () => {document.removeEventListener("mousedown", onDocClick);document.removeEventListener('keydown',escape);};
  }, [openMenu]);

  const handleInsertImage = useCallback(() => {
    if (!editor) return;
    chooseImage(editor);
  }, [editor]);

  const handleInsertPageBreak = useCallback(() => {
    editor?.chain().focus().insertContent('<hr data-page-break="true">').run();
  }, [editor]);

  const menus: Record<string, { label: string; action: () => void }[]> = {
    File: [
      { label: "New Document", action: onNewDocument },
      { label: "Open File", action: onOpenFile },
      { label: "Rename document", action: () => onRename?.() },
      { label: "Save As…", action: () => onSaveAs?.() },
      { label: "Download", action: () => {const node=barRef.current?.querySelector<HTMLButtonElement>('[aria-label="Download"]');if(node)setDownloadAnchor(node.getBoundingClientRect());} },
      { label: "Print", action: () => onPrint?.() },
    ],
    Edit: [
      { label: "Undo", action: () => editor?.chain().focus().undo().run() },
      { label: "Redo", action: () => editor?.chain().focus().redo().run() },
      { label: "Select All", action: () => editor?.chain().focus().selectAll().run() },
    ],
    Insert: [
      { label: "Image", action: handleInsertImage },
      { label: "Table", action: () => openInsertPicker('table',barRef.current?.getBoundingClientRect()) },
      { label: "Link", action: () => openLinkEditor() },
      { label: "Emoji", action: () => openInsertPicker('emoji',barRef.current?.getBoundingClientRect()) },
      { label: "Special characters", action: () => openInsertPicker('symbols',barRef.current?.getBoundingClientRect()) },
      { label: "Horizontal Rule", action: () => editor?.chain().focus().setHorizontalRule().run() },
      { label: "Page Break", action: handleInsertPageBreak },
      ...[['Section break','breaks'],['Footnotes and endnotes','notes'],['Fields and contents','fields']].map(([label,panel])=>({label,action:()=>window.dispatchEvent(new CustomEvent('zipdrop:advanced-settings',{detail:{editor,panel}}))})),
      { label: "Table of contents", action: () => editor?.chain().focus().insertTableOfContents().run() },
    ],
    Format: [
      { label: "Bold", action: () => editor?.chain().focus().toggleBold().run() },
      { label: "Italic", action: () => editor?.chain().focus().toggleItalic().run() },
      { label: "Underline", action: () => editor?.chain().focus().toggleUnderline().run() },
      { label: "Heading 1", action: () => editor?.chain().focus().toggleHeading({ level: 1 }).run() },
      { label: "Heading 2", action: () => editor?.chain().focus().toggleHeading({ level: 2 }).run() },
      { label: "Clear Formatting", action: () => editor?.chain().focus().clearNodes().unsetAllMarks().run() },
      { label: "Uppercase selection", action: () => editor?.chain().focus().transformCase("upper").run() },
      { label: "Lowercase selection", action: () => editor?.chain().focus().transformCase("lower").run() },
      { label: "Title Case selection", action: () => editor?.chain().focus().transformCase("title").run() },
    ],
    Tools: [
      { label: "Find and replace", action: onFindReplace },
      { label: "Add comment", action: async () => {
        const text = await askText("Comment for selected text");
        if (text?.trim()) editor?.chain().focus().addComment({ commentText: text.trim() }).run();
      } },
      { label: "Edit comment", action: async () => {
        const text = await askText("Update selected comment");
        if (text?.trim()) editor?.chain().focus().editComment(text.trim()).run();
      } },
      { label: "Resolve comment", action: () => editor?.chain().focus().resolveComment().run() },
      { label: "Remove comment", action: () => editor?.chain().focus().removeComment().run() },
      { label: "Track insertion", action: () => editor?.chain().focus().markChange("insertion").run() },
      { label: "Track deletion", action: () => editor?.chain().focus().markChange("deletion").run() },
      { label: "Accept all changes", action: () => editor?.chain().focus().acceptAllChanges().run() },
      { label: "Reject all changes", action: () => editor?.chain().focus().rejectAllChanges().run() },
    ],
    View: [
      {label:'Single-page vertical view',action:()=>onViewModeChange?.('single')},
      {label:'Multiple-page side-by-side view',action:()=>onViewModeChange?.('multiple')},
      {label:'Distraction-free reading view',action:()=>onViewModeChange?.('reading')},
      { label: "Zoom In", action: () => onZoom(10) },
      { label: "Zoom Out", action: () => onZoom(-10) },
    ],
    Help: [
      { label: "Keyboard shortcuts", action: () => {void showMessage("Bold Ctrl+B · Italic Ctrl+I · Underline Ctrl+U · Link Ctrl+K · Undo Ctrl+Z · Redo Ctrl+Y · Find Ctrl+F · Save a copy Ctrl+S · Print Ctrl+P");} },
      { label: "Open Help Center", action: () => { window.location.href = "/help"; } },
    ],
  };

  const shellBg = "#ffffff";
  const shellBorder = "var(--border)";
  const textColor = "var(--text-primary)";
  const activeBg = "var(--teal-light)";
  const menuBg = "#ffffff";
  const hoverBg = "var(--teal-light)";

  const renderMenuItems = (items: { label: string; action: () => void }[]) =>
    items.map((m) => {const Icon=menuIcon(m.label);return (
      <button
        key={m.label}
        data-menu-group-start={/^(Download|Print|Heading 1|Uppercase selection|Track insertion|Horizontal Rule)$/.test(m.label)||undefined}
        aria-label={m.label}
        title={m.label+(shortcuts[m.label]?' ('+shortcuts[m.label]+')':'')}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          if(m.label!=='Download')setOpenMenu(null);
          if(m.label!=='Download')setMobilePanel(null);
          m.action();
        }}
        style={{
          display: "flex",alignItems:'center',gap:9,
          width: "100%",
          textAlign: "left",
          padding: "6px 10px",
          fontSize: 13,
          color: textColor,
          borderRadius: 3,
          border: "none",
          background: "none",
          cursor: "pointer",
          transition: "background 0.1s",
        }}
        onMouseEnter={(e) => (e.currentTarget.style.background = hoverBg)}
        onMouseLeave={(e) => (e.currentTarget.style.background = "none")}
      >
        <Icon size={16}/><span style={{flex:1}}>{m.label}</span>{shortcuts[m.label]&&<kbd style={{fontSize:10,color:'var(--text-muted)',fontFamily:'inherit'}}>{shortcuts[m.label]}</kbd>}{['Download','Table','Emoji','Special characters'].includes(m.label)&&<ChevronRight size={16}/>}
      </button>
    );});

  return (
    <div
      ref={barRef}
      id="menubar"
      onPointerDownCapture={event=>{if((event.target as Element).closest('.ed-format-menu-root,.ed-layout-menu-root,.ed-table-menu-root,.zd-word-actions'))setOpenMenu(null);}}
      style={{
        background: shellBg,
        borderBottom: `1px solid ${shellBorder}`,
        padding: "2px 12px",
        display: "flex",
        gap: 2,
        flexShrink: 0,
      }}
    >
      {mobilePanel&&createPortal(<WordMobileSheet title={mobilePanel} onClose={closeMobile}>
        {mobilePanel==='Format'?<MobileWordFormat editor={editor}/>:mobilePanel==='Layout'?<AdvancedLayoutControls editor={editor}/>:mobilePanel==='More'?<><button type="button" onClick={()=>{closeMobile();window.dispatchEvent(new CustomEvent('zipdrop:mobile-word-panel',{detail:'pages'}));}}><FileText size={16}/>Page thumbnails</button><button type="button" onClick={()=>{closeMobile();window.dispatchEvent(new CustomEvent('zipdrop:mobile-word-panel',{detail:'info'}));}}><FileText size={16}/>Document information</button>{['Edit','Tools','View','Help'].map(group=><section key={group}><h3>{group}</h3>{renderMenuItems(menus[group]||[])}</section>)}</>:renderMenuItems(menus[mobilePanel]||[])}
        {mobilePanel==='More'&&<section className="zd-mobile-advanced-format"><h3>Advanced formatting</h3><Type size={16}/><FormatMenu editor={editor}/></section>}
      </WordMobileSheet>,document.body)}
      <div className="ed-mobile-menu-root" style={{ position: "relative", display: "none", flex: 1, minWidth: 0 }}>
        <button
          type="button"
          id="ed-mobile-menu-trigger"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setOpenMenu(openMenu === "__mobile__" ? null : "__mobile__")}
          style={{
            display: "none",
            alignItems: "center",
            gap: 6,
            padding: "6px 10px",
            fontSize: 13,
            color: textColor,
            borderRadius: 4,
            border: "none",
            background: openMenu === "__mobile__" ? activeBg : "none",
            cursor: "pointer",
          }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="3" y1="6" x2="21" y2="6" />
            <line x1="3" y1="12" x2="21" y2="12" />
            <line x1="3" y1="18" x2="21" y2="18" />
          </svg>
          Menu
        </button>
        {openMenu === "__mobile__" && (
          <div
            className="ed-mobile-menu-panel zd-word-menu"
            style={{
              position: "absolute",
              top: "100%",
              left: 0,
              right: 0,
              maxHeight: "calc(100dvh - 140px)",
              overflowY: "auto",
              background: menuBg,
              border: `1px solid ${shellBorder}`,
              borderRadius: 4,
              boxShadow: "0 2px 8px rgba(var(--text-primary-rgb),0.10), 0 8px 24px rgba(var(--text-primary-rgb),0.06)",
              padding: 6,
              zIndex: 400,
            }}
          >
            <div className="zd-mobile-layout-menus"><FormatMenu editor={editor}/><AdvancedLayoutControls editor={editor}/></div>
            {ITEMS.filter((item) => menus[item]&&item!=='Format').map((item) => (
              <div key={item} style={{ marginBottom: 8 }}>
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    textTransform: "uppercase",
                    letterSpacing: 0.5,
                    color: "var(--text-muted)",
                    padding: "6px 10px 2px",
                  }}
                >
                  {item}
                </div>
                {renderMenuItems(menus[item])}
              </div>
            ))}
          </div>
        )}
      </div>
      {ITEMS.map((item) => item==='Format'?<FormatMenu key={item} editor={editor}/>:item==='Layout'?<AdvancedLayoutControls key={item} editor={editor}/>:(
        <div key={item} style={{ position: "relative" }}>
          <button
            className="menu-item"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setOpenMenu(openMenu === item ? null : item)}
            style={{
              padding: "5px 12px",
              fontSize: 13,
              color: textColor,
              borderRadius: 4,
              cursor: "pointer",
              border: "none",
              background: openMenu === item ? activeBg : "none",
              transition: "background 0.1s",
            }}
          >
            {item}
          </button>
          {openMenu === item && menus[item] && (
            <div
              className={`zd-word-menu ed-menu-dropdown${item === "View" || item === "Help" ? " ed-menu-dropdown-right" : ""}`}
              style={{
                position: "absolute",
                top: "100%",
                left: 0,
                minWidth: 190,
                background: menuBg,
                border: `1px solid ${shellBorder}`,
                borderRadius: 4,
                boxShadow: "0 2px 8px rgba(var(--text-primary-rgb),0.10), 0 8px 24px rgba(var(--text-primary-rgb),0.06)",
                padding: 4,
                zIndex: 400,
              }}
            >
              {renderMenuItems(menus[item])}
            </div>
          )}
        </div>
      ))}
      <TableControls editor={editor}/>
      <AdvancedDocumentSettings editor={editor}/>
      {actions}
      {downloadAnchor&&<WordDownloadMenu anchor={downloadAnchor} placement="side" onChoose={onDownload} onClose={()=>setDownloadAnchor(null)}/>}
    </div>
  );
}
