"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Extension } from "@tiptap/core";
import { type Editor } from "@tiptap/react";
import Collaboration from "@tiptap/extension-collaboration";
import { yCursorPlugin } from "@tiptap/y-tiptap";
import { Users, Settings, X, Copy, Download, LogOut, ShieldAlert } from "lucide-react";
import Navbar from "@/components/Navbar";
import EditorShell from "@/components/editor/EditorShell";
import type { DocumentLayout } from "@/lib/editor/paginated-types";
import { DOCX_MIME, exportEditorDocx, safeDocumentName, saveExport } from "@/lib/editor/docx/editor-export";
import { modelText } from "@/lib/editor/docx/export";
import { newSessionId, saveSession, sessionInput } from "@/lib/editing-sessions";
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

export default function CollaborativeEditor({ id }: { id: string }) {
  const room = useWorkspace(id);
  const router = useRouter();
  const [panel, setPanel] = useState(false);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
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
  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setNotice("");
    try { await fn(); } catch (error) { setNotice(error instanceof Error ? error.message : "Action failed."); }
    finally { setBusy(false); }
  };
  const openIndependent = (file?: File) => {
    if (!file) { router.push("/editor?type=word"); return; }
    void run(async () => {
      const session = newSessionId();
      await saveSession(sessionInput(session, "word", file.name, file.type || DOCX_MIME, file, undefined, "handoff"));
      router.push("/editor?session=" + session);
    });
  };
  const action = (name: string, memberId?: string, confirmation?: string) => {
    if (confirmation && !window.confirm(confirmation)) return;
    void run(() => room.action(name, memberId));
  };
  const exportCopy = async (editor: Editor | null, layout: DocumentLayout, kind: "download" | "private" | "share") => {
    if (!editor) return;
    if (kind === "share" && room.status !== "Synced") throw new Error("Wait for synchronization before sharing.");
    if (kind === "share" && !window.confirm("Sharing creates a separate file on the ZipDrop sharing service. Continue?")) return;
    if (kind === "download" && !["docx", "txt", "html"].includes(format) &&
      !window.confirm("This export sends the document to the conversion service outside the collaboration session. Continue?")) return;
    const name = safeDocumentName(sharedName || room.filename) + "-edited";
    if (kind === "download" && format === "txt") {
      saveExport(new Blob([modelText(editor.getJSON())], { type: "text/plain;charset=utf-8" }), name + ".txt"); return;
    }
    if (kind === "download" && format === "html") {
      saveExport(new Blob(['<!DOCTYPE html><meta charset="utf-8">' + editor.getHTML()], { type: "text/html;charset=utf-8" }), name + ".html"); return;
    }
    const result = await exportEditorDocx(editor, layout, room.filename);
    const blob = new Blob([new Uint8Array(result.bytes)], { type: DOCX_MIME });
    if (kind === "download") {
      if (format === "docx") saveExport(blob, name + ".docx");
      else {
        const form = new FormData(); form.append("file", blob, name + ".docx"); form.append("format", format);
        const response = await fetch("/api/editor/export-convert", { method: "POST", body: form });
        if (!response.ok) throw new Error("Document conversion failed.");
        saveExport(await response.blob(), name + "." + format);
      }
    } else if (kind === "private") {
      const session = newSessionId();
      await saveSession(sessionInput(session, "word", name + ".docx", DOCX_MIME, blob, undefined, "handoff"));
      router.push("/editor?session=" + session);
    } else {
      const form = new FormData(); form.append("file", blob, name + ".docx");
      const response = await fetch("/api/share-edited", { method: "POST", body: form });
      const data = await response.json();
      if (!response.ok || !/^[A-Za-z0-9]{4}$/.test(data.code || "")) throw new Error("Could not share this copy.");
      setNotice("New sharing code: " + data.code);
    }
    if (result.warnings.length && kind !== "share") setNotice(result.warnings.join(" "));
  };
  const isHost = room.session?.member.role === "host";
  if (!room.session) return <><Navbar/><main className={styles.entry}>
    <h1>Collaborative Editing</h1><p role="status">{room.status}</p>
    {room.error && <p role="alert">{room.error}</p>}
    {room.waiting && <button onClick={()=>void run(async()=>{await room.action("cancel"); await forgetWorkspace(id); router.push("/collaboration");})}>Cancel request</button>}
    <p><Link href="/collaboration">Enter a collaboration code</Link></p>
  </main></>;
  return <div className={styles.workspace} style={{display:"contents"}}>
    <EditorShell fileName={sharedName || room.filename || "Document.docx"} fileType="docx" fileSize="" initialContent=""
      hasFileUrl={false} onBack={()=>router.push("/editor?type=word")} onFileSelect={openIndependent}
      onRename={name=>{ if (name.length <= 180 && !/[\x00-\x1f/\\]/.test(name)) doc?.getMap("meta").set("filename", name); }}
      collaboration={{
        doc: room.session.doc, extensions, status: "Collaborative mode · " + room.status, locked: room.locked,
        openIndependent,
        controls: (editor, layout) => {
          currentEditor.current = editor; currentLayout.current = layout;
          return <button type="button" className="zd-collaborate-action" aria-label="Collaboration settings"
            title="Collaboration settings" onClick={()=>setPanel(v=>!v)} aria-expanded={panel}>
            <Users size={16}/>
            <span className={styles.inlineAvatars}>{room.members.filter(m=>m.online).map(m=>
              <span key={m.id} title={m.name} className={styles.avatar} style={{background:m.color}}>{avatarLabel(m.name)}</span>)}</span>
            <Settings size={16}/>{isHost && room.pending.length > 0 && <span>{room.pending.length}</span>}
          </button>;
        },
      }}/>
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
        <section><h3>Workspace settings</h3><ExpiryCountdown expiresAt={room.expiresAt}/>
          {isHost && <label className={styles.toggleLabel}>
            <span>Allow new join requests</span>
            <input type="checkbox" role="switch" checked={room.allowJoin === true} disabled={busy || room.allowJoin === null}
              onChange={()=>action(room.allowJoin?"disable":"allow")}/>
          </label>}</section>
        <section><h3>Document actions</h3>
          <label>Export format <select value={format} onChange={e=>setFormat(e.target.value as typeof format)}>
            {["docx","txt","html","pdf","doc","odt","rtf"].map(f=><option key={f} value={f}>{f.toUpperCase()}</option>)}</select></label>
          <div className={styles.actionGrid}>
            <button disabled={busy} onClick={()=>currentLayout.current&&void run(()=>exportCopy(currentEditor.current,currentLayout.current!,"download"))}><Download size={15}/> Download Latest</button>
            <button disabled={busy} onClick={()=>currentLayout.current&&void run(()=>exportCopy(currentEditor.current,currentLayout.current!,"private"))}>Create Private Copy</button>
            <button disabled={busy || room.status!=="Synced"} onClick={()=>currentLayout.current&&void run(()=>exportCopy(currentEditor.current,currentLayout.current!,"share"))}>Share Edited Copy</button>
          </div></section>
        <section><h3>Session actions</h3><div className={styles.actionGrid}>
          <button disabled={busy} onClick={()=>{if(window.confirm("Leave this collaboration?"))void run(async()=>{
            if(!isHost){await room.action("leave");await forgetWorkspace(id);} router.push("/editor?type=word");
          });}}><LogOut size={15}/> Leave</button>
          {isHost && <button className={styles.danger} disabled={busy} onClick={()=>action("end",undefined,"End collaboration for everyone?")}>End Collaboration</button>}
        </div></section>
        {(notice || room.error) && <p role="status">{notice || room.error}</p>}
      </aside>, document.body)}
  </div>;
}
