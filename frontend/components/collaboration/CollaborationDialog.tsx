"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Users, UserPlus, Plus, X } from "lucide-react";

import type { Schema } from "@tiptap/pm/model";
import type { DocumentLayout } from "@/lib/editor/paginated-types";


import { collaborationRequest, encode, newCredential, saveWorkspace } from "@/lib/collaboration/client";
import styles from "./collaboration.module.css";

export type Snapshot = { schema: Schema; json: unknown; layout: DocumentLayout; sourceId?: string; fileIndex?: number; privateSessionId?: string };
export default function CollaborationDialog({ filename, getSnapshot, onClose, joinOnly = false }: {
  filename?: string; getSnapshot?: () => Promise<Snapshot>; onClose: () => void; joinOnly?: boolean;
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const inputs = useRef<Array<HTMLInputElement | null>>([]);
  const [mode, setMode] = useState<"choose" | "create" | "join">(joinOnly ? "join" : "choose");
  const [digits, setDigits] = useState<string[]>(Array(6).fill(""));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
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
    if (busy) return;
    setBusy(true); setError("");
    try {
      if (mode === "create" && getSnapshot && filename) {
        const snapshot = await getSnapshot();
        const [{ prosemirrorJSONToYDoc }, Y] = await Promise.all([import("@tiptap/y-tiptap"), import("yjs")]);
        const doc = prosemirrorJSONToYDoc(snapshot.schema, snapshot.json, "default");
        try {
          const attrs = (snapshot.json as {attrs?: Record<string, unknown>}).attrs;
          for (const key of ["importMetadata", "layoutData"]) if (attrs?.[key]) doc.getMap("meta").set(key, attrs[key]);
          doc.getMap("meta").set("layoutData", snapshot.layout);
          const room = await collaborationRequest("/create", { filename, update: encode(Y.encodeStateAsUpdate(doc)) });
          await saveWorkspace({ id: room.id, token: room.token });
          router.push(`/collaboration/${room.id}?created=1`);
        } finally { doc.destroy(); }
      } else if (mode === "join") {
        const code = digits.join("");
        if (!/^\d{6}$/.test(code)) throw new Error("Enter all six digits.");
        const token = newCredential();
        const room = await collaborationRequest("/join", { code, requestToken: token });
        await saveWorkspace({ id: room.id, token });
        router.push(`/collaboration/${room.id}`);
      }
    } catch (e) { setError(e instanceof Error ? e.message : "Could not start collaboration."); }
    finally { setBusy(false); }
  };
  return <dialog ref={dialog} className={styles.dialog} onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
    <div className={styles.heading}><span className={styles.icon}><Users size={21}/></span>
      <div><h2>Collaborative Editing</h2>{filename && <p>{filename}</p>}</div>
      <button type="button" className={styles.close} aria-label="Close" disabled={busy} onClick={onClose}><X size={19}/></button>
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
      <div className={styles.actions}>{!joinOnly && <button type="button" disabled={busy} onClick={() => { setMode("choose"); setError(""); }}>Back</button>}
        <button className={styles.primary} disabled={busy || (mode === "join" && !/^\d{6}$/.test(digits.join("")))}>
          {busy ? "Please wait…" : mode === "create" ? "Create workspace" : "Join Workspace"}
        </button></div>
    </form>}
  </dialog>;
}

