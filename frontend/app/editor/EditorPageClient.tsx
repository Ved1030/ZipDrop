"use client";

import { useState, useEffect, useCallback, useRef, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import dynamic from "next/dynamic";
import { PDFDocument } from "pdf-lib";
import { parseDocxInWorker } from "@/lib/editor/docx/client";
import type { NativeImport } from "@/lib/editor/docx/types";
import {clearActiveWordRecovery} from '@/lib/editor/recovery';
import {forkSession,isSessionActiveElsewhere,isSessionId,newSessionId,readSession,saveSession,sessionInput,useActiveEditingSession,type SessionKind} from '@/lib/editing-sessions';
import {
  cleanupExpiredTransfers,
  describeTransferError,
  getGeneratedFileTransfer,
} from "@/utils/editorHandoff";
import {
  trackToolOpen,
} from "@/utils/analytics";

const EditorShell = dynamic(
  () => import("@/components/editor/EditorShell"),
  {
    ssr: false,
    loading: () => (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100dvh", background: "var(--editor-workspace)" }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 20 }}>
          <div style={{ width: 40, height: 40, border: "2px solid var(--teal-light)", borderTop: "2px solid var(--primary-teal)", borderRadius: "50%", animation: "spin 1s linear infinite" }} />
          <p style={{ fontSize: 13, color: "var(--text-secondary)" }}>Loading editor...</p>
        </div>
      </div>
    ),
  }
);

const PdfEditorShell = dynamic(
  () => import("@/components/editor/PdfEditorShell"),
  { ssr: false, loading: () => <div style={{ minHeight: "100dvh", display: "grid", placeItems: "center", background: "var(--editor-workspace)" }}>Loading PDF editor…</div> }
);

function getExtension(filename: string): string {
  return filename.split(".").pop()?.toLowerCase() || "";
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

function simpleMarkdownToHtml(md: string): string {
  let html = md;
  html = html.replace(/^#### (.+)$/gm, "<h4>$1</h4>");
  html = html.replace(/^### (.+)$/gm, "<h3>$1</h3>");
  html = html.replace(/^## (.+)$/gm, "<h2>$1</h2>");
  html = html.replace(/^# (.+)$/gm, "<h1>$1</h1>");
  html = html.replace(/\*\*\*(.+?)\*\*\*/g, "<strong><em>$1</em></strong>");
  html = html.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/\*(.+?)\*/g, "<em>$1</em>");
  html = html.replace(/```([\s\S]*?)```/g, "<pre><code>$1</code></pre>");
  html = html.replace(/`([^`]+)`/g, "<code>$1</code>");
  html = html.replace(/^> (.+)$/gm, "<blockquote>$1</blockquote>");
  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
  html = html.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img src="$2" alt="$1" />');
  html = html.replace(/^---$/gm, "<hr />");
  html = html.replace(/^- (.+)$/gm, "<li>$1</li>");
  html = html.replace(/(<li>[\s\S]*<\/li>)/g, "<ul>$1</ul>");
  html = html.replace(/\n{2,}/g, "</p><p>");
  html = "<p>" + html + "</p>";
  html = html.replace(/<p><\/p>/g, "");
  html = html.replace(/<p>(<h[1-6]>)/g, "$1");
  html = html.replace(/(<\/h[1-6]>)<\/p>/g, "$1");
  html = html.replace(/<p>(<ul>)/g, "$1");
  html = html.replace(/(<\/ul>)<\/p>/g, "$1");
  html = html.replace(/<p>(<blockquote>)/g, "$1");
  html = html.replace(/(<\/blockquote>)<\/p>/g, "$1");
  html = html.replace(/<p>(<pre>)/g, "$1");
  html = html.replace(/(<\/pre>)<\/p>/g, "$1");
  html = html.replace(/<p>(<hr \/>)/g, "$1");
  return html;
}

function EditorPageInner() {
  const searchParams = useSearchParams();
  const fileUrl = searchParams.get("fileUrl") || "";
  const filename = searchParams.get("filename") || "";
  const recipientCode = searchParams.get("code") || "";
  const transferId = searchParams.get("transfer") || "";
  const requestedType = searchParams.get("type") || "";

  const hasFileUrl = !!fileUrl || !!transferId;

  const [loading, setLoading] = useState(true);
  const [loadingLabel, setLoadingLabel] = useState("Opening document...");
  const [error, setError] = useState<string | null>(null);
  const [fileName, setFileName] = useState(filename || "Untitled document");
  const [fileType, setFileType] = useState("docx");
  const [fileSize, setFileSize] = useState("\u2014");
  const [content, setContent] = useState("");
  const [docxBuffer, setDocxBuffer] = useState<ArrayBuffer | null>(null);
  const [nativeImport,setNativeImport]=useState<NativeImport|null>(null);
  const [pdfBuffer, setPdfBuffer] = useState<ArrayBuffer | null>(null);
  const [loadKey, setLoadKey] = useState(0);
  const [retryCount, setRetryCount] = useState(0);
  const importController=useRef<AbortController|null>(null);
  const sessionRef=useRef(''), sourceSaved=useRef(false), booted=useRef(false), restoredFile=useRef(false);
  const [sessionId,setSessionId]=useState('');
  const [sessionReady,setSessionReady]=useState(false);
  const [storageUnavailable,setStorageUnavailable]=useState(false);
  useActiveEditingSession(sessionId);
  useEffect(()=>()=>importController.current?.abort(),[]);

  const API_URL = process.env.NEXT_PUBLIC_API_URL || "https://api.getzipdrop.com";

  const isExternalUrl = (url: string): boolean => {
    if (url.startsWith("blob:") || url.startsWith("data:")) return false;
    try {
      const parsed = new URL(url);
      return parsed.origin !== window.location.origin;
    } catch {
      return false;
    }
  };

  const getProxyUrl = (url: string, filename: string): string => {
    const params = new URLSearchParams({ url, filename });
    return `/api/proxy-file?${params.toString()}`;
  };

  const processFile = useCallback(async (url: string, name: string) => {
    importController.current?.abort();const controller=new AbortController();importController.current=controller;
    try {
      setLoading(true);
      setError(null);

      const ext = getExtension(name);
      setFileType(ext);
      setFileName(name);
      setPdfBuffer(null);
      setNativeImport(null);
      setLoadingLabel(ext === "pdf" ? "Preparing PDF..." : "Opening document...");

      const fetchUrl = process.env.NEXT_PUBLIC_ZIPDROP_CLOUDFLARE === "1"
        ? new URL(url, API_URL).href
        : isExternalUrl(url) ? getProxyUrl(url, name) : url;
      const fetched = await fetch(fetchUrl,{signal:controller.signal});
      const response = fetched;

      if (!response.ok) {
        if (ext === "pdf" && response.status === 404) {
          throw new Error(
            "The PDF could not be found. The share link may have expired or the file was removed."
          );
        }
        throw new Error(`Failed to fetch file: ${response.status} ${response.statusText}`);
      }

      const source = await response.blob();
      const documentResponse = new Response(source);
      const contentLength = response.headers.get("content-length");
      if (contentLength) setFileSize(formatFileSize(Number(contentLength)));

      if (ext === "pdf") {
        setLoadingLabel("Preparing native PDF editor...");
        const pdfBuffer = await documentResponse.arrayBuffer();
        setContent("");
        setDocxBuffer(null);
        setPdfBuffer(pdfBuffer);
        setFileName(name);
        setFileType("pdf");
      } else if (ext === "txt") {
        const text = await documentResponse.text();
        setDocxBuffer(null);
        setContent(text.split("\n").map((l) => `<p>${l || "&nbsp;"}</p>`).join(""));
      } else if (ext === "md" || ext === "markdown") {
        const text = await documentResponse.text();
        setDocxBuffer(null);
        setContent(simpleMarkdownToHtml(text));
      } else if (ext === "html") {
        const text = await documentResponse.text();
        setDocxBuffer(null);
        setContent(text);
      } else if (["docx","docm","doc","odt","rtf"].includes(ext)) {
        let arrayBuffer = await documentResponse.arrayBuffer();
        if(["doc","odt","rtf"].includes(ext)){
          setLoadingLabel("Converting to DOCX with LibreOffice…");
          const form=new FormData();form.append("file",new Blob([arrayBuffer]),name);
          const converted=await fetch("/api/editor/import-docx",{method:"POST",body:form,signal:controller.signal});
          if(!converted.ok){const message=await converted.json();throw new Error(message.error||"Unable to convert this document to DOCX.");}
          arrayBuffer=await converted.arrayBuffer();
        }
        const legacy=new URLSearchParams(window.location.search).get("docxImport")==="legacy" || localStorage.getItem("zipdrop.docxImport.legacy")==="true";
        if(!legacy){setLoadingLabel("Reading native DOCX formatting…");setNativeImport(await parseDocxInWorker(arrayBuffer,controller.signal));}
        setContent("");
        setDocxBuffer(arrayBuffer);
      } else {
        const text = await documentResponse.text();
        setDocxBuffer(null);
        setContent(text.split("\n").map((l) => `<p>${l || "&nbsp;"}</p>`).join(""));
      }
      if(sessionRef.current && !sourceSaved.current){
        const kind:SessionKind=ext==='pdf'?'pdf':'word';
        const sourceParams=new URLSearchParams(window.location.search);
        const code=sourceParams.get('code')||undefined;
        try{await saveSession(sessionInput(sessionRef.current,kind,name,source.type,source,code,sourceParams.has('transfer')?'handoff':undefined));sourceSaved.current=true;}
        catch{setStorageUnavailable(true);}
      }
      setLoadKey((k) => k + 1);
    } catch (err) {
      if(controller.signal.aborted)return;
      const message = err instanceof Error ? err.message : "Failed to load file";
      setError(message);
    } finally {
      if(!controller.signal.aborted)setLoading(false);
    }
  }, [API_URL]);

  useEffect(()=>{
    if(booted.current)return;
    booted.current=true;
    const url=new URL(window.location.href);
    const requested=url.searchParams.get('session');
    let id=isSessionId(requested)?requested:newSessionId();
    if(requested!==id){url.searchParams.set('session',id);window.history.replaceState(window.history.state,'',url);}
    sessionRef.current=id;
    void (async()=>{
      try{
        if(await isSessionActiveElsewhere(id)){
          const copy=await forkSession(id);
          if(copy){id=copy.id;sessionRef.current=id;url.searchParams.set('session',id);window.history.replaceState(window.history.state,'',url);}
        }
        setSessionId(id);
        const saved=await readSession(id);
        if(!saved&&isSessionId(requested)&&!fileUrl&&!transferId){
          setError('This local draft is unavailable or has expired. Open a file to start a new session.');
          setLoading(false);return;
        }
        if(saved){sourceSaved.current=true;
          if(saved.source){restoredFile.current=true;const local=URL.createObjectURL(saved.source);try{await processFile(local,saved.filename);}finally{URL.revokeObjectURL(local);}return;}
          if(saved.kind==='pdf' && saved.draft && typeof saved.draft==='object' && 'bytes' in saved.draft){
            const bytes=(saved.draft as {bytes:Uint8Array}).bytes;
            if(bytes instanceof Uint8Array){restoredFile.current=true;const local=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:'application/pdf'}));try{await processFile(local,saved.filename);}finally{URL.revokeObjectURL(local);}return;}
          }
          if(saved.kind==='word'){setFileName(saved.filename);setFileType('docx');setLoading(false);return;}
        }else if(!fileUrl&&!transferId){
          const kind=requestedType==='pdf'?'pdf':'word';
          try{await saveSession(sessionInput(id,kind,kind==='pdf'?'Untitled PDF.pdf':'Untitled document',''));sourceSaved.current=true;}catch{setStorageUnavailable(true);}
        }
        setSessionReady(true);
      }catch{setSessionReady(true);}
    })().finally(()=>setSessionReady(true));
  },[processFile,fileUrl,transferId,requestedType]);

  useEffect(() => {
    if(!sessionReady || restoredFile.current)return;
    if (fileUrl && filename) {
      if(sourceSaved.current)return;
      processFile(fileUrl, filename);
    } else if (!fileUrl && !transferId) {
      if (requestedType === "pdf") {
        void PDFDocument.create().then(async (document) => {
          document.addPage([612, 792]);
          const bytes = await document.save();
          setPdfBuffer(bytes.buffer as ArrayBuffer);
          setFileName("Untitled PDF.pdf");
          setFileType("pdf");
          setFileSize(`${bytes.byteLength} B`);
          setLoading(false);
        });
      } else {
        setLoading(false);
      }
    }
  }, [fileUrl, filename, requestedType, transferId, processFile, sessionReady]);

  const openNewFile=useCallback((file:File)=>{
    const id=newSessionId();sessionRef.current=id;sourceSaved.current=false;restoredFile.current=true;setSessionId(id);setStorageUnavailable(false);
    const url=new URL(window.location.href);['fileUrl','filename','transfer','code'].forEach(key=>url.searchParams.delete(key));url.searchParams.set('session',id);
    window.history.replaceState(window.history.state,'',url);
    clearActiveWordRecovery();const local=URL.createObjectURL(file);
    void processFile(local,file.name).finally(()=>URL.revokeObjectURL(local));
  },[processFile]);

  useEffect(() => {
    if (!transferId || !sessionReady || sourceSaved.current) return;

    let cancelled = false;
    let objectUrl: string | null = null;

    const loadGeneratedFile = async () => {
      try {
        setLoading(true);
        setError(null);
        setLoadingLabel("Opening document...");

        void cleanupExpiredTransfers().catch(() => undefined);
        const transfer = await getGeneratedFileTransfer(transferId);
        if (cancelled) return;

        setLoadingLabel("Preparing document...");
        setFileName(transfer.filename);
        setFileType(transfer.extension);
        setFileSize(formatFileSize(transfer.size));

        const generatedFile = new File([transfer.blob], transfer.filename, {
          type: transfer.mimeType,
        });
        objectUrl = URL.createObjectURL(generatedFile);
        await processFile(objectUrl, generatedFile.name);
      } catch (err) {
        if (!cancelled) {
          setError(describeTransferError(err));
        }
      } finally {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        if (!cancelled) setLoading(false);
      }
    };

    void loadGeneratedFile();

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [transferId, processFile, retryCount,sessionReady]);

  useEffect(() => {
    if (!hasFileUrl && !recipientCode) {
      trackToolOpen("Online Word Editor", "editor");
    }
  }, [hasFileUrl, recipientCode]);

  if (error) {
    return (
      <div style={{ 
        minHeight: "100dvh", 
        background: "var(--editor-workspace)",
        display: "flex",
        flexDirection: "column",
      }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100dvh", background: "var(--editor-workspace)", flexDirection: "column", gap: 16 }}>
          <div style={{ width: 56, height: 56, borderRadius: 12, background: "var(--danger-light)", border: "1px solid rgba(214,69,69,0.20)", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--danger)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <line x1="15" y1="9" x2="9" y2="15" />
              <line x1="9" y1="9" x2="15" y2="15" />
            </svg>
          </div>
          <p style={{ color: "var(--danger)", fontSize: 15, fontWeight: 600 }}>Unable to open this document</p>
          <p style={{ color: "var(--text-secondary)", fontSize: 13, maxWidth: 400, textAlign: "center", padding: "0 16px", overflowWrap: "anywhere" }}>{error}</p>
          {transferId && (
            <button
              type="button"
              onClick={() => {
                setError(null);
                setLoading(true);
                setRetryCount((count) => count + 1);
              }}
              className="btn-cyan"
              style={{ padding: "10px 18px", marginTop: 4 }}
            >
              Retry
            </button>
          )}
          <Link href="/" style={{ color: "var(--primary-teal)", fontSize: 13, marginTop: 8 }}>Go to ZipDrop</Link>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div style={{ 
        minHeight: "100dvh", 
        background: "var(--editor-workspace)",
        display: "flex",
        flexDirection: "column",
      }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100dvh", background: "var(--editor-workspace)" }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 20 }}>
            <div style={{ width: 40, height: 40, border: "2px solid var(--teal-light)", borderTop: "2px solid var(--primary-teal)", borderRadius: "50%", animation: "spin 1s linear infinite" }} />
            <p style={{ fontSize: 13, color: "var(--text-secondary)" }}>{loadingLabel}</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ 
      minHeight: "100dvh", 
      background: "var(--editor-workspace)",
      display: "flex",
      flexDirection: "column",
    }}>
      {!pdfBuffer ? <EditorShell
        fileName={fileName}
        fileType={fileType}
        fileSize={fileSize}
        initialContent={content}
        docxBuffer={docxBuffer}
        nativeImport={nativeImport}
        loadKey={loadKey}
        hasFileUrl={hasFileUrl}
        recipientCode={recipientCode}
        documentIdentity={sessionId}
        editingSessionId={sessionId}
        storageUnavailable={storageUnavailable}
        onBack={() => (window.history.length > 1 ? window.history.back() : (window.location.href = "/"))}
        onFileSelect={(file) => {
          openNewFile(file);
        }}
        onRename={(name) => setFileName(name)}
      /> : (
        <PdfEditorShell
          fileName={fileName}
          pdfBuffer={pdfBuffer}
          documentIdentity={sessionId}
          editingSessionId={sessionId}
          onBack={() => (window.history.length > 1 ? window.history.back() : (window.location.href = "/"))}
          onFileSelect={(file) => {
            openNewFile(file);
          }}
          onRename={(name) => setFileName(name)}
        />
      )}

    </div>
  );
}

export default function EditorPage() {
  return (
    <Suspense
      fallback={
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100dvh", background: "var(--editor-workspace)" }}>
          <div style={{ width: 40, height: 40, border: "2px solid var(--teal-light)", borderTop: "2px solid var(--primary-teal)", borderRadius: "50%", animation: "spin 1s linear infinite" }} />
        </div>
      }
    >
      <EditorPageInner />
    </Suspense>
  );
}
