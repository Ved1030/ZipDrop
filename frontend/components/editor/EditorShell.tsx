"use client";

import { useState, useCallback, useEffect, useRef,useMemo } from "react";
import type { Editor } from "@tiptap/react";
import type { Extensions, JSONContent } from "@tiptap/core";
import type { ReactNode } from "react";
import type { Doc } from "yjs";
import dynamic from "next/dynamic";
import { isShareCode } from "@/lib/sharePolicy";
import type { DocumentLayout, PageInfo, PaginatedEditorHandle } from "@/lib/editor/paginated-types";
import EditorHeader from "./EditorHeader";
import Navbar from "@/components/Navbar";
import MobileEditorChrome from './MobileEditorChrome';
import MobileNavDrawer from '@/components/navbar/MobileNavDrawer';
import './mobile-editor.css';
import MenuBar from "./MenuBar";
import Toolbar from "./Toolbar";
import LeftSidebar from "./LeftSidebar";
import RightSidebar from "./RightSidebar";
import TipTapDocumentCanvas from "./TipTapDocumentCanvas";
import LegacyTipTapDocumentCanvas from "./LegacyTipTapDocumentCanvas";
import Stage01ADocumentCanvas from "./Stage01ADocumentCanvas";
import StatusBar from "./StatusBar";
import { readEditorRecoveryRecord, writeEditorRecovery, type RecoveryRecord,documentFingerprint,activeRecoveryKey,rememberActiveRecovery,RecoveryConflict } from "@/lib/editor/recovery";
import { printDocument } from '@/lib/editor/print';
import EditorDialogs from './EditorDialogs';
import EditorLinkUI from './EditorLinkUI';
import InsertPickers from './InsertPickers';
import TableSelectionUI from './TableSelectionUI';
import {askText,askConfirm,showMessage} from '@/lib/editor/dialogs';
import type { NativeImport, ImportNode } from "@/lib/editor/docx/types";
import {readSession, saveChangedDraft, sessionInput, publishDraftUrl, newSessionId} from '@/lib/editing-sessions';
import SaveDocumentDialog from './SaveDocumentDialog';
import { exportEditorDocx,legacyExportEnabled,safeDocumentName,saveExport,DOCX_MIME } from "@/lib/editor/docx/editor-export";
import { modelText } from "@/lib/editor/docx/export";
import CollaborationDialog from "@/components/collaboration/CollaborationDialog";
import { collaborationEnabled, readWorkspace } from "@/lib/collaboration/client";

const LiveController = dynamic(() => import("@/components/collaboration/CollaborativeEditor"), { ssr: false, loading: () => null });

export type EditorCollaboration = {
  doc: Doc; extensions: Extensions; status: string; locked: boolean;
  controls: (editor: Editor | null, layout: DocumentLayout) => ReactNode;
  openIndependent: (file?: File) => void;
  download: (format?: string) => void;
  share: () => void;
  filename?: string;
  rename?: (name:string) => void;
};
export type PrivateCollaborationSnapshot = {
  model:JSONContent; filename:string; layout:DocumentLayout; reason:string;
  source?:{original:ArrayBuffer|null;baseline:ImportNode|null;session:NativeImport|null};
};

interface EditorShellProps {
  collaboration?: EditorCollaboration;
  fileName: string;
  fileType: string;
  fileSize: string;
  initialContent: string;
  docxBuffer?: ArrayBuffer | null;
  nativeImport?: NativeImport | null;
  loadKey?: number;
  hasFileUrl: boolean;
  recipientCode?: string;
  /** Stable source identity used to isolate autosave/recovery between documents. */
  documentIdentity?: string;
  editingSessionId?: string;
  requireDraftName?: boolean;
  initialPrivateSnapshot?:PrivateCollaborationSnapshot;
  storageUnavailable?: boolean;
  onBack: () => void;
  onFileSelect: (file: File) => void;
  onRename?: (name: string) => void;
}

function countWords(html: string): number {
  const text = html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  return text ? text.split(/\s+/).length : 0;
}

function countChars(html: string): number {
  return html.replace(/<[^>]*>/g, "").length;
}

const AUTOSAVE_PREFIX = "zipdrop_editor_autosave_v2:";

const DEFAULT_LAYOUT: DocumentLayout = {
  pageSize: "A4",
  orientation: "portrait",
  margins: { top: 76, right: 76, bottom: 76, left: 76 },
  columns: 1,
  headerText: "",
  footerText: "",
  firstPageHeaderText: "",
  firstPageFooterText: "",
  showPageNumbers: false,
};

const EXPORT_PAGE_SIZES: Record<string, [number, number]> = {
  A3: [1123, 1587], A4: [794, 1123], A5: [559, 794], Letter: [816, 1056], Legal: [816, 1344],
};

function exportPageSize(layout: DocumentLayout): { pageWidth: number; pageHeight: number } {
  const base = layout.pageSize === "Custom"
    ? [layout.customWidth || 794, layout.customHeight || 1123] as [number, number]
    : EXPORT_PAGE_SIZES[layout.pageSize] || EXPORT_PAGE_SIZES.A4;
  return layout.orientation === "landscape"
    ? { pageWidth: base[1], pageHeight: base[0] }
    : { pageWidth: base[0], pageHeight: base[1] };
}

function identityHash(value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

function autosaveKey(fileName: string, fileType: string, documentIdentity?: string): string {
  const source = documentIdentity?.trim();
  const identity = source
    ? `${fileType || "doc"}:source-${identityHash(source)}`
    : `${fileType || "doc"}:name-${(fileName || "untitled").trim().toLowerCase().slice(0, 256)}`;
  return AUTOSAVE_PREFIX + encodeURIComponent(identity);
}


function readLayout(key: string): DocumentLayout {
  try {
    const raw = localStorage.getItem(`${key}:layout`);
    if (!raw) return DEFAULT_LAYOUT;
    return { ...DEFAULT_LAYOUT, ...JSON.parse(raw), margins: { ...DEFAULT_LAYOUT.margins, ...JSON.parse(raw).margins } };
  } catch {
    return DEFAULT_LAYOUT;
  }
}

export default function EditorShell({
  collaboration: externalCollaboration,
  fileName:sourceFileName,
  fileType:sourceFileType,
  fileSize,
  initialContent,
  docxBuffer = null,
  nativeImport = null,
  loadKey = 0,
  hasFileUrl,
  documentIdentity,
  editingSessionId:sourceSessionId,
  requireDraftName,
  initialPrivateSnapshot,
  storageUnavailable,
  onBack,
  onFileSelect,
  onRename:originalOnRename,
}: EditorShellProps) {
  const [privateSnapshot,setPrivateSnapshot]=useState(initialPrivateSnapshot);
  const [privatePending,setPrivatePending]=useState(false);
  const [privateSessionId,setPrivateSessionId]=useState(()=>initialPrivateSnapshot?newSessionId():undefined);
  const fileName=privateSnapshot?.filename||sourceFileName;
  const fileType=privateSnapshot?'docx':sourceFileType;
  const editingSessionId=privateSessionId||sourceSessionId;
  const onRename=useCallback((name:string)=>{
    if(privateSnapshot)setPrivateSnapshot(current=>current?{...current,filename:name}:current);
    else originalOnRename?.(name);
  },[privateSnapshot,originalOnRename]);
  const [embeddedCollaboration, setEmbeddedCollaboration] = useState<EditorCollaboration>();
  const [createdWorkspace, setCreatedWorkspace] = useState<{id:string; token:string}>();
  useEffect(()=>{
    const id=new URLSearchParams(window.location.search).get('live');
    if(!collaborationEnabled||!id||!/^[0-9a-f-]{36}$/i.test(id))return;
    let active=true;void readWorkspace(id).then(room=>{if(active&&room?.token&&!room.recoveryOnly)setCreatedWorkspace({id,token:room.token});}).catch(()=>{});
    return()=>{active=false;};
  },[]);
  const collaborationSource=useRef<PrivateCollaborationSnapshot['source']>(undefined);
  const [transitionNotice,setTransitionNotice]=useState(initialPrivateSnapshot?.reason==='ended'?'Collaboration ended successfully.':initialPrivateSnapshot?'Collaboration stopped. You are now editing a private copy.':'');
  const activatedLive = useRef(false);
  const activateLive = useCallback((value:EditorCollaboration) => {
    if (!activatedLive.current) {
      const source=(editorRef.current?.storage as unknown as {nativeImportAttributes?:PrivateCollaborationSnapshot['source']}|undefined)?.nativeImportAttributes;
      if(!collaborationSource.current&&source?.original)collaborationSource.current=source;
      activatedLive.current = true;
      setEditorInstance(null);
    }
    setEmbeddedCollaboration(value);
  }, []);
  const collaboration = externalCollaboration || embeddedCollaboration;
  const connection = useRef<{resolve:()=>void; reject:(error:Error)=>void; timer:ReturnType<typeof setTimeout>} | null>(null);
  const viewPosition = useRef<{top:number; left:number; windowY:number; windowX:number; from:number; to:number; previous:Editor} | null>(null);
  const connectCreated = useCallback((room:{id:string; token:string}) => {
    collaborationSource.current=(editorRef.current?.storage as unknown as {nativeImportAttributes?:PrivateCollaborationSnapshot['source']})?.nativeImportAttributes;
    const canvas = document.getElementById("editor-canvas");
    if (editorRef.current) viewPosition.current = {
      top:canvas?.scrollTop || 0, left:canvas?.scrollLeft || 0, windowY:window.scrollY, windowX:window.scrollX,
      from:editorRef.current.state.selection.from, to:editorRef.current.state.selection.to, previous:editorRef.current,
    };
    return new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        connection.current = null; setCreatedWorkspace(undefined);
        reject(new Error("Connection is taking too long. Retry to reconnect to this workspace."));
      }, 30000);
      connection.current = {resolve, reject, timer};
      setCreatedWorkspace(room);
    });
  }, []);
  const liveReady = useCallback(() => {
    const pending = connection.current;
    if (!pending) return;
    clearTimeout(pending.timer); connection.current = null;
    if(createdWorkspace&&window.location.pathname==='/editor'){
      const url=new URL(window.location.href);url.searchParams.set('live',createdWorkspace.id);
      window.history.replaceState(window.history.state,'',url);
    }
    setCollaborationOpen(false); pending.resolve();
  }, [createdWorkspace]);
  const liveFailed = useCallback((message:string) => {
    const pending = connection.current;
    if (!pending) return;
    clearTimeout(pending.timer); connection.current = null; setCreatedWorkspace(undefined);
    pending.reject(new Error(message));
  }, []);
  const editorReady = useCallback((next:Editor | null) => {
    if (next?.isDestroyed) return;
    setEditorInstance(next);
    const position = viewPosition.current;
    if (!next || !position || next === position.previous || next.isDestroyed) return;
    viewPosition.current = null;
    const max = next.state.doc.content.size;
    if (max > 1) next.commands.setTextSelection({from:Math.min(position.from,max-1),to:Math.min(position.to,max-1)});
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const canvas = document.getElementById("editor-canvas");
      if (canvas) { canvas.scrollTop = position.top; canvas.scrollLeft = position.left; }
      window.scrollTo(position.windowX, position.windowY);
    }));
  }, []);
  const [recoveryKey,setRecoveryKey]=useState('');
  const restoredHtml='';
  const [content, setContent] = useState(() => restoredHtml || initialContent);
  const [layout, setLayout] = useState<DocumentLayout>(() => initialPrivateSnapshot?.layout||readLayout(recoveryKey));
  const [pages, setPages] = useState<PageInfo[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [zoom, setZoom] = useState(100);
  const [viewMode,setViewMode]=useState<'single'|'multiple'|'reading'>('single');
  const [lastOutputSize,setLastOutputSize]=useState<number|null>(null);
  const openedAt=useRef(new Date());
  const [showRulers, setShowRulers] = useState(true);
  const [siteMenuOpen,setSiteMenuOpen]=useState(false);
  useEffect(()=>{const media=window.matchMedia('(max-width:1023px)');const fit=()=>{if(!media.matches)return;setShowRulers(false);const host=document.getElementById('editor-canvas');const width=exportPageSize(layout).pageWidth;setZoom(Math.max(20,Math.min(100,Math.floor(((host?.clientWidth||window.innerWidth)-40)/width*100))));};const frame=requestAnimationFrame(fit);window.addEventListener('resize',fit);window.addEventListener('zipdrop:mobile-word-fit',fit);return()=>{cancelAnimationFrame(frame);window.removeEventListener('resize',fit);window.removeEventListener('zipdrop:mobile-word-fit',fit);};},[layout]);
  useEffect(()=>{const open=(e:Event)=>{const panel=(e as CustomEvent<string>).detail;setPagesDrawerOpen(panel==='pages');setInfoDrawerOpen(panel==='info');};window.addEventListener('zipdrop:mobile-word-panel',open);return()=>window.removeEventListener('zipdrop:mobile-word-panel',open);},[]);
  const [showPageBreaks, setShowPageBreaks] = useState(true);
  const [activePage, setActivePage] = useState(0);
  const [spellCheck, setSpellCheck] = useState(true);
  const [recoveryReady,setRecoveryReady]=useState(false);
  const focusedDocument=useRef('');
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareCode, setShareCode] = useState("");
  const [shareLoading, setShareLoading] = useState(false);
  const [shareError,setShareError]=useState('');
  const shareAbort=useRef<AbortController|null>(null);
  const [shareResult, setShareResult] = useState<{ code: string; expiry?: string; link?: string } | null>(null);
  const [pagesDrawerOpen, setPagesDrawerOpen] = useState(false);
  const [infoDrawerOpen, setInfoDrawerOpen] = useState(false);
  const changeViewMode=useCallback((mode:'single'|'multiple'|'reading')=>{setViewMode(mode);setPagesDrawerOpen(false);setInfoDrawerOpen(false);},[]);
  const [editorInstance, setEditorInstance] = useState<Editor | null>(null);
  const [collaborationOpen, setCollaborationOpen] = useState(false);
  const [imageMessage,setImageMessage]=useState("");
  const [exportMessage,setExportMessage]=useState("");
  const [recoveryOffer,setRecoveryOffer]=useState<RecoveryRecord|null>(null);
  const [conflictReason,setConflictReason]=useState<string|null>(null);
  const [detachedSource,setDetachedSource]=useState(!!initialPrivateSnapshot);
  const [resumedType,setResumedType]=useState<string|null>(null);
  const [saveError,setSaveError]=useState(storageUnavailable?'Local storage is unavailable. Download a copy before leaving.':'');
  useEffect(()=>{const notice=(event:Event)=>setImageMessage((event as CustomEvent<string>).detail);window.addEventListener("zipdrop:image-notice",notice);return()=>window.removeEventListener("zipdrop:image-notice",notice);},[]);
  const [findReplaceOpen, setFindReplaceOpen] = useState(false);
  const [findText, setFindText] = useState("");
  const [replaceText, setReplaceText] = useState("");
  const [replaceStatus, setReplaceStatus] = useState("");
  const [legacyPagination, setLegacyPagination] = useState(false);
  const [stage01aPagination,setStage01aPagination]=useState(false);
  useEffect(()=>{setStage01aPagination(localStorage.getItem('zipdrop.pagination.stage01a')==='true');},[]);
  useEffect(()=>{setLegacyPagination(localStorage.getItem('zipdrop.pagination.rollback') === 'true');},[]);
  const WordCanvas = collaboration || privateSnapshot ? TipTapDocumentCanvas : legacyPagination ? LegacyTipTapDocumentCanvas : stage01aPagination ? Stage01ADocumentCanvas : TipTapDocumentCanvas;

  const canvasHandleRef = useRef<PaginatedEditorHandle>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveAsNameRef = useRef<string | null>(null);
  const pendingSaveRef=useRef<RecoveryRecord|null>(null);
  const namedDraft=useRef(false);
  const namingDismissed=useRef(false);
  const initialDraftState=useRef<{model:string;layout:string;name:string}|null>(null);
  const [namingOpen,setNamingOpen]=useState(false);
  const [namingBusy,setNamingBusy]=useState(false);
  const [namingError,setNamingError]=useState('');
  const currentLayoutRef=useRef(layout);currentLayoutRef.current=layout;
  const currentNameRef=useRef(fileName);currentNameRef.current=fileName;
  const saveGeneration=useRef(0);
  const recoveryHold=useRef(true);
  const editorRef=useRef(editorInstance);editorRef.current=editorInstance;
  const finishLive=useCallback((snapshot:PrivateCollaborationSnapshot)=>{
    const editor=editorRef.current, canvas=document.getElementById('editor-canvas');
    if(editor&&!editor.isDestroyed)viewPosition.current={top:canvas?.scrollTop||0,left:canvas?.scrollLeft||0,
      windowY:window.scrollY,windowX:window.scrollX,from:editor.state.selection.from,to:editor.state.selection.to,previous:editor};
    const id=newSessionId();
    setPrivateSnapshot({...snapshot,filename:snapshot.filename.replace(/\.[^.]+$/,'')+'.docx',source:collaborationSource.current||snapshot.source});setPrivateSessionId(id);
    setDetachedSource(true);setRecoveryKey(autosaveKey(snapshot.filename,'docx',id));setRecoveryReady(false);
    setLastSaved(null);setEditorInstance(null);setEmbeddedCollaboration(undefined);setCreatedWorkspace(undefined);
    activatedLive.current=false;handoffPrompted.current=false;collaborationSource.current=undefined;
    window.history.replaceState(window.history.state,'','/editor?type=word');
    setTransitionNotice(snapshot.reason==='ended'?'Collaboration ended successfully.':'Collaboration stopped. You are now editing a private copy.');
  },[]);
  useEffect(()=>{if(!transitionNotice)return;const timer=setTimeout(()=>setTransitionNotice(''),5000);return()=>clearTimeout(timer);},[transitionNotice]);
  const keyRef=useRef(recoveryKey);keyRef.current=recoveryKey;
  const sourceRef=useRef({fileName,fileType,documentIdentity,docxBuffer,initialContent});sourceRef.current={fileName,fileType,documentIdentity,docxBuffer,initialContent};
  const sourceHash=useRef<string|undefined>(undefined),revision=useRef(0),writer=useRef(crypto.randomUUID()),localEdits=useRef(false);
  const persist=useCallback(async(record:RecoveryRecord)=>{
    if(collaboration)return false;
    if(!keyRef.current)return false;
    const current=editorRef.current;
    if(current&&!current.isDestroyed&&record.key===keyRef.current){const storage=(current.storage as unknown as {nativeImportAttributes?:{original:ArrayBuffer|null;baseline:RecoveryRecord['baseline']}}).nativeImportAttributes;record={...record,model:current.getJSON(),original:storage?.original,baseline:storage?.baseline};}
    record={...record,sourceFingerprint:sourceHash.current,writer:writer.current,baseTimestamp:revision.current};
    const generation=++saveGeneration.current;
    if(!namedDraft.current)return false;
    setIsSaving(true);
    let saved=false;try{if(editingSessionId){
      const original=record.original||sourceRef.current.docxBuffer;
      const source=original?new Blob([original],{type:DOCX_MIME}):undefined;
      await saveChangedDraft(sessionInput(editingSessionId,'word',record.fileName,DOCX_MIME,source),record);
      if(window.location.pathname.startsWith('/collaboration/'))
        window.history.replaceState(window.history.state,'','/editor?type=word&session='+editingSessionId);
      else publishDraftUrl(editingSessionId);
      saved=true;
    }else saved=await writeEditorRecovery(record);}catch(error){if(error instanceof RecoveryConflict){recoveryHold.current=true;setRecoveryOffer(error.latest);setConflictReason(error.message);setSaveError(error.message);setIsSaving(false);return false;}if(editingSessionId){setSaveError(error instanceof Error?error.message:'Unable to save locally.');setIsSaving(false);return false;}}
    if(!saved){try{localStorage.setItem(record.key,JSON.stringify({...record,original:undefined,baseline:undefined}));saved=!record.original;}catch{/* Keep dirty state and expose failure. */}}
    if(generation!==saveGeneration.current)return saved;
    if(saved){revision.current=record.timestamp;rememberActiveRecovery(record.key);pendingSaveRef.current=null;setPrivatePending(false);setIsSaving(false);setSaveError('');setLastSaved(new Date());}
    else{setSaveError('Local recovery could not be saved. Download a copy before leaving.');setIsSaving(true);}
    return saved;
  },[editingSessionId,collaboration]);
  const sourceDates=useMemo(()=>{const source=nativeImport?.parts['docProps/core.xml'];if(!source)return {};const xml=new DOMParser().parseFromString(source,'application/xml');const read=(key:string)=>{const raw=xml.getElementsByTagNameNS('*',key)[0]?.textContent,date=raw?new Date(raw):null;return date&&!Number.isNaN(date.getTime())?date:undefined;};return {created:read('created'),modified:read('modified')};},[nativeImport]);
  const createdAt=(sourceDates.created||openedAt.current).toLocaleString();

  const externalIdentity=hasFileUrl?documentIdentity:undefined;
  useEffect(()=>{let active=true;
    if(privateSnapshot&&editingSessionId){setRecoveryKey(autosaveKey(privateSnapshot.filename,'docx',editingSessionId));return;}
    if(detachedSource||collaboration)return;recoveryHold.current=true;localEdits.current=false;
    const source=sourceRef.current;
    void (async()=>{const fingerprint=source.docxBuffer?await documentFingerprint(source.docxBuffer):source.initialContent?await documentFingerprint(source.initialContent):undefined;if(!active)return;
      sourceHash.current=fingerprint;revision.current=0;
      const key=hasFileUrl?autosaveKey(source.fileName,source.fileType,source.documentIdentity):fingerprint?autosaveKey(source.fileName,source.fileType,`file:${source.fileName}:${fingerprint}`):activeRecoveryKey()||`${AUTOSAVE_PREFIX}draft-${crypto.randomUUID()}`;
      setRecoveryKey(key);
    })().catch(()=>{if(active){setSaveError('Local recovery could not be initialized. Download a copy before leaving.');setIsSaving(false);}});
    return()=>{active=false;};
  },[docxBuffer,initialContent,loadKey,hasFileUrl,externalIdentity,detachedSource,collaboration,privateSnapshot,editingSessionId]);

  useEffect(() => {
    if(!recoveryKey||collaboration)return;
    let active = true;
    namedDraft.current=false;namingDismissed.current=false;initialDraftState.current=null;
    setRecoveryReady(false);
    recoveryHold.current=true;
    void (async()=>{let saved=editingSessionId?(await readSession<RecoveryRecord>(editingSessionId))?.draft||null:await readEditorRecoveryRecord(recoveryKey);const source=sourceRef.current;
      // Migrate an older record only after proving it belongs to these exact bytes.
      if(!saved&&source.docxBuffer&&sourceHash.current){const legacyKey=autosaveKey(source.fileName,source.fileType,source.documentIdentity);if(legacyKey!==recoveryKey){const legacy=await readEditorRecoveryRecord(legacyKey);if(legacy?.original&&await documentFingerprint(legacy.original)===sourceHash.current)saved={...legacy,key:recoveryKey};}}
      return saved;
    })().then((saved) => {
      if(!active)return;
      namedDraft.current=!!saved;
      recoveryHold.current=!!saved;
      if(saved){revision.current=saved.timestamp;if(saveTimerRef.current)clearTimeout(saveTimerRef.current);setRecoveryOffer(saved);}
      else{setRecoveryReady(true);setRecoveryOffer(null);if(pendingSaveRef.current){pendingSaveRef.current={...pendingSaveRef.current,key:recoveryKey};void persist(pendingSaveRef.current);}}
    }).catch(()=>{if(active){recoveryHold.current=false;setRecoveryReady(true);setSaveError('Local recovery is unavailable. Download a copy before leaving.');setIsSaving(false);}});
    return () => { active = false; };
  }, [recoveryKey,persist,editingSessionId,collaboration]);


  const pageCount = pages.length;
  const plainText=editorInstance?.state.doc.textBetween(0,editorInstance.state.doc.content.size,'\n','')||'';
  const words=editorInstance?(plainText.trim()?plainText.trim().split(/\s+/).length:0):countWords(content);
  const chars=useMemo(()=>{const value=plainText.replace(/\n/g,'');return editorInstance?(typeof Intl.Segmenter==='function'?Array.from(new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(value)).length:Array.from(value).length):countChars(content);},[plainText,editorInstance,content]);

  const handleContentChange = useCallback(
    (html: string, nextLayout?: DocumentLayout, nextName?:string) => {
      setContent(html);
      setLastOutputSize(null);
      if(collaboration)return;
      if(!localEdits.current&&!nextLayout&&!nextName)return;
      const model=editorRef.current?.getJSON();
      if(initialDraftState.current && model &&
        JSON.stringify(model)===initialDraftState.current.model &&
        JSON.stringify(nextLayout||currentLayoutRef.current)===initialDraftState.current.layout &&
        (nextName||currentNameRef.current)===initialDraftState.current.name && !namedDraft.current) {
        if(saveTimerRef.current)clearTimeout(saveTimerRef.current);
        pendingSaveRef.current=null;setIsSaving(false);return;
      }
      setIsSaving(false);
      saveGeneration.current++;
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      const storage=(editorInstance?.storage as unknown as {nativeImportAttributes?:{original:ArrayBuffer|null;baseline:RecoveryRecord['baseline']}})?.nativeImportAttributes;
      const record:RecoveryRecord={key:recoveryKey,fileName:nextName||fileName,fileType,content:html,layout:nextLayout||layout,timestamp:Date.now(),model:editorInstance?.getJSON(),original:storage?.original,baseline:storage?.baseline};
      pendingSaveRef.current=record;
      saveTimerRef.current = setTimeout(() => {
        if(!namedDraft.current){setIsSaving(false);if(!namingDismissed.current)setNamingOpen(true);return;}
        if(!recoveryHold.current||(editingSessionId&&recoveryReady))void persist(record);
      }, 1200);
    },
    [fileName, fileType, recoveryKey, layout,editorInstance,persist,editingSessionId,recoveryReady,collaboration]
  );
  const handoffPrompted=useRef(false);
  useEffect(()=>{
    if(!(requireDraftName||privateSnapshot)||!recoveryReady||!editorInstance||collaboration||namedDraft.current||handoffPrompted.current)return;
    handoffPrompted.current=true;
    const storage=(editorInstance.storage as unknown as {nativeImportAttributes?:{original:ArrayBuffer|null;baseline:RecoveryRecord['baseline']}}).nativeImportAttributes;
    pendingSaveRef.current={key:recoveryKey,fileName,fileType,content:editorInstance.getHTML(),layout:currentLayoutRef.current,
      timestamp:Date.now(),model:editorInstance.getJSON(),original:storage?.original,baseline:storage?.baseline};
    if(privateSnapshot){namingDismissed.current=true;setPrivatePending(true);setIsSaving(false);}
    else setNamingOpen(true);
  },[requireDraftName,privateSnapshot,recoveryReady,editorInstance,collaboration,recoveryKey,fileName,fileType]);
  useEffect(()=>{if(!editorInstance)return;const changed=({transaction}:{transaction:import('@tiptap/pm/state').Transaction})=>{
    if(transaction.docChanged&&transaction.getMeta('addToHistory')!==false&&!transaction.getMeta('preventUpdate')){
      initialDraftState.current ||= {model:JSON.stringify(transaction.before.toJSON()),layout:JSON.stringify(currentLayoutRef.current),name:currentNameRef.current};
      localEdits.current=true;
    }
  };editorInstance.on('transaction',changed);return()=>{editorInstance.off('transaction',changed);};},[editorInstance]);

  const layoutSaveRef=useRef<((next:DocumentLayout)=>void)|null>(null);
  layoutSaveRef.current=editorInstance&&recoveryReady?(next)=>handleContentChange(editorInstance.getHTML(),next):null;
  const handleLayoutChange = useCallback((next: DocumentLayout, userInitiated=true) => {
    if(JSON.stringify(next)===JSON.stringify(currentLayoutRef.current))return;
    if(userInitiated&&!collaboration&&editorRef.current){
      initialDraftState.current ||= {model:JSON.stringify(editorRef.current.getJSON()),layout:JSON.stringify(currentLayoutRef.current),name:currentNameRef.current};
      localEdits.current=true;
    }
    setLayout(next);
    if(collaboration){
      const meta=collaboration.doc.getMap('meta');
      if(JSON.stringify(meta.get('layoutData'))!==JSON.stringify(next)) meta.set('layoutData',next);
      return;
    }
    if(userInitiated)layoutSaveRef.current?.(next);
  }, [collaboration]);

  const collaborationDoc=collaboration?.doc;
  useEffect(()=>{
    if(!collaborationDoc)return;
    const meta=collaborationDoc.getMap('meta');
    const apply=()=>{const next=meta.get('layoutData') as DocumentLayout|undefined;if(next)setLayout(next);};
    apply();meta.observe(apply);return()=>meta.unobserve(apply);
  },[collaborationDoc]);
  useEffect(()=>{if(editorInstance&&collaboration)editorInstance.setEditable(!collaboration.locked,false);},[editorInstance,collaboration]);

  useEffect(()=>{
    // The collaborative document already contains the imported layout.
    // Reapplying the private import on each collaboration update creates
    // a metadata feedback loop between participants.
    const section=nativeImport?.sections[0];if(!section||detachedSource||collaboration)return;
    handleLayoutChange({...DEFAULT_LAYOUT,pageSize:"Custom",orientation:section.orientation,
      customWidth:section.orientation==="landscape"?section.height:section.width,
      customHeight:section.orientation==="landscape"?section.width:section.height,
      margins:section.margins,columns:1},false);
  },[nativeImport,handleLayoutChange,detachedSource,collaboration]);

  const handleReplaceAll = useCallback(() => {
    const query = findText;
    if (!editorInstance || !query) { setReplaceStatus("Enter text to find."); return; }
    const ranges: Array<{ from: number; to: number }> = [];
    editorInstance.state.doc.descendants((node, position) => {
      if (!node.isText || !node.text) return;
      let offset = 0;
      while (true) {
        const index = node.text.indexOf(query, offset);
        if (index < 0) break;
        ranges.push({ from: position + index, to: position + index + query.length });
        offset = index + query.length;
      }
    });
    if (!ranges.length) { setReplaceStatus("No matches found."); return; }
    const transaction = editorInstance.state.tr;
    [...ranges].reverse().forEach(({ from, to }) => transaction.insertText(replaceText, from, to));
    editorInstance.view.dispatch(transaction);
    setReplaceStatus(`${ranges.length} replacement${ranges.length === 1 ? "" : "s"} applied.`);
  }, [editorInstance, findText, replaceText]);

  useEffect(() => {
    const flush=()=>{const record=pendingSaveRef.current;if(!record||recoveryHold.current||!namedDraft.current)return;void persist(record);if(!editingSessionId)try{localStorage.setItem(record.key,JSON.stringify({...record,original:undefined,baseline:undefined}));}catch{/* Keep the browser leave warning. */}};
    const hidden=()=>{if(document.visibilityState==='hidden')flush();};
    window.addEventListener('pagehide',flush);window.addEventListener('beforeunload',flush);document.addEventListener('visibilitychange',hidden);
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      flush();window.removeEventListener('pagehide',flush);window.removeEventListener('beforeunload',flush);document.removeEventListener('visibilitychange',hidden);
    };
  }, [persist,editingSessionId]);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if(!pendingSaveRef.current&&!saveError)return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isSaving,saveError]);

  useEffect(()=>{
    const guard=(event:MouseEvent)=>{
      const link=(event.target as Element|null)?.closest('a[href]') as HTMLAnchorElement|null;
      if(!pendingSaveRef.current||!link||link.target==='_blank'||event.ctrlKey||event.metaKey||event.shiftKey)return;
      if(!window.confirm('You have unsaved changes. Leave the editor?')){event.preventDefault();event.stopImmediatePropagation();}
    };
    document.addEventListener('click',guard,true);return()=>document.removeEventListener('click',guard,true);
  },[]);

  const confirmDocumentName=async(name:string)=>{
    const pending=pendingSaveRef.current;
    if(!pending)return;
    setNamingBusy(true);setNamingError('');
    namedDraft.current=true;
    const record={...pending,fileName:name,content:editorRef.current?.getHTML()||pending.content,layout:currentLayoutRef.current,timestamp:Date.now()};
    const saved=await persist(record);
    if(saved){onRename?.(name);namingDismissed.current=false;setNamingOpen(false);}
    else{namedDraft.current=false;setNamingError('Could not save locally. Please try again.');}
    setNamingBusy(false);
  };

  const handleStartBlank = useCallback(async () => {
    if(editorInstance?.state.doc.textContent&&!await askConfirm('Start a new document? Download a copy first if you need the current document.'))return;
    if(collaboration){collaboration.openIndependent();return;}
    if(pendingSaveRef.current&&!namedDraft.current){if(!window.confirm('Your changes are not saved locally. Discard them and start a new document?'))return;pendingSaveRef.current=null;}
    if(pendingSaveRef.current&&!recoveryHold.current&&!await persist(pendingSaveRef.current))return;
    if(editingSessionId){window.location.assign('/editor?type=word');return;}
    const key=`${AUTOSAVE_PREFIX}draft-${crypto.randomUUID()}`;sourceHash.current=undefined;revision.current=0;setDetachedSource(true);setResumedType('docx');setRecoveryKey(key);rememberActiveRecovery(key,true);
    const url=new URL(location.href);['fileUrl','filename','transfer','code'].forEach(name=>url.searchParams.delete(name));url.searchParams.set('type','word');history.replaceState({...history.state,zipdropWordRecovery:key},'',url.pathname+url.search);
    onRename?.('Untitled document.docx');openedAt.current=new Date();setLayout(DEFAULT_LAYOUT);
    setContent("");
    setPages([]);
    setActivePage(0);
    recoveryHold.current=false;setRecoveryOffer(null);
    if(editorInstance){const storage=(editorInstance.storage as unknown as {nativeImportAttributes:{original:null;session:null;baseline:null}}).nativeImportAttributes;storage.original=null;storage.session=null;storage.baseline=null;editorInstance.view.dispatch(editorInstance.state.tr.setDocAttribute('layoutData',null).setDocAttribute('importMetadata',null));}
    canvasHandleRef.current?.setHTML("<p></p>");
    requestAnimationFrame(()=>canvasHandleRef.current?.focus("start"));
  }, [editorInstance,persist,onRename,editingSessionId,collaboration]);

  const restoreRecovery=useCallback(async()=>{
    const record=recoveryOffer;if(!record||!editorInstance)return;
    if(conflictReason&&localEdits.current&&pendingSaveRef.current){const own={...pendingSaveRef.current,key:`${recoveryKey}:revision:${Date.now()}`,writer:writer.current};if(!await writeEditorRecovery(own).catch(()=>false)){setSaveError('Could not preserve this tab’s edits. Download a copy before restoring.');return;}}
    sourceHash.current=record.sourceFingerprint||(record.original?await documentFingerprint(record.original):sourceHash.current);
    recoveryHold.current=false;
    if(record.model){try{const model=editorInstance.schema.nodeFromJSON(record.model);model.check();editorInstance.chain().setMeta('addToHistory',false).setContent(model.toJSON(),{emitUpdate:false}).run();let tr=editorInstance.state.tr;for(const [key,value]of Object.entries(model.attrs))tr=tr.setDocAttribute(key,value);editorInstance.view.dispatch(tr.setMeta('addToHistory',false));
      const storage=(editorInstance.storage as unknown as {nativeImportAttributes:{original:ArrayBuffer|null;baseline:RecoveryRecord['baseline'];session:NativeImport|null}}).nativeImportAttributes;storage.original=record.original||null;storage.baseline=record.baseline;storage.session=null;
    }catch{setSaveError('This recovery model cannot be restored. The saved record is retained.');recoveryHold.current=true;return;}}
    else{canvasHandleRef.current?.setHTML(record.content);}
    if(record.layout)setLayout(record.layout);setRecoveryOffer(null);setConflictReason(null);setSaveError('');setIsSaving(false);setLastSaved(new Date(record.timestamp));setRecoveryReady(true);setContent(editorInstance.getHTML());revision.current=record.timestamp;localEdits.current=false;
    if(!hasFileUrl){onRename?.(record.fileName);setResumedType(record.fileType);}
    if(saveTimerRef.current)clearTimeout(saveTimerRef.current);pendingSaveRef.current=null;canvasHandleRef.current?.requestReflow();rememberActiveRecovery(record.key,true);
  },[recoveryOffer,editorInstance,conflictReason,recoveryKey,hasFileUrl,onRename]);
  useEffect(()=>{
    if(!recoveryOffer||!editorInstance||conflictReason)return;
    let active=true;
    // Restoring a model can synchronously update Tiptap's React node views.
    queueMicrotask(()=>{if(!active||editorInstance.isDestroyed)return;void(async()=>{
      const savedHash=recoveryOffer.sourceFingerprint||(recoveryOffer.original?await documentFingerprint(recoveryOffer.original):undefined);
      if(!active||editorInstance.isDestroyed)return;
      if((sourceHash.current&&savedHash&&sourceHash.current!==savedHash)||localEdits.current){const reason='The opened document and its local draft have different versions. Both can be retained.';setConflictReason(reason);setSaveError(reason);setIsSaving(false);return;}
      await restoreRecovery();
    })();});
    return()=>{active=false;};
  },[recoveryOffer,editorInstance,conflictReason,restoreRecovery]);
  useEffect(()=>{if(!editorInstance||!recoveryReady||!recoveryKey||hasFileUrl||docxBuffer||focusedDocument.current===recoveryKey)return;focusedDocument.current=recoveryKey;const frame=requestAnimationFrame(()=>{if(!editorInstance.isDestroyed)editorInstance.commands.focus();});return()=>cancelAnimationFrame(frame);},[editorInstance,recoveryReady,recoveryKey,hasFileUrl,docxBuffer]);
  const keepCurrentVersion=async()=>{if(!editorInstance||!recoveryOffer)return;revision.current=recoveryOffer.timestamp;recoveryHold.current=false;const record:RecoveryRecord={key:recoveryKey,fileName,fileType,content:editorInstance.getHTML(),layout,model:editorInstance.getJSON(),timestamp:Date.now(),preservePrevious:true};setConflictReason(null);setRecoveryOffer(null);setRecoveryReady(true);await persist(record);};

  const handleScrollToEnd = useCallback(() => {
    if (pageCount > 0) canvasHandleRef.current?.scrollToPage(pageCount - 1);
    canvasHandleRef.current?.focus("end");
  }, [pageCount]);

const handleDownload = useCallback(async (format?: string) => {
    const html = canvasHandleRef.current?.getHTML() || content;
    const name = (saveAsNameRef.current || fileName).replace(/\.[^.]+$/, "") || "document";
    const fmt = format || resumedType || fileType || "docx";
    if(collaboration&&!['docx','txt','html'].includes(fmt)&&
      !await askConfirm('This export sends the document to the conversion service outside the collaboration session. Continue?'))return;
    const page = exportPageSize(layout);

    if(editorInstance&&(!legacyExportEnabled()||collaboration)){
      try{
        const safeName=safeDocumentName(saveAsNameRef.current||fileName);
        if(fmt==="txt"){saveExport(new Blob([modelText(editorInstance.getJSON())],{type:"text/plain;charset=utf-8"}),safeName+".txt");return;}
        if(fmt==="html"){saveExport(new Blob([`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${safeName.replace(/[&<>]/g,"")}</title></head><body>${editorInstance.getHTML()}</body></html>`],{type:"text/html;charset=utf-8"}),safeName+".html");return;}
        if(["docx","pdf","doc","odt","rtf"].includes(fmt)){
          const result=await exportEditorDocx(editorInstance,layout,safeName);setLastOutputSize(result.bytes.length);setExportMessage(`${result.mode} export${result.warnings.length?": "+result.warnings.join(" "):" completed."}`);
          let blob=new Blob([new Uint8Array(result.bytes)],{type:DOCX_MIME});
          if(fmt!=="docx"){const form=new FormData();form.append("file",blob,safeName+".docx");form.append("format",fmt);const response=await fetch("/api/editor/export-convert",{method:"POST",body:form});if(!response.ok)throw new Error((await response.json().catch(()=>({}))).error||"Document conversion failed.");blob=await response.blob();}
          saveExport(blob,safeName+"."+fmt);return;
        }
      }catch(error){setExportMessage(error instanceof Error?error.message:"Native export failed. The original document was not modified.");return;}
    }

    if (fmt === "docx" || fmt === "doc") {
      try {
        const res = await fetch("/api/convert-to-docx", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            html: html,
            filename: name,
            styles: {
              defaultFont: "Calibri",
              fontSize: 11,
              lineHeight: 1.7,
              pageWidth: page.pageWidth,
              pageHeight: page.pageHeight,
              margins: layout.margins,
              headerText: layout.headerText,
              footerText: layout.footerText,
              showPageNumbers: layout.showPageNumbers,
            },
          }),
        });
        if (!res.ok) throw new Error("Conversion failed");
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = name + ".docx";
        a.click();
        URL.revokeObjectURL(url);
      } catch (err) {
        console.error("DOCX conversion failed:", err);
        void showMessage("Download failed. Please try again.");
      }
    } else if (fmt === "pdf") {
      try {
        const docxRes = await fetch("/api/convert-to-docx", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ html, filename: name, styles: {
            defaultFont: "Calibri", fontSize: 11, lineHeight: 1.7,
            pageWidth: page.pageWidth, pageHeight: page.pageHeight, margins: layout.margins, headerText: layout.headerText, footerText: layout.footerText,
            showPageNumbers: layout.showPageNumbers,
          } }),
        });
        if (!docxRes.ok) throw new Error("Could not prepare the document for PDF export");
        const form = new FormData();
        form.append("file", await docxRes.blob(), `${name}.docx`);
        const pdfRes = await fetch("/api/convert/word-to-pdf", { method: "POST", body: form });
        if (!pdfRes.ok) {
          const detail = await pdfRes.json().catch(() => null);
          throw new Error(detail?.error || "PDF conversion failed");
        }
        const blob = await pdfRes.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${name}.pdf`;
        a.click();
        URL.revokeObjectURL(url);
      } catch (err) {
        console.error("PDF export failed:", err);
        void showMessage(err instanceof Error ? err.message : "PDF export failed. Please try again.");
      }
    } else if (fmt === "txt") {
      const text = html.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").replace(/&/g, "&").replace(/</g, "<").replace(/>/g, ">");
      const blob = new Blob([text], { type: "text/plain" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = name + ".txt";
      a.click();
    } else if (fmt === "md") {
      let md = html;
      md = md.replace(/<h1[^>]*>(.*?)<\/h1>/g, "# $1\n\n");
      md = md.replace(/<h2[^>]*>(.*?)<\/h2>/g, "## $1\n\n");
      md = md.replace(/<h3[^>]*>(.*?)<\/h3>/g, "### $1\n\n");
      md = md.replace(/<strong>(.*?)<\/strong>/g, "**$1**");
      md = md.replace(/<em>(.*?)<\/em>/g, "*$1*");
      md = md.replace(/<p>(.*?)<\/p>/g, "$1\n\n");
      md = md.replace(/<br\s*\/?>/g, "\n");
      md = md.replace(/<li>(.*?)<\/li>/g, "- $1\n");
      md = md.replace(/<[^>]+>/g, "");
      md = md.replace(/&nbsp;/g, " ").replace(/&/g, "&");
      const blob = new Blob([md.trim()], { type: "text/markdown" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = name + ".md";
      a.click();
    } else {
      const blob = new Blob([html], { type: "text/html" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = name + ".html";
      a.click();
    }
  }, [fileName, fileType, content, layout,editorInstance,resumedType,collaboration]);

  const handleRename = useCallback(async () => {
    const current = (collaboration?.filename || fileName).replace(/\.[^.]+$/, "");
    const next = (await askText("Rename document", current))?.trim();
    if (next && next !== current) {
      const name=`${next}.${fileType || "docx"}`;
      (collaboration?.rename || onRename)?.(name);
      if(!collaboration&&editorRef.current){
        initialDraftState.current ||= {model:JSON.stringify(editorRef.current.getJSON()),layout:JSON.stringify(currentLayoutRef.current),name:currentNameRef.current};
        localEdits.current=true;handleContentChange(editorRef.current.getHTML(),undefined,name);
      }
    }
  }, [fileName, fileType, onRename, collaboration,handleContentChange]);

  const handleSaveAs = useCallback(async () => {
    const current = (collaboration?.filename || fileName).replace(/\.[^.]+$/, "");
    const next = (await askText("Save a copy as", current))?.trim();
    if (!next) return;
    saveAsNameRef.current = next;
    void handleDownload(fileType === "txt" ? "txt" : "docx").finally(() => { saveAsNameRef.current = null; });
  }, [fileName, fileType, handleDownload,collaboration?.filename]);

  const handlePrint=useCallback(()=>{if(editorInstance)void printDocument(editorInstance).catch(error=>setExportMessage(error instanceof Error?error.message:'Printing failed.'));},[editorInstance]);
  useEffect(()=>{const shortcuts=(event:KeyboardEvent)=>{
    if(event.key==='Escape'){setFindReplaceOpen(false);shareAbort.current?.abort();setShareModalOpen(false);return;}
    if(!(event.ctrlKey||event.metaKey)||event.altKey)return;
    const key=event.key.toLowerCase();
    if(key==='s'){event.preventDefault();void handleDownload('docx');}
    if(key==='p'){event.preventDefault();handlePrint();}
    if(key==='f'){event.preventDefault();setFindReplaceOpen(true);}
  };document.addEventListener('keydown',shortcuts);return()=>document.removeEventListener('keydown',shortcuts);},[handleDownload,handlePrint]);

  const handleShareEdited = useCallback(async () => {
    if (shareCode && !isShareCode(shareCode)) return;
    if(collaboration&&!await askConfirm('Sharing creates a separate file on the ZipDrop sharing service. Continue?'))return;
    setShareLoading(true);
    setShareError('');shareAbort.current?.abort();const controller=new AbortController();shareAbort.current=controller;const timer=setTimeout(()=>controller.abort(),55000);
    try {
      const html = canvasHandleRef.current?.getHTML() || content;
      let res: Response;
      if(editorInstance&&(!legacyExportEnabled()||collaboration)){
        const result=await exportEditorDocx(editorInstance,layout,fileName);setExportMessage(result.warnings.join(" "));
        const form=new FormData();form.append("file",new Blob([new Uint8Array(result.bytes)],{type:DOCX_MIME}),safeDocumentName(fileName)+"-edited.docx");if(shareCode)form.append("recipientCode",shareCode);
        res=await fetch("/api/share-edited",{method:"POST",body:form,signal:controller.signal});
      } else if (process.env.NEXT_PUBLIC_ZIPDROP_CLOUDFLARE === "1") {
        const filename = (fileName || "document").replace(/\.[^.]+$/, "") + "-edited.docx";
        const docx = await fetch("/api/convert-to-docx", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ html, filename }),
        });
        if (!docx.ok) throw new Error("Could not generate the edited document");
        const form = new FormData();
        form.append("file", await docx.blob(), filename);
        if (shareCode) form.append("recipientCode", shareCode);
        res = await fetch("https://api.getzipdrop.com/resend", { method: "POST", body: form });
      } else {
        res = await fetch("/api/share-edited", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ html, filename: fileName, recipientCode: shareCode || undefined }),
        });
      }
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Share failed");
      }
      const data = await res.json();
      if(!isShareCode(data.code))throw new Error('The sharing service returned an invalid code. Your document is unchanged.');
      const sharedPath=data.files?.[0]?.file_url;
      const fileLink=typeof sharedPath==='string'&&/^\/download\/[A-Za-z0-9]{4}\/\d+$/.test(sharedPath)?new URL(sharedPath,process.env.NEXT_PUBLIC_API_URL||window.location.origin).href:'';
      setShareResult({
        code: data.code,
        expiry: data.expiry || "Expiry provided by the sharing service",
        link: /^https?:\/\//i.test(data.downloadUrl||data.link||fileLink)?(data.downloadUrl||data.link||fileLink):"",
      });
    } catch (err) {
      if(shareAbort.current===controller)setShareError(controller.signal.aborted?'Sharing was cancelled or timed out. Your document is unchanged.':
        err instanceof Error && err.message
          ? err.message
          : "Failed to share. Make sure the backend is running."
      );
    } finally {
      clearTimeout(timer);
      if(shareAbort.current===controller)setShareLoading(false);
    }
  }, [shareCode, fileName, content,editorInstance,layout,collaboration]);

  const handleOpenFile = useCallback(async () => {
    if(collaboration){
      if(!await askConfirm('Open an independent document? The shared workspace will remain unchanged.'))return;
      const input=document.createElement('input');input.type='file';input.accept='.docx,.doc,.txt,.md,.rtf,.odt,.html';
      input.onchange=()=>{const file=input.files?.[0];if(file)collaboration.openIndependent(file);};input.click();return;
    }
    if(pendingSaveRef.current&&!recoveryHold.current){if(!await persist(pendingSaveRef.current)&&!await askConfirm('Local recovery could not be saved. Download a copy before opening another document. Continue anyway?'))return;}
    else if((isSaving||saveError)&&!await askConfirm('Local recovery is still pending. Open another document anyway?'))return;
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".docx,.doc,.txt,.md,.rtf,.odt,.html";
    input.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (file) {
        setPrivateSnapshot(undefined);setPrivateSessionId(undefined);setDetachedSource(false);
        pendingSaveRef.current=null;handoffPrompted.current=false;onFileSelect(file);
      }
    };
    input.click();
  }, [onFileSelect,isSaving,saveError,persist,collaboration]);

  return (
    <div
      className="zd-editor-shell"
      data-word-view={viewMode}
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100dvh",
        background: "var(--editor-workspace)",
        color: "var(--text-primary)",
        fontFamily: "var(--font-sans)",
        overflow: "hidden",
      }}
    >
      <EditorDialogs/><EditorLinkUI editor={editorInstance}/><InsertPickers editor={editorInstance}/><TableSelectionUI editor={editorInstance} enabled={viewMode==='single'}/>
      {viewMode==='reading'&&<div className="zd-reading-controls"><button type="button" className="zd-exit-reading" onClick={()=>changeViewMode('single')}>Return to editing</button><button type="button" className="zd-exit-reading" onClick={()=>setPagesDrawerOpen(v=>!v)}>Pages</button></div>}
      <Navbar/>
      <MobileNavDrawer open={siteMenuOpen} onClose={()=>setSiteMenuOpen(false)}/>
      <MobileEditorChrome onOpen={handleOpenFile} kind="Word" currentDraftId={editingSessionId} onSiteMenu={()=>setSiteMenuOpen(true)} name={collaboration?.filename||fileName||'Untitled.docx'} status={collaboration?.status||(saveError?'Save failed':isSaving?'Saving locally...':pendingSaveRef.current?'Unsaved changes':lastSaved?'Saved locally':'No unsaved changes')} tabs={['File','Format','Insert','Layout','More']} onSelect={tab=>window.dispatchEvent(new CustomEvent('zipdrop:mobile-word-menu',{detail:tab}))} onBack={()=>{if(!pendingSaveRef.current||window.confirm('You have unsaved changes. Leave the editor?'))onBack();}} onDownload={()=>collaboration?collaboration.download():void handleDownload()} onShare={()=>{if(collaboration){collaboration.share();return;}setShareCode('');setShareResult(null);setShareModalOpen(true);}} collaborationControls={collaboration?.controls(editorInstance,layout)} onCollaborate={!collaboration&&collaborationEnabled&&editorInstance?()=>setCollaborationOpen(true):undefined}/>

      <MenuBar
        actions={<EditorHeader
        fileName={collaboration?.filename || fileName}
        currentDraftId={editingSessionId}
        isSaving={isSaving}
        hasSaved={!!lastSaved}
        hasChanges={!!pendingSaveRef.current||privatePending}
        collaborationStatus={collaboration?.status}
        collaborationControls={collaboration?.controls(editorInstance,layout)}
        saveError={saveError}
        onSaveStatusClick={()=>{if(!namedDraft.current&&pendingSaveRef.current){setNamingOpen(true);return;}if(saveError&&!conflictReason){void askConfirm(saveError+' Download a copy now?').then(yes=>{if(yes)void handleDownload();});}}}
        onBack={async()=>{if((!pendingSaveRef.current&&!isSaving&&!saveError)||await askConfirm('Local recovery is still pending. Leave the editor anyway?'))onBack();}}
        onDownload={collaboration?.download || handleDownload}
        onOpenFile={handleOpenFile}
        onCollaborate={!collaboration&&collaborationEnabled&&editorInstance?()=>setCollaborationOpen(true):undefined}
        onShareEdited={() => {
          if(collaboration){collaboration.share();return;}
          setShareCode("");
          setShareResult(null);
          setShareModalOpen(true);
        }}
        onTogglePages={() => {
          setInfoDrawerOpen(false);
          setPagesDrawerOpen((open) => !open);
        }}
        onToggleInfo={() => {
          setPagesDrawerOpen(false);
          setInfoDrawerOpen((open) => !open);
        }}
      />}
        onViewModeChange={changeViewMode}
        editor={editorInstance}
        onNewDocument={handleStartBlank}
        onOpenFile={handleOpenFile}
        onDownload={(format) => collaboration ? collaboration.download(format) : handleDownload(format)}
        onFindReplace={() => { setReplaceStatus(""); setFindReplaceOpen(true); }}
        onRename={handleRename}
        onSaveAs={handleSaveAs}
        onPrint={handlePrint}
        onZoom={(delta) => setZoom((z) => Math.min(Math.max(z + delta, 50), 200))}
      />
      <Toolbar editor={editorInstance} showRulers={showRulers} />
      {namingDismissed.current&&!namedDraft.current&&pendingSaveRef.current&&<button type="button" onClick={()=>setNamingOpen(true)}>Save locally</button>}
      {namingOpen&&!collaboration&&<SaveDocumentDialog
        suggestion={(fileName||'').replace(/\.docx$/i,'').replace(/^Untitled(?: document)?$/i,'')}
        busy={namingBusy} error={namingError} onSave={name=>void confirmDocumentName(name)}
        onDismiss={()=>{namingDismissed.current=true;setNamingOpen(false);setNamingError('');setIsSaving(false);}}/>}
      {!collaboration && collaborationEnabled && collaborationOpen && editorInstance && <CollaborationDialog
        filename={fileName || "Untitled.docx"} getSnapshot={async()=>({schema:editorInstance.schema,json:editorInstance.getJSON(),layout,
          sourceId:documentIdentity || editingSessionId,privateSessionId:editingSessionId})}
        onCreated={connectCreated}
        onClose={()=>setCollaborationOpen(false)}/>}
      {createdWorkspace && <LiveController id={createdWorkspace.id} created={createdWorkspace}
        embedded={{editor:editorInstance,layout,onChange:activateLive,onReady:liveReady,onFailure:liveFailed,onStopped:finishLive}}/>}
      {transitionNotice&&<div role="status" style={{padding:'6px 12px',fontSize:13,background:'var(--teal-light)'}}>{transitionNotice}</div>}
      {exportMessage&&<div role="status" style={{padding:"5px 12px",fontSize:12,background:"var(--teal-light)",display:"flex",justifyContent:"space-between"}}>{exportMessage}<button aria-label="Dismiss export notice" onClick={()=>setExportMessage("")}>×</button></div>}
      {imageMessage&&<div role="alert" style={{padding:"6px 12px",fontSize:12,background:"var(--teal-light)",display:"flex",justifyContent:"space-between"}}>{imageMessage}<button onClick={()=>setImageMessage("")} aria-label="Dismiss image notice">×</button></div>}

      <div style={{ flex: 1, display: "flex", overflow: "hidden", minWidth: 0 }}>
        <LeftSidebar
          pages={pages}
          activePage={activePage}
          onPageSelect={(index) => canvasHandleRef.current?.scrollToPage(index)}
          onScrollToEnd={handleScrollToEnd}
          mobileOpen={pagesDrawerOpen}
          onClose={() => setPagesDrawerOpen(false)}
        />
        <WordCanvas
          {...(collaboration?{collaborationExtensions:collaboration.extensions}:{})}
          {...(privateSnapshot&&!collaboration?{initialModel:privateSnapshot.model,privateSource:privateSnapshot.source}:{})}
          ref={canvasHandleRef}
          initialHtml={detachedSource?'':restoredHtml || initialContent}
          docxBuffer={detachedSource?null:docxBuffer}
          nativeImport={detachedSource?null:nativeImport}
          loadKey={loadKey}
          zoom={zoom}
          spellCheck={spellCheck}
          layout={layout}
          showPageBreaks={showPageBreaks}
          viewMode={viewMode}
          onViewModeChange={changeViewMode}
          onEditorReady={editorReady}
          onPagesChange={setPages}
          onActivePageChange={setActivePage}
          onContentChange={handleContentChange}
        />
        <RightSidebar
          nativeLayout={!legacyPagination&&!stage01aPagination}
          importReport={detachedSource?undefined:nativeImport?.report}
          info={{
            fileName:collaboration?.filename || fileName,
            fileType: resumedType || fileType || "DOCX",
            fileSize: lastOutputSize===null?(fileSize||'Not exported yet'):`${lastOutputSize.toLocaleString()} B`,
            sizeLabel:lastOutputSize===null?'Source file size':'Last export size',
            pageCount,
            wordCount: words,
            charCount: chars,
            createdAt: createdAt,
            modifiedAt: lastSaved
              ? lastSaved.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })
              : (sourceDates.modified||openedAt.current).toLocaleString(),
          }}
          showRulers={showRulers}
          showPageBreaks={showPageBreaks}
          spellCheck={spellCheck}
          onToggleRulers={() => setShowRulers(!showRulers)}
          onTogglePageBreaks={() => setShowPageBreaks(!showPageBreaks)}
          onToggleSpellCheck={() => {
            setSpellCheck(!spellCheck);
            editorInstance?.setOptions({
              editorProps: { attributes: { spellcheck: String(!spellCheck) } },
            });
          }}
          layout={layout}
          onLayoutChange={handleLayoutChange}
          mobileOpen={infoDrawerOpen}
          onClose={() => setInfoDrawerOpen(false)}
        />
      </div>

      <StatusBar
        viewMode={viewMode}
        onViewModeChange={changeViewMode}
        pageCount={pageCount}
        activePage={activePage}
        wordCount={words}
        charCount={chars}
        zoom={zoom}
        onZoomChange={setZoom}
        spellCheck={spellCheck}
      />


      {conflictReason&&recoveryOffer&&<div className="zd-editor-dialog-backdrop" role="dialog" aria-modal="true" aria-label="Document version conflict"><div className="zd-editor-dialog"><h3>Document version conflict</h3><p>{conflictReason}</p><p>Choose the version to continue editing. The other version is retained locally.</p><div className="zd-editor-dialog-actions"><button type="button" onClick={keepCurrentVersion}>Keep current version</button><button type="button" className="primary" onClick={restoreRecovery}>Restore local draft</button></div></div></div>}
      {findReplaceOpen && (
        <div className="zd-editor-dialog-backdrop" role="dialog" aria-modal="true" aria-label="Find and replace" onClick={() => setFindReplaceOpen(false)}>
          <div className="zd-editor-dialog" onClick={(event) => event.stopPropagation()}>
            <h3>Find and replace</h3>
            <label>Find<input value={findText} onChange={(event) => setFindText(event.target.value)} autoFocus /></label>
            <label>Replace with<input value={replaceText} onChange={(event) => setReplaceText(event.target.value)} /></label>
            {replaceStatus && <p className="zd-editor-dialog-status">{replaceStatus}</p>}
            <div className="zd-editor-dialog-actions"><button type="button" onClick={() => setFindReplaceOpen(false)}>Close</button><button type="button" className="primary" onClick={handleReplaceAll}>Replace all</button></div>
          </div>
        </div>
      )}

      {/* Share Edited Copy Modal */}
      {shareModalOpen && (
        <div
          className="zd-share-overlay"
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(var(--text-primary-rgb),0.30)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 200,
          }}
          onClick={() => !shareLoading && setShareModalOpen(false)}
        >
          <div
            className="zd-share-card"
            style={{
              background: "var(--bg-card)",
              border: "1px solid var(--border)",
              borderRadius: 12,
              padding: 32,
              width: 400,
              maxWidth: "90vw",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {!shareResult ? (
              <>
                <h3 style={{ fontSize: 16, fontWeight: 600, color: "var(--text-primary)", marginBottom: 6 }}>
                  Share Edited Copy
                </h3>
              {shareError&&<p role="alert" style={{fontSize:12,color:'var(--text-primary)'}}>{shareError}</p>}
              <p style={{ fontSize: 13, color: "var(--text-secondary)", marginBottom: 20 }}>
                  Upload your edited version and generate a new share code. The original file is never overwritten.
                </p>
                <label style={{ display: "block", fontSize: 12, color: "var(--text-secondary)", marginBottom: 6 }}>
                  Optional 4-character share code
                </label>
                <input
                  type="text"
                  value={shareCode}
                  onChange={(e) => { if (/^[A-Z0-9]{0,4}$/.test(e.target.value)) setShareCode(e.target.value); }}
                  maxLength={4}
                  placeholder="Generate automatically"
                  style={{
                    width: "100%",
                    padding: "10px 12px",
                    background: "var(--bg-card)",
                    border: "1px solid var(--border)",
                    borderRadius: 6,
                    color: "var(--text-primary)",
                    fontSize: 14,
                    fontFamily: "monospace",
                    letterSpacing: 4,
                    outline: "none",
                    marginBottom: 16,
                  }}
                />
                <div className="zd-share-actions" style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
                  <button
                    onClick={() => {shareAbort.current?.abort();setShareModalOpen(false);}}
                    style={{
                      padding: "8px 16px",
                      background: "var(--bg-card)",
                      border: "1px solid var(--border)",
                      borderRadius: 6,
                      color: "var(--text-secondary)",
                      fontSize: 13,
                      cursor: "pointer",
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleShareEdited}
                    disabled={shareLoading || Boolean(shareCode && !isShareCode(shareCode))}
                    style={{
                      padding: "8px 20px",
                      background: !shareCode || isShareCode(shareCode) ? "var(--primary-teal)" : "var(--border)",
                      border: "none",
                      borderRadius: 6,
                      color: !shareCode || isShareCode(shareCode) ? "#FFFFFF" : "var(--text-muted)",
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: !shareCode || isShareCode(shareCode) ? "pointer" : "not-allowed",
                    }}
                  >
                    {shareLoading ? "Uploading..." : "Share"}
                  </button>
                </div>
              </>
            ) : (
              <>
                <h3 style={{ fontSize: 16, fontWeight: 600, color: "var(--primary-teal)", marginBottom: 12 }}>
                  Shared Successfully
                </h3>
                <div style={{ background: "var(--editor-workspace)", borderRadius: 8, padding: 16, marginBottom: 16 }}>
                  <div className="zd-share-info-row" style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                    <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>Share Code</span>
                    <span style={{ fontSize: 16, fontWeight: 700, color: "var(--primary-teal)", fontFamily: "monospace", letterSpacing: 2 }}>
                      {shareResult.code}
                    </span>
                  </div>
                  <div className="zd-share-info-row" style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                    <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>Expires</span>
                    <span style={{ fontSize: 12, color: "var(--text-primary)" }}>{shareResult.expiry}</span>
                  </div>
                  {shareResult.link && (
                    <div className="zd-share-info-row" style={{ display: "flex", justifyContent: "space-between" }}>
                      <span style={{ fontSize: 12, color: "var(--text-secondary)" }}>Download Link</span>
                      <a aria-label="Download edited file" href={shareResult.link} target="_blank" rel="noopener" style={{ fontSize: 12, color: "var(--primary-teal)" }}>
                        Open
                      </a>
                    </div>
                  )}
                </div>
                <button
                  onClick={() => setShareModalOpen(false)}
                  style={{
                    width: "100%",
                    padding: "10px",
                    background: "var(--primary-teal)",
                    border: "none",
                    borderRadius: 6,
                    color: "#FFFFFF",
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Done
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
