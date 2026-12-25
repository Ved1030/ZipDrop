"use client";

import { useCallback, useEffect, useState } from "react";
import * as Y from "yjs";
import { Awareness, applyAwarenessUpdate, encodeAwarenessUpdate, removeAwarenessStates } from "y-protocols/awareness";
import { collaborationRequest, collaborationSocket, decode, encode, readWorkspace, saveWorkspace, type Member } from "./client";

const REMOTE = Symbol("remote");
export type WorkspaceSession = { doc: Y.Doc; awareness: Awareness; member: Member };
export function useWorkspace(id: string) {
  const [session, setSession] = useState<WorkspaceSession | null>(null);
  const [status, setStatus] = useState("Connecting…");
  const [error, setError] = useState("");
  const [filename, setFilename] = useState("");
  const [members, setMembers] = useState<Member[]>([]);
  const [pending, setPending] = useState<Member[]>([]);
  const [code, setCode] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [allowJoin, setAllowJoin] = useState<boolean | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [locked, setLocked] = useState(false);
  const [token, setToken] = useState("");

  useEffect(() => {
    let disposed = false, stopped = false, socket: WebSocket | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined, flush: ReturnType<typeof setTimeout> | undefined;
    let presenceTimer: ReturnType<typeof setTimeout> | undefined;
    let doc: Y.Doc | undefined, awareness: Awareness | undefined, local: { id: string; token: string; filename?: string } | undefined;
    let dirty = false, generation = 0, authorized = false, attempts = 0;
    let pendingUpdates: Uint8Array[] = [];
    let inFlight: { id: string; generation: number; update: Uint8Array } | undefined;
    let writes = Promise.resolve();
    const remotes = new Map<number, { doc: Y.Doc; awareness: Awareness }>();
    const persist = () => {
      if (!local || !doc) return;
      const value = { ...local, dirty, ...(dirty ? { update: Y.encodeStateAsUpdate(doc) } : {}) };
      writes = writes.catch(() => {}).then(async () => { await saveWorkspace(value); }).catch(() => {
        if (!disposed) setError("Local recovery storage is unavailable. Download a copy before closing.");
      });
    };
    const sendUpdate = () => {
      if (!doc || !dirty || !pendingUpdates.length || inFlight || !authorized || socket?.readyState !== WebSocket.OPEN || !local) return;
      const update = Y.mergeUpdates(pendingUpdates);
      pendingUpdates = [];
      inFlight = { id: crypto.randomUUID(), generation, update };
      socket.send(JSON.stringify({ type: "update", id: inFlight.id, update: encode(update) }));
      if (!disposed) setStatus("Saving…");
    };
    const onUpdate = (update: Uint8Array, origin: unknown) => {
      if (origin === REMOTE) return;
      dirty = true; generation++; pendingUpdates.push(update); persist();
      if (!disposed) setStatus(socket?.readyState === WebSocket.OPEN ? "Saving…" : "Unsynced changes");
      if (flush) clearTimeout(flush);
      flush = setTimeout(sendUpdate, 120);
    };
    const onPresence = (_change: unknown, origin: unknown) => {
      if (origin === REMOTE || presenceTimer) return;
      presenceTimer = setTimeout(() => {
        presenceTimer = undefined;
        if (socket?.readyState === WebSocket.OPEN && awareness)
          socket.send(JSON.stringify({ type: "presence", cursor: awareness.getLocalState()?.cursor || null }));
      }, 100);
    };
    const initialize = (member: Member, serverUpdate?: Uint8Array) => {
      doc = new Y.Doc();
      if (savedUpdate) Y.applyUpdate(doc, savedUpdate, REMOTE);
      if (serverUpdate) Y.applyUpdate(doc, serverUpdate, REMOTE);
      doc.on("update", onUpdate);
      const presenceDoc = new Y.Doc(); presenceDoc.clientID = member.presenceId;
      awareness = new Awareness(presenceDoc);
      awareness.setLocalStateField("user", { name: member.name, color: member.color });
      awareness.on("update", onPresence);
      setSession({ doc, awareness, member });
    };
    const connect = () => {
      if (disposed || stopped || !local) return;
      setStatus(attempts ? "Reconnecting…" : "Connecting…");
      const ws = new WebSocket(collaborationSocket()); socket = ws;
      ws.onopen = () => { if (local) ws.send(JSON.stringify({ type: "auth", id, token: local.token })); };
      ws.onmessage = event => {
        if (disposed || socket !== ws) return;
        try {
          const msg = JSON.parse(String(event.data));
          if (msg.type === "ready") {
            attempts = 0; authorized = true;
            if (typeof msg.allowJoin === "boolean") setAllowJoin(msg.allowJoin);
            if (!doc) {
              initialize(msg.member, decode(msg.document));
            } else Y.applyUpdate(doc, decode(msg.document), REMOTE);
            if (local) local.filename = msg.filename;
            setFilename(msg.filename); setStatus(dirty ? "Unsynced changes" : "Synced"); persist();
            if (awareness?.getLocalState()?.cursor && ws.readyState === WebSocket.OPEN)
              ws.send(JSON.stringify({ type: "presence", cursor: awareness.getLocalState()?.cursor }));
            sendUpdate(); return;
          }
          if ((msg.type === "update" || msg.type === "sync") && doc) {
            Y.applyUpdate(doc, decode(msg.update || msg.document), REMOTE);
            if (dirty) persist();
          } else if (msg.type === "ack" && inFlight && inFlight.id === msg.id) {
            if (inFlight.generation === generation) { dirty = false; persist(); setStatus("Synced"); }
            inFlight = undefined; sendUpdate();
          } else if (msg.type === "members") {
            setMembers(msg.members); setPending(msg.pending); setCode(msg.code || "");
            setExpiresAt(msg.expiresAt);
            if (typeof msg.allowJoin === "boolean") setAllowJoin(msg.allowJoin);
            const online = new Set<number>(msg.members.filter((m: Member) => m.online).map((m: Member) => m.presenceId));
            for (const [key, remote] of remotes) if (!online.has(key)) {
              if (awareness) removeAwarenessStates(awareness, [key], REMOTE);
              remote.awareness.destroy(); remote.doc.destroy(); remotes.delete(key);
            }
          } else if (msg.type === "presence" && awareness && msg.member.id !== undefined) {
            const m = msg.member as Member;
            let remote = remotes.get(m.presenceId);
            if (!remote) {
              const remoteDoc = new Y.Doc(); remoteDoc.clientID = m.presenceId;
              remote = { doc: remoteDoc, awareness: new Awareness(remoteDoc) }; remotes.set(m.presenceId, remote);
            }
            remote.awareness.setLocalState({ user: { name: m.name, color: m.color }, cursor: msg.cursor });
            applyAwarenessUpdate(awareness, encodeAwarenessUpdate(remote.awareness, [m.presenceId]), REMOTE);
          } else if (msg.type === "ended" || msg.type === "error") {
            stopped = true; setLocked(true); setStatus(dirty ? "Unsynced changes" : "Session ended");
            setError("Workspace access has ended or the update was rejected. Download a local copy if needed.");
            ws.close();
          }
        } catch { stopped = true; setError("The collaboration response could not be read."); ws.close(); }
      };
      ws.onclose = event => {
        if (disposed || socket !== ws) return;
        authorized = false;
        if (inFlight) { pendingUpdates.unshift(inFlight.update); inFlight = undefined; }
        if (event.code === 1008) { stopped = true; setLocked(true); }
        if (stopped) { setStatus(dirty ? "Unsynced changes" : "Session ended"); return; }
        setStatus(dirty ? "Unsynced changes" : navigator.onLine ? "Reconnecting…" : "Offline");
        retry = setTimeout(connect, Math.min(15000, 1000 * 2 ** Math.min(attempts++, 4)));
      };
      ws.onerror = () => ws.close();
    };
    let savedUpdate: Uint8Array | undefined;
    const start = async () => {
      try {
        const stored = await readWorkspace(id);
        if (disposed) return;
        if (!stored) { setError("No saved access to this workspace in this browser."); setStatus("Unavailable"); return; }
        local = { id, token: stored.token, filename: stored.filename }; setToken(stored.token);
        dirty = !!stored.dirty; savedUpdate = stored.update;
        if (dirty && savedUpdate) pendingUpdates.push(savedUpdate);
        const check = async () => {
          const result = await collaborationRequest(`/${id}/status`, {}, stored.token);
          if (disposed) return;
          if (result.status === "declined") throw new Error("The host declined this request.");
          if (result.status === "pending") {
            setWaiting(true); setStatus("Waiting for host approval.");
            retry = setTimeout(() => { void check().catch(failed); }, 3000); return;
          }
          if (result.status !== "approved") throw new Error("Workspace access is unavailable.");
          setWaiting(false); setFilename(result.filename); connect();
        };
        await check();
      } catch (e) { failed(e); }
    };
    const failed = (e: unknown) => {
      if (!disposed) {
        if (dirty && savedUpdate && !doc) {
          stopped = true; setLocked(true);
          initialize({ id:crypto.randomUUID(), name:"Local copy", role:"editor", status:"local", color:"#008b8b",
            presenceId:Math.floor(Math.random()*2000000000)+1 });
          setFilename(local?.filename || "Recovered document.docx");
          setStatus("Unsynced changes");
          setError("Workspace access could not be verified. Your local edits can be exported without sending them.");
        } else { setError(e instanceof Error ? e.message : "Workspace unavailable."); setStatus("Unavailable"); }
      }
    };
    void start();
    const pagehide = () => { if (dirty) persist(); };
    window.addEventListener("pagehide", pagehide);
    return () => {
      disposed = true; if (retry) clearTimeout(retry); if (flush) clearTimeout(flush);
      if (presenceTimer) clearTimeout(presenceTimer);
      window.removeEventListener("pagehide", pagehide);
      if (dirty) persist();
      socket?.close(); doc?.off("update", onUpdate);
      awareness?.off("update", onPresence); awareness?.destroy(); awareness?.doc.destroy();
      for (const remote of remotes.values()) { remote.awareness.destroy(); remote.doc.destroy(); }
      doc?.destroy();
    };
  }, [id]);

  const action = useCallback(async (action: string, memberId?: string) => {
    if (!token) throw new Error("Workspace authorization is unavailable.");
    const changesJoin = action === "allow" || action === "disable";
    if (changesJoin) setAllowJoin(action === "allow");
    try {
      await collaborationRequest(`/${id}/action`, { action, memberId }, token);
    } catch (error) {
      if (changesJoin) setAllowJoin(action !== "allow");
      throw error;
    }
  }, [id, token]);
  return { session, status, error, filename, members, pending, code, expiresAt, allowJoin, waiting, locked, action };
}
