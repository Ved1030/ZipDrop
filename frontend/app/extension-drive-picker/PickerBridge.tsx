"use client";
/* Google Picker and Identity expose runtime-loaded SDK objects. */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useRef, useState } from "react";
import styles from "./picker.module.css";

type GoogleWindow = Window & { google?: any; gapi?: any; chrome?: any };
type Config = { enabled: boolean; clientId: string; apiKey: string; projectNumber: string };
type Operation = { extension: string; operation: string };
const api = (process.env.NEXT_PUBLIC_API_URL || (process.env.NODE_ENV === "development" ? "http://localhost:5000" : "https://api.getzipdrop.com"))
  .replace(/\/+$/, "").replace(/\/api$/, "");

function loadScript(src: string) {
  return new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.onload = () => resolve();
    script.onerror = () => { script.remove(); reject(new Error("Google services could not be loaded.")); };
    document.head.appendChild(script);
  });
}

export default function PickerBridge() {
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("Loading Google Drive…");
  const config = useRef<Config | null>(null);
  const operation = useRef<Operation | null>(null);
  const picker = useRef<any>(null);
  const active = useRef(false);
  useEffect(() => {
    let live = true;
    const params = new URLSearchParams(window.location.hash.slice(1));
    const extension = params.get("extension") || operation.current?.extension || "";
    const id = params.get("operation") || operation.current?.operation || "";
    if (!/^[a-p]{32}$/.test(extension) || !/^[0-9a-f-]{36}$/i.test(id)) {
      setMessage("Open Google Drive from the ZipDrop extension to select files.");
      return;
    }
    operation.current = { extension, operation: id };
    window.history.replaceState(null, "", window.location.pathname);
    void (async () => {
      const g = window as GoogleWindow;
      const response = await fetch(api + "/api/config/google-drive", { cache: "no-store" });
      if (!response.ok) throw new Error("Google Drive configuration is unavailable.");
      const data = await response.json() as Config;
      if (!data.enabled || !data.clientId || !data.apiKey || !/^\d+$/.test(data.projectNumber)) {
        throw new Error("Google Drive is not configured.");
      }
      if (!g.google?.accounts?.oauth2) await loadScript("https://accounts.google.com/gsi/client");
      if (!g.gapi) await loadScript("https://apis.google.com/js/api.js");
      if (!g.gapi || !g.google?.accounts?.oauth2) throw new Error("Google services could not be loaded.");
      await new Promise<void>((resolve, reject) => g.gapi.load("picker", { callback: resolve, onerror: reject }));
      if (!g.google?.picker) throw new Error("Google Picker could not be loaded.");
      if (!live) return;
      config.current = data; setReady(true); setMessage("Choose files to import into ZipDrop.");
    })().catch(error => { if (live) setMessage(error instanceof Error ? error.message : "Google Drive could not be loaded."); });
    return () => { live = false; picker.current?.dispose(); };
  }, []);

  function connect() {
    const g = window as GoogleWindow;
    if (!config.current || !operation.current || active.current) return;
    active.current = true; setBusy(true); setMessage("Connecting to Google Drive…");
    const finish = (text: string) => {
      picker.current?.dispose(); picker.current = null;
      active.current = false; setBusy(false); setMessage(text);
    };
    try {
      g.google.accounts.oauth2.initTokenClient({
        client_id: config.current.clientId,
        scope: "https://www.googleapis.com/auth/drive.file",
        callback: (auth: { access_token?: string; error?: string }) => {
          if (!auth.access_token || auth.error) { finish("Google Drive connection cancelled. Please try again."); return; }
          const token = auth.access_token;
          const p = g.google.picker;
          try {
            picker.current = new p.PickerBuilder()
              .setDeveloperKey(config.current!.apiKey).setAppId(config.current!.projectNumber).setOAuthToken(token)
              .addView(new p.DocsView().setIncludeFolders(true))
              .enableFeature(p.Feature.SUPPORT_DRIVES).enableFeature(p.Feature.MULTISELECT_ENABLED)
              .setOrigin(window.location.origin)
              .setSize(Math.max(566, Math.min(window.innerWidth - 24, 1051)), Math.max(350, Math.min(window.innerHeight - 24, 650)))
              .setCallback((result: { action: string; docs?: { id: string }[] }) => {
                if (result.action === p.Action.CANCEL) { finish("Selection cancelled. You can try again."); return; }
                if (result.action !== p.Action.PICKED) return;
                picker.current?.dispose(); picker.current = null;
                setMessage("Importing selected files…");
                const op = operation.current!;
                if (!g.chrome?.runtime?.sendMessage) { finish("The ZipDrop extension is unavailable."); return; }
                g.chrome.runtime.sendMessage(op.extension, {
                  type: "zipdrop-picker-selected", operation: op.operation,
                  ids: (result.docs || []).map(doc => doc.id), token,
                }, (response: { ok?: boolean } | undefined) => {
                  // Read lastError without exposing browser or OAuth details.
                  const failed = Boolean(g.chrome.runtime.lastError) || !response?.ok;
                  if (failed) { finish("Import could not be completed. Return to ZipDrop and try again."); return; }
                  finish("Files imported. You can close this window.");
                  window.close();
                });
              }).build();
            picker.current.setVisible(true);
          } catch { finish("Google Picker could not be opened. Please try again."); }
        },
        error_callback: () => finish("Google Drive connection cancelled. Please try again."),
      }).requestAccessToken({ prompt: "select_account" });
    } catch { finish("Google Drive authorization failed. Please try again."); }
  }
  return <main className={styles.bridge}>
    <h1>Google Drive</h1>
    <p role="status">{message}</p>
    <div className={styles.actions}>
      <button type="button" disabled={!ready || busy} onClick={connect}>Choose from Drive</button>
      <button type="button" onClick={() => window.close()}>Cancel</button>
    </div>
  </main>;
}
