"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Users, UserPlus, Plus, X, LoaderCircle } from "lucide-react";

import type { Schema } from "@tiptap/pm/model";
import type { DocumentLayout } from "@/lib/editor/paginated-types";


import { collaborationRequest, encode, newCredential, saveWorkspace } from "@/lib/collaboration/client";
import styles from "./collaboration.module.css";

export type Snapshot = { schema: Schema; json: unknown; layout: DocumentLayout; sourceId?: string; fileIndex?: number; privateSessionId?: string };
export default function CollaborationDialog({ filename, getSnapshot, onClose, onCreated, joinOnly = false }: {
  filename?: string; getSnapshot?: () => Promise<Snapshot>; onClose: () => void; joinOnly?: boolean;
  onCreated?: (room:{id:string;token:string}) => Promise<void>;
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const inputs = useRef<Array<HTMLInputElement | null>>([]);
  const [mode, setMode] = useState<"choose" | "create" | "join">(joinOnly ? "join" : "choose");
  const [digits, setDigits] = useState<string[]>(Array(6).fill(""));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [waiting, setWaiting] = useState(false);
  const submitting = useRef(false);
  const cancelled = useRef(false);
  const created = useRef<{id:string;token:string} | null>(null);
  const join = useRef<{id:string;token:string;controller:AbortController} | null>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    // Warm the editor and Yjs chunks while the user chooses an action.
    void import("./CollaborativeEditor").catch(() => {});
    void import("@tiptap/y-tiptap").catch(() => {});
    return () => { element?.close(); join.current?.controller.abort(); };
  }, []);
  useEffect(() => {
    if (mode === "join") inputs.current[0]?.focus({preventScroll:true});
  }, [mode]);
  const cancelJoin = () => {
    cancelled.current = true;
    const pending = join.current;
    join.current = null;
    pending?.controller.abort();
    if (pending) void collaborationRequest(`/${pending.id}/action`, {action:"cancel"}, pending.token).catch(() => {});
    setWaiting(false); setBusy(false); submitting.current = false;
    onClose();
  };
  const putDigits = (index: number, value: string) => {
    if (value.replace(/\D/g, "").length >= 6) index = 0;
    const clean = value.replace(/\D/g, "").slice(0, 6 - index);
    const next = [...digits];
    if (!clean) next[index] = "";
    else for (let i = 0; i < clean.length; i++) next[index + i] = clean[i];
    setDigits(next);
    if (clean) inputs.current[Math.min(5, index + clean.length)]?.focus();
  };
  const submit = async () => {
    if (submitting.current) return;
    cancelled.current = false;
    submitting.current = true;
    setBusy(true); setError("");
    try {
      if (mode === "create" && getSnapshot && filename) {
        if (created.current && onCreated) {
          await saveWorkspace(created.current);
          await onCreated(created.current); onClose(); return;
        }
        const snapshot = await getSnapshot();
        const [{ prosemirrorJSONToYDoc }, Y] = await Promise.all([import("@tiptap/y-tiptap"), import("yjs")]);
        const doc = prosemirrorJSONToYDoc(snapshot.schema, snapshot.json, "default");
        try {
          const attrs = (snapshot.json as {attrs?: Record<string, unknown>}).attrs;
          for (const key of ["importMetadata", "layoutData"]) if (attrs?.[key]) doc.getMap("meta").set(key, attrs[key]);
          doc.getMap("meta").set("layoutData", snapshot.layout);
          const room = await collaborationRequest("/create", { filename, update: encode(Y.encodeStateAsUpdate(doc)) });
          created.current = {id:room.id, token:room.token};
          await saveWorkspace(created.current);
          if (onCreated) { await onCreated(created.current); onClose(); }
          else router.replace(`/collaboration/${room.id}?created=1`, {scroll:false});
        } finally { doc.destroy(); }
      } else if (mode === "join") {
        const code = digits.join("");
        if (!/^\d{6}$/.test(code)) throw new Error("Enter all six digits.");
        const token = newCredential();
        const room = await collaborationRequest("/join", { code, requestToken: token });
        await saveWorkspace({ id: room.id, token });
        const controller = new AbortController();
        join.current = {id:room.id, token, controller}; setWaiting(true);
        while (!controller.signal.aborted) {
          const result = await collaborationRequest(`/${room.id}/status`, {}, token, controller.signal);
          if (result.status === "approved") {
            join.current = null;
            router.replace(`/collaboration/${room.id}`, {scroll:false}); return;
          }
          if (result.status !== "pending") throw new Error("The host declined this request.");
          await new Promise<void>(resolve => {
            const timer = setTimeout(done, 1000);
            function done() { clearTimeout(timer); controller.signal.removeEventListener("abort", done); resolve(); }
            controller.signal.addEventListener("abort", done, {once:true});
          });
        }
      }
    } catch (e) {
      if (cancelled.current) return;
      setError(e instanceof Error ? e.message : "Could not start collaboration.");
      if (join.current) { join.current.controller.abort(); join.current = null; }
    }
    finally { submitting.current = false; setBusy(false); setWaiting(false); }
  };
  return <dialog ref={dialog} className={styles.dialog} aria-label={mode === "join" ? "Join Collaboration" : "Collaborative Editing"}
    onCancel={event => { event.preventDefault(); if (waiting) cancelJoin(); else if (!busy) onClose(); }}>
    <div className={styles.heading}><span className={styles.icon}><Users size={21}/></span>
      <div><h2>{mode === "join" ? "Join Collaboration" : "Collaborative Editing"}</h2>{filename && <p>{filename}</p>}</div>
      <button type="button" className={styles.close} aria-label="Close" disabled={busy && !waiting} onClick={waiting ? cancelJoin : onClose}><X size={19}/></button>
    </div>
    {mode === "choose" ? <div className={styles.choices}>
      {getSnapshot && <button type="button" onClick={() => setMode("create")}><Plus size={20}/><span><strong>Create Collaboration</strong><small>Start a new shared editing session.</small></span></button>}
      <button type="button" onClick={() => setMode("join")}><UserPlus size={20}/><span><strong>Join Collaboration</strong><small>Enter an existing six-digit collaboration code.</small></span></button>
    </div> : <form onSubmit={event => { event.preventDefault(); void submit(); }} className={styles.form}>
      {mode === "create" ? <div className={styles.privacyInfo}>
        <strong>Workspace privacy</strong>
        <ul><li>Only approved collaborators can join.</li>
          <li>Workspace storage is temporary, for up to 24 hours.</li>
          <li>Stored content uses server-managed encryption. The server can read it during editing.</li>
          <li>Your private draft stays independent.</li></ul>
      </div>
        : <fieldset><legend>Collaboration code</legend><div className={styles.digits}>
          {digits.map((digit, i) => <input key={i} ref={el => { inputs.current[i] = el; }} aria-label={`Code digit ${i + 1}`}
            inputMode="numeric" pattern="[0-9]*" value={digit} onChange={e => putDigits(i, e.target.value)}
            onPaste={e => { e.preventDefault(); putDigits(i, e.clipboardData.getData("text")); }}
            onFocus={e => e.currentTarget.select()}
            onKeyDown={e => {
              if (e.key === "Backspace" && !digit && i > 0) { e.preventDefault(); inputs.current[i - 1]?.focus(); }
              if (e.key === "ArrowLeft" && i > 0) { e.preventDefault(); inputs.current[i - 1]?.focus(); }
              if (e.key === "ArrowRight" && i < 5) { e.preventDefault(); inputs.current[i + 1]?.focus(); }
            }} />)}
        </div></fieldset>}
      {error && <p role="alert">{error}</p>}
      {waiting && <p role="status"><LoaderCircle className={styles.spinner} size={16}/> Waiting for host approval…</p>}
      <div className={styles.actions}>{!joinOnly && <button type="button" disabled={busy} onClick={() => { setMode("choose"); setError(""); }}>Back</button>}
        {waiting && <button type="button" onClick={cancelJoin}>Cancel request</button>}
        <button className={styles.primary} disabled={busy || (mode === "join" && !/^\d{6}$/.test(digits.join("")))}>
          {busy && <LoaderCircle className={styles.spinner} size={16} aria-hidden="true"/>}
          {busy ? mode === "create" ? "Creating workspace…" : waiting ? "Waiting for approval…" : "Joining…" : mode === "create" ? "Create workspace" : "Join Workspace"}
        </button></div>
    </form>}
  </dialog>;
}

