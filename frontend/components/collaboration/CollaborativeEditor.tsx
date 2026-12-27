"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Extension, type JSONContent } from "@tiptap/core";
import { type Editor } from "@tiptap/react";
import Collaboration from "@tiptap/extension-collaboration";
import { yCursorPlugin, yXmlFragmentToProsemirrorJSON } from "@tiptap/y-tiptap";
import { Users, Settings, X, Copy, Download, LogOut, ShieldAlert } from "lucide-react";
import Navbar from "@/components/Navbar";
import EditorShell, { type EditorCollaboration, type PrivateCollaborationSnapshot } from "@/components/editor/EditorShell";
import type { DocumentLayout } from "@/lib/editor/paginated-types";
import { DOCX_MIME, exportEditorDocx, safeDocumentName, saveExport } from "@/lib/editor/docx/editor-export";
import { modelText } from "@/lib/editor/docx/export";
import { newSessionId, stageEditingSession, sessionInput } from "@/lib/editing-sessions";
import { forgetWorkspace } from "@/lib/collaboration/client";
import { useWorkspace } from "@/lib/collaboration/use-workspace";
import { collaborationMetadata } from "@/lib/collaboration/document-metadata";
import styles from "./collaboration.module.css";

function avatarLabel(name: string) {
  return /^Guest (\d+)$/.exec(name)?.[1] || name.slice(0, 1);
}

function ExpiryCountdown({ expiresAt }: { expiresAt: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  if (!expiresAt) return <p>Expires soon</p>;
  const seconds = Math.max(0, Math.floor((Date.parse(expiresAt) - now) / 1000));
  return <p>Expires in {Math.floor(seconds / 3600)}h {Math.floor(seconds / 60) % 60}m {seconds % 60}s</p>;
}

type Embedded = {
  editor: Editor | null; layout: DocumentLayout;
  onChange: (value: EditorCollaboration) => void;
  onReady: () => void; onFailure: (message: string) => void;
  onStopped: (snapshot:PrivateCollaborationSnapshot) => void;
};

export default function CollaborativeEditor({ id, created, embedded }: {
  id: string; created?: { id: string; token: string }; embedded?: Embedded;
}) {
  const room = useWorkspace(id, created);
  const connectionState = useRef({status:room.status, locked:room.locked});
  connectionState.current = {status:room.status, locked:room.locked};
  const router = useRouter();
  const [panel, setPanel] = useState(!!embedded);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [privateSnapshot,setPrivateSnapshot]=useState<PrivateCollaborationSnapshot>();
  const stoppedHandled=useRef(false);
  const running = useRef(false);
  const [sharedName, setSharedName] = useState("");
  const currentEditor = useRef<Editor | null>(null);
  const currentLayout = useRef<DocumentLayout | undefined>(undefined);
  const doc = room.session?.doc;
  useEffect(() => {
    if (!doc) return;
    const meta = doc.getMap("meta");
    const update = () => setSharedName(typeof meta.get("filename") === "string" ? meta.get("filename") as string : "");
    update();
    meta.observe(update);
    return () => meta.unobserve(update);
  }, [doc]);
  const [format, setFormat] = useState<"docx" | "txt" | "html" | "pdf" | "doc" | "odt" | "rtf">("docx");
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("created") === "1") setPanel(true);
  }, []);
  useEffect(() => {
    if (!panel) return;
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") setPanel(false); };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [panel]);
  const extensions = useMemo(() => room.session ? [
    Collaboration.configure({ document: room.session.doc }),
    collaborationMetadata(room.session.doc),
    Extension.create({ name: "zipdropLiveCursors", addProseMirrorPlugins() {
      const awareness = room.session!.awareness;
      return [yCursorPlugin(awareness, { awarenessStateFilter: (_client, remote) => remote !== awareness.clientID })];
    } }),
  ] : [], [room.session]);
  const run = async (fn: () => Promise<unknown>) => {
    if (running.current) return;
    running.current = true;
    setBusy(true); setNotice("");
    try { await fn(); } catch (error) { setNotice(error instanceof Error ? error.message : "Action failed."); }
    finally { running.current = false; setBusy(false); }
  };
  const openIndependent = (file?: File) => {
    if (!file) { router.push("/editor?type=word"); return; }
    void run(async () => {
      const session = newSessionId();
      stageEditingSession(sessionInput(session, "word", file.name, file.type || DOCX_MIME, file, undefined, "handoff"));
      router.push("/editor?session=" + session);
    });
  };
  const action = (name: string, memberId?: string, confirmation?: string) => {
    if (confirmation && !window.confirm(confirmation)) return;
    void run(async () => { await room.action(name, memberId); setNotice("Action completed."); });
  };
  const exportCopy = async (editor: Editor | null, layout: DocumentLayout, kind: "download" | "private" | "share", requestedFormat?: string, navigate = true) => {
    if (!editor || editor.isDestroyed) throw new Error("The document is not ready yet.");
    if (kind === "share") {
      const deadline = Date.now() + 10000;
      while (connectionState.current.status !== "Synced" && !connectionState.current.locked && Date.now() < deadline)
        await new Promise(resolve => setTimeout(resolve, 100));
      if (connectionState.current.status !== "Synced" && !connectionState.current.locked)
        throw new Error("Wait for synchronization before sharing.");
    }
    if (kind === "share" && !window.confirm("Sharing creates a separate file on the ZipDrop sharing service. Continue?")) return;
    const outputFormat = requestedFormat || format;
    if (kind === "download" && !["docx", "txt", "html"].includes(outputFormat) &&
      !window.confirm("This export sends the document to the conversion service outside the collaboration session. Continue?")) return;
    const name = safeDocumentName(sharedName || room.filename) + "-edited";
    if (kind === "download" && outputFormat === "txt") {
      saveExport(new Blob([modelText(editor.getJSON())], { type: "text/plain;charset=utf-8" }), name + ".txt"); return;
    }
    if (kind === "download" && outputFormat === "html") {
      saveExport(new Blob(['<!DOCTYPE html><meta charset="utf-8">' + editor.getHTML()], { type: "text/html;charset=utf-8" }), name + ".html"); return;
    }
    const result = await exportEditorDocx(editor, layout, room.filename);
    const blob = new Blob([new Uint8Array(result.bytes)], { type: DOCX_MIME });
    if (kind === "download") {
      if (outputFormat === "docx") saveExport(blob, name + ".docx");
      else {
        const form = new FormData(); form.append("file", blob, name + ".docx"); form.append("format", outputFormat);
        const response = await fetch("/api/editor/export-convert", { method: "POST", body: form });
        if (!response.ok) throw new Error("Document conversion failed.");
        saveExport(await response.blob(), name + "." + outputFormat);
      }
    } else if (kind === "private") {
      const session = newSessionId();
      stageEditingSession(sessionInput(session, "word", name + ".docx", DOCX_MIME, blob, undefined, "handoff"));
      if (navigate) router.push("/editor?session=" + session);
      return session;
    } else {
      const form = new FormData(); form.append("file", blob, name + ".docx");
      const response = await fetch("/api/share-edited", { method: "POST", body: form });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !/^[A-Za-z0-9]{4}$/.test(data.code || "")) throw new Error(data.error || "Could not share this copy.");
      setNotice("New sharing code: " + data.code);
    }
    if (result.warnings.length && kind !== "share") setNotice(result.warnings.join(" "));
  };
  const isHost = room.session?.member.role === "host";
  if (embedded) { currentEditor.current = embedded.editor; currentLayout.current = embedded.layout; }
  const embeddedRef = useRef(embedded);
  embeddedRef.current = embedded;
  useEffect(()=>{
    const editor=currentEditor.current, layout=currentLayout.current;
    if(!room.locked||!room.session||!layout||stoppedHandled.current)return;
    stoppedHandled.current=true;
    const source=(editor?.storage as unknown as {nativeImportAttributes?:PrivateCollaborationSnapshot['source']}|undefined)?.nativeImportAttributes;
    const model:JSONContent=editor&&!editor.isDestroyed?editor.getJSON():yXmlFragmentToProsemirrorJSON(room.session.doc.getXmlFragment('default')) as JSONContent;
    const meta=room.session.doc.getMap('meta');
    const attributes=Object.fromEntries(['importMetadata','layoutData'].flatMap(key=>meta.has(key)?[[key,meta.get(key)]]:[]));
    const snapshot:PrivateCollaborationSnapshot={model:{...model,attrs:{...model.attrs,...attributes}},filename:sharedName||room.filename||'Document.docx',
      layout,reason:room.status==='Session ended'?'ended':room.status,source};
    if(embeddedRef.current)embeddedRef.current.onStopped(snapshot);
    else {
      setPrivateSnapshot(snapshot);
    }
  },[room.locked,room.session,room.status,room.filename,sharedName,embedded]);
  const announced = useRef(false);
  const controls = (editor: Editor | null, layout: DocumentLayout) => {
    currentEditor.current = editor; currentLayout.current = layout;
    return <button type="button" className="zd-collaborate-action" aria-label="Collaboration settings"
      title="Collaboration settings" onClick={()=>setPanel(v=>!v)} aria-expanded={panel}>
      <Users size={16}/>
      <span className={styles.inlineAvatars}>{room.members.filter(m=>m.online).map(m=>
        <span key={m.id} title={m.name} className={styles.avatar} style={{background:m.color}}>{avatarLabel(m.name)}</span>)}</span>
      <Settings size={16}/>{isHost && room.pending.length > 0 && <span>{room.pending.length}</span>}
    </button>;
  };
  const config: EditorCollaboration | undefined = room.session ? {
    doc: room.session.doc, extensions, status: "Collaborative mode · " + room.status, locked: room.locked,
    filename: sharedName || room.filename,
    rename: name => { if (name.length <= 180 && !/[\x00-\x1f/\\]/.test(name)) doc?.getMap("meta").set("filename", name); },
    openIndependent,
    download: requestedFormat => { void run(async () => { await exportCopy(currentEditor.current, currentLayout.current!, "download", requestedFormat || "docx"); }); },
    share: () => { setPanel(true); void run(async () => { await exportCopy(currentEditor.current, currentLayout.current!, "share"); }); },
    controls,
  } : undefined;
  const configRef = useRef(config);
  configRef.current = config;
  useEffect(() => {
    const target = embeddedRef.current;
    if (!target || room.locked || stoppedHandled.current) return;
    if (configRef.current && (room.status === "Synced" || announced.current)) {
      target.onChange(configRef.current);
      if (!announced.current) { announced.current = true; target.onReady(); }
    } else if (room.status === "Unavailable" || room.locked) {
      target.onFailure(room.error || "Could not connect to the workspace.");
    }
  }, [room.session, room.status, room.locked, room.error, room.members, room.pending, extensions, panel, busy, format, sharedName, room.filename]);
  if(privateSnapshot&&!embedded)return <EditorShell fileName={privateSnapshot.filename} fileType="docx" fileSize=""
    initialContent="" hasFileUrl={false} initialPrivateSnapshot={privateSnapshot}
    onBack={()=>router.push('/editor?type=word')} onFileSelect={openIndependent}/>;
  if (!room.session && embedded) return null;
  if (!room.session) return <><Navbar/><main className={styles.entry}>
    <h1>Collaborative Editing</h1><p role="status">{room.status}</p>
    {room.error && <p role="alert">{room.error}</p>}
    {room.waiting && <button onClick={()=>void run(async()=>{await room.action("cancel"); await forgetWorkspace(id); router.push("/collaboration");})}>Cancel request</button>}
    <p><Link href="/collaboration">Enter a collaboration code</Link></p>
  </main></>;
  return <div className={styles.workspace} style={{display:"contents"}}>
    {!embedded && <EditorShell fileName={sharedName || room.filename || "Document.docx"} fileType="docx" fileSize="" initialContent=""
      hasFileUrl={false} onBack={()=>router.push("/editor?type=word")} onFileSelect={openIndependent}
      onRename={name=>{ if (name.length <= 180 && !/[\x00-\x1f/\\]/.test(name)) doc?.getMap("meta").set("filename", name); }}
      collaboration={config!}/>}
    {!panel && (room.locked || notice) && typeof document !== "undefined" && createPortal(
      <aside className={styles.requestNotice} role="status"><p>{notice || room.error || room.status}</p>
        <button onClick={()=>setPanel(true)}>Document actions</button></aside>, document.body)}
    {!panel && isHost && room.pending.length > 0 && typeof document !== "undefined" && createPortal(
      <aside className={styles.requestNotice} aria-label="Join request" role="status">
        <div className={styles.memberRow}>
          <span className={styles.avatar} style={{background:room.pending[0].color}}>{avatarLabel(room.pending[0].name)}</span>
          <span><strong>{room.pending[0].name}</strong><small> requests access{room.pending.length > 1 ? ` · ${room.pending.length} pending` : ""}</small></span>
        </div>
        <div className={styles.actionGrid}>
          <button disabled={busy} onClick={()=>action("approve",room.pending[0].id)}>Accept</button>
          <button disabled={busy} onClick={()=>action("decline",room.pending[0].id)}>Reject</button>
        </div>
        {notice && <p role="alert">{notice}</p>}
      </aside>, document.body)}
    {panel && typeof document !== "undefined" && createPortal(
      <aside className={styles.management} aria-label="Collaboration management">
        <div className={styles.managementHeader}><Users size={20}/><strong>Collaboration</strong>
          <button aria-label="Close collaboration settings" onClick={()=>setPanel(false)}><X size={18}/></button></div>
        <p className={styles.securityNote}><ShieldAlert size={16}/> Server-readable session</p>
        {room.code && <section><h3>Collaboration code</h3><div className={styles.codeBoxes} aria-label={"Code " + room.code}>
          {room.code.split("").map((digit,i)=><span key={i}>{digit}</span>)}</div>
          <div className={styles.actionGrid}><button onClick={()=>void run(async()=>{await navigator.clipboard.writeText(room.code);setNotice("Code copied.");})}><Copy size={15}/> Copy Code</button>
            {isHost && <button disabled={busy} onClick={()=>action("regenerate",undefined,"Invalidate the current join code?")}>Regenerate Code</button>}</div></section>}
        <section><h3>Participants ({room.members.length})</h3>
          {room.members.map(m=><div className={styles.memberRow} key={m.id}>
            <span className={styles.avatar} style={{background:m.color}}>{avatarLabel(m.name)}</span>
            <span>{m.name}<small>{m.role} · {m.online?"Online":"Offline"}</small></span>
            {isHost && m.role!=="host" && <button className={styles.danger} disabled={busy}
              onClick={()=>action("remove",m.id,"Remove this participant?")}>Remove</button>}</div>)}</section>
        {isHost && <section><h3>Join requests ({room.pending.length})</h3>
          {!room.pending.length && <p>No pending requests.</p>}
          {room.pending.map(m=><div key={m.id}><p>{m.name} requests access</p><div className={styles.actionGrid}>
            <button disabled={busy} onClick={()=>action("approve",m.id)}>Accept</button>
            <button disabled={busy} onClick={()=>action("decline",m.id)}>Reject</button></div></div>)}</section>}
        <section><h3>Workspace settings</h3>{room.locked ? <p role="status">{room.status}</p> : <ExpiryCountdown expiresAt={room.expiresAt}/>}
          {isHost && <label className={styles.toggleLabel}>
            <span>Allow new join requests</span>
            <input type="checkbox" role="switch" checked={room.allowJoin === true} disabled={busy || room.locked || room.allowJoin === null}
              onChange={()=>action(room.allowJoin?"disable":"allow")}/>
          </label>}</section>
        <section><h3>Document actions</h3>
          <label>Export format <select value={format} onChange={e=>setFormat(e.target.value as typeof format)}>
            {["docx","txt","html","pdf","doc","odt","rtf"].map(f=><option key={f} value={f}>{f.toUpperCase()}</option>)}</select></label>
          <div className={styles.actionGrid}>
            <button disabled={busy} onClick={()=>currentLayout.current&&void run(()=>exportCopy(currentEditor.current,currentLayout.current!,"download"))}><Download size={15}/> Download Latest</button>
            <button disabled={busy} onClick={()=>currentLayout.current&&void run(()=>exportCopy(currentEditor.current,currentLayout.current!,"private"))}>Create Private Copy</button>
            <button disabled={busy || (!room.locked && room.status!=="Synced")} onClick={()=>currentLayout.current&&void run(async()=>{await exportCopy(currentEditor.current,currentLayout.current!,"share");})}>Share Edited Copy</button>
          </div></section>
        <section><h3>Session actions</h3><div className={styles.actionGrid}>
          <button disabled={busy || room.locked} onClick={()=>{if(window.confirm("Leave this collaboration and open an independent private copy?"))void run(async()=>{
            if (!currentLayout.current) throw new Error("The document is not ready yet.");
            if(isHost)room.disconnect();
            else await room.action("leave");
          });}}><LogOut size={15}/> Leave</button>
          {isHost && <button className={styles.danger} disabled={busy || room.locked} onClick={()=>action("end",undefined,"End collaboration for everyone? Ask participants to save or download their latest work first. Synchronization will stop and the code will be invalidated.")}>End Collaboration</button>}
        </div></section>
        {(notice || room.error) && <p role="status">{notice || room.error}</p>}
      </aside>, document.body)}
  </div>;
}
