const configuredApi = process.env.NEXT_PUBLIC_API_URL || "https://api.getzipdrop.com";
const localApiConfigured = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(configuredApi);
const browserIsRemote = typeof window !== "undefined" && !/^(localhost|127\.0\.0\.1|\[::1\])$/i.test(window.location.hostname);
const API = localApiConfigured && browserIsRemote ? "https://api.getzipdrop.com" : configuredApi;
const configuredSignaling = process.env.NEXT_PUBLIC_P2P_SIGNALING_URL;
const SIGNALING_URL = configuredSignaling && !(browserIsRemote && /^wss?:\/\/(localhost|127\.0\.0\.1|\[::1\])/i.test(configuredSignaling))
  ? configuredSignaling
  : `${API.replace(/^http/, "ws")}/ws/p2p`;

const MIN_CHUNK_SIZE = 64 * 1024;
const INITIAL_CHUNK_SIZE = 64 * 1024;
// Keep messages below the conservative SCTP limit used by Chromium, Firefox and
// Safari. The negotiated value is still honoured, but never allowed to grow
// into the size range that caused browser-specific `max-message-size` failures.
const MAX_CHUNK_SIZE = 256 * 1024;
const LOW_BUFFER = 1 * 1024 * 1024;
const HIGH_BUFFER = 4 * 1024 * 1024;
const REGISTRATION_TIMEOUT_MS = 15_000;
const NEGOTIATION_TIMEOUT_MS = 90_000;
const HEARTBEAT_MS = 10_000;
const ICE_RESTART_DELAY_MS = 3_000;

export type P2PState = "connecting" | "waiting" | "transferring" | "completed" | "disconnected";

export interface P2PProgress {
  receiverId?: string;
  receiverCount?: number;
  fileIndex: number;
  fileCount: number;
  fileName: string;
  fileBytes: number;
  totalBytes: number;
  transferredBytes: number;
  speedBytesPerSecond: number;
  etaSeconds: number;
  rttMs?: number;
  candidateType?: string;
  bufferedAmount?: number;
}

export interface P2PReceiverSummary {
  receiverId: string;
  state: "queued" | "connecting" | "transferring" | "completed" | "disconnected";
  progress?: P2PProgress;
}

export interface P2PSenderSession { code: string; cancel: () => void; completion: Promise<void>; }
type Signal = { description?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit };
type P2PMessage = { type?: string; receiverId?: string; signal?: Signal; reason?: string; position?: number };

function iceServers(): RTCIceServer[] {
  const configured = process.env.NEXT_PUBLIC_TURN_URL;
  return [{ urls: "stun:stun.l.google.com:19302" }, ...(configured ? [{ urls: configured, username: process.env.NEXT_PUBLIC_TURN_USERNAME, credential: process.env.NEXT_PUBLIC_TURN_CREDENTIAL }] : [])];
}

export async function createP2PSession(): Promise<string> {
  const response = await fetch(`${API}/api/p2p/session`, { method: "POST" });
  const data = await response.json().catch(() => ({} as { code?: string; error?: string }));
  if (!response.ok || typeof data.code !== "string") throw new Error(data.error || "Direct transfer is temporarily unavailable.");
  return data.code;
}

function send(socket: WebSocket, message: unknown) { if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message)); }
function asError(value: unknown, fallback: string): Error { return value instanceof Error ? value : new Error(fallback); }
function safeReceiverId(value: unknown): value is string { return typeof value === "string" && /^[A-Za-z0-9_-]{8,80}$/.test(value); }

function waitForBuffer(channel: RTCDataChannel): Promise<void> {
  if (channel.readyState !== "open") return Promise.reject(new Error("The direct transfer channel closed."));
  if (channel.bufferedAmount <= HIGH_BUFFER) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = window.setInterval(() => {
      if (channel.readyState !== "open") finish(new Error("The direct transfer channel closed."));
      else if (channel.bufferedAmount <= LOW_BUFFER) finish();
    }, 40);
    const finish = (error?: Error) => {
      if (timer !== undefined) window.clearInterval(timer);
      channel.removeEventListener("bufferedamountlow", onLow);
      if (error) reject(error);
      else resolve();
    };
    const onLow = () => { if (channel.bufferedAmount <= LOW_BUFFER) finish(); };
    channel.addEventListener("bufferedamountlow", onLow);
  });
}

async function createHasher(): Promise<{ update(data: Uint8Array): void; digest(): string }> {
  const { createSHA256 } = await import("hash-wasm");
  const hasher = await createSHA256();
  hasher.init();
  return { update: (data) => { hasher.update(data); }, digest: () => hasher.digest() };
}

export async function startP2PSender(
  files: File[], onState: (state: P2PState) => void, onProgress: (progress: P2PProgress) => void,
  onError?: (error: Error) => void, existingCode?: string, onReady?: (cancel: () => void) => void,
  onReceivers?: (receivers: P2PReceiverSummary[]) => void,
): Promise<P2PSenderSession> {
  const code = existingCode || await createP2PSession();
  const socket = new WebSocket(SIGNALING_URL);
  const peers = new Map<string, SenderPeer>();
  const receiverStates = new Map<string, P2PReceiverSummary>();
  let cancelled = false;
  let sessionEnded = false;
  let heartbeat: number | undefined;
  let registrationTimer: number | undefined;
  let statsTimer: number | undefined;
  let registrationResolve!: () => void;
  let registrationReject!: (error: Error) => void;
  const registration = new Promise<void>((resolve, reject) => { registrationResolve = resolve; registrationReject = reject; });
  let completionResolve!: () => void;
  let completionReject!: (error: Error) => void;
  const completion = new Promise<void>((resolve, reject) => { completionResolve = resolve; completionReject = reject; });
  void registration.catch(() => undefined);
  void completion.catch(() => undefined);

  interface SenderPeer {
    receiverId: string;
    peer: RTCPeerConnection;
    channel: RTCDataChannel;
    pendingCandidates: RTCIceCandidateInit[];
    remoteDescriptionSet: boolean;
    restartAttempts: number;
    restartTimer?: number;
    negotiationTimer?: number;
    transferStartedAt: number;
    transferredBytes: number;
    chunkSize: number;
    messageSizeLimit: number;
    batchAck: Promise<void>;
    resolveBatchAck: () => void;
    closed: boolean;
  }

  const totalBytes = files.reduce((sum, file) => sum + file.size, 0);
  const updateReceivers = () => onReceivers?.(Array.from(receiverStates.values()));
  const activeCount = () => Array.from(receiverStates.values()).filter((receiver) => receiver.state === "connecting" || receiver.state === "transferring").length;
  const setState = () => onState(sessionEnded ? "disconnected" : activeCount() ? "transferring" : "waiting");
  const updateReceiver = (receiverId: string, state: P2PReceiverSummary["state"], progress?: P2PProgress) => {
    receiverStates.set(receiverId, { receiverId, state, progress });
    updateReceivers();
    setState();
  };
  const clearPeerTimers = (peer: SenderPeer) => {
    if (peer.restartTimer !== undefined) window.clearTimeout(peer.restartTimer);
    if (peer.negotiationTimer !== undefined) window.clearTimeout(peer.negotiationTimer);
    peer.restartTimer = undefined;
    peer.negotiationTimer = undefined;
  };
  const closePeer = (receiverId: string, state: "completed" | "disconnected", reason?: string) => {
    const peer = peers.get(receiverId);
    if (!peer || peer.closed) return;
    peer.closed = true;
    clearPeerTimers(peer);
    if (peer.channel.readyState !== "closed") peer.channel.close();
    if (peer.peer.signalingState !== "closed") peer.peer.close();
    peers.delete(receiverId);
    updateReceiver(receiverId, state, receiverStates.get(receiverId)?.progress);
    if (state === "disconnected" && reason) {
      send(socket, { type: "peer-ended", receiverId, reason });
      onError?.(new Error(`Receiver ${receiverId} disconnected: ${reason}`));
    }
  };
  const cleanup = () => {
    if (heartbeat !== undefined) window.clearInterval(heartbeat);
    if (registrationTimer !== undefined) window.clearTimeout(registrationTimer);
    if (statsTimer !== undefined) window.clearInterval(statsTimer);
    heartbeat = undefined; registrationTimer = undefined; statsTimer = undefined;
    for (const [receiverId, peer] of peers) {
      clearPeerTimers(peer);
      if (peer.channel.readyState !== "closed") peer.channel.close();
      if (peer.peer.signalingState !== "closed") peer.peer.close();
      receiverStates.set(receiverId, { receiverId, state: "disconnected", progress: receiverStates.get(receiverId)?.progress });
    }
    peers.clear();
    updateReceivers();
    if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) socket.close();
  };
  const failSession = (value: unknown) => {
    if (cancelled || sessionEnded) return;
    const error = asError(value, "Direct transfer failed.");
    sessionEnded = true;
    cleanup();
    onState("disconnected");
    registrationReject(error);
    completionReject(error);
    onError?.(error);
  };
  const cancel = () => {
    if (cancelled || sessionEnded) return;
    cancelled = true; sessionEnded = true; cleanup(); onState("disconnected");
    registrationReject(new Error("Direct transfer cancelled."));
    completionResolve();
  };
  onReady?.(cancel);

  const restartIce = async (peer: SenderPeer) => {
    if (peer.closed || cancelled || sessionEnded || peer.peer.signalingState === "closed") return;
    if (peer.restartAttempts >= 3) return closePeer(peer.receiverId, "disconnected", "ICE restart limit reached");
    peer.restartAttempts++;
    try {
      peer.peer.restartIce();
      const offer = await peer.peer.createOffer({ iceRestart: true });
      await peer.peer.setLocalDescription(offer);
      send(socket, { type: "signal", receiverId: peer.receiverId, signal: { description: peer.peer.localDescription } });
    } catch (error) { closePeer(peer.receiverId, "disconnected", asError(error, "ICE restart failed").message); }
  };
  const scheduleIceRestart = (peer: SenderPeer) => {
    if (peer.restartTimer !== undefined || peer.closed) return;
    peer.restartTimer = window.setTimeout(() => { peer.restartTimer = undefined; void restartIce(peer); }, ICE_RESTART_DELAY_MS);
  };
  const reportStats = async (peer: SenderPeer) => {
    if (peer.closed) return;
    try {
      const stats = await peer.peer.getStats();
      let rttMs: number | undefined;
      let candidateType: string | undefined;
      stats.forEach((report) => {
        if (report.type === "candidate-pair" && report.state === "succeeded" && report.nominated) {
          const local = stats.get(report.localCandidateId);
          candidateType = local?.candidateType;
          if (typeof report.currentRoundTripTime === "number") rttMs = report.currentRoundTripTime * 1000;
        }
      });
      const summary = receiverStates.get(peer.receiverId);
      if (summary?.progress) onProgress({ ...summary.progress, rttMs, candidateType, bufferedAmount: peer.channel.bufferedAmount });
    } catch { /* Diagnostic stats are optional. */ }
  };
  const transferPeer = async (peer: SenderPeer) => {
    try {
      peer.transferStartedAt = performance.now();
      peer.transferredBytes = 0;
      peer.channel.send(JSON.stringify({ type: "batch", files: files.length, totalBytes }));
      for (let fileIndex = 0; fileIndex < files.length; fileIndex++) {
        const file = files[fileIndex];
        const relativePath = (file as File & { relativePath?: string }).relativePath || file.name;
        const hasher = await createHasher();
        const totalChunks = Math.ceil(file.size / peer.chunkSize);
        peer.channel.send(JSON.stringify({ type: "file-start", fileIndex, name: relativePath, size: file.size, mimeType: file.type || "application/octet-stream", totalChunks }));
        let offset = 0;
        let chunkIndex = 0;
        while (offset < file.size || (file.size === 0 && chunkIndex === 0)) {
          if (cancelled || peer.closed || peer.channel.readyState !== "open") throw new Error("Receiver connection closed.");
          await waitForBuffer(peer.channel);
          const end = file.size === 0 ? 0 : Math.min(file.size, offset + peer.chunkSize);
          const buffer = await file.slice(offset, end).arrayBuffer();
          hasher.update(new Uint8Array(buffer));
          peer.channel.send(JSON.stringify({ type: "chunk", index: chunkIndex, size: buffer.byteLength }));
          peer.channel.send(buffer);
          peer.transferredBytes += buffer.byteLength;
          offset = end; chunkIndex++;
          if (peer.channel.bufferedAmount < LOW_BUFFER && peer.chunkSize < peer.messageSizeLimit) peer.chunkSize = Math.min(peer.messageSizeLimit, Math.round(peer.chunkSize * 1.25));
          else if (peer.channel.bufferedAmount > HIGH_BUFFER && peer.chunkSize > MIN_CHUNK_SIZE) peer.chunkSize = Math.max(MIN_CHUNK_SIZE, Math.floor(peer.chunkSize / 2));
          const speed = peer.transferredBytes / Math.max(0.001, (performance.now() - peer.transferStartedAt) / 1000);
          const progress: P2PProgress = { receiverId: peer.receiverId, receiverCount: activeCount(), fileIndex, fileCount: files.length, fileName: relativePath, fileBytes: file.size, totalBytes, transferredBytes: peer.transferredBytes, speedBytesPerSecond: speed, etaSeconds: speed > 0 ? (totalBytes - peer.transferredBytes) / speed : 0, bufferedAmount: peer.channel.bufferedAmount };
          updateReceiver(peer.receiverId, "transferring", progress);
          onProgress(progress);
        }
        peer.channel.send(JSON.stringify({ type: "file-end", fileIndex, sha256: hasher.digest() }));
      }
      peer.channel.send(JSON.stringify({ type: "batch-end" }));
      await Promise.race([peer.batchAck, new Promise<void>((_, reject) => window.setTimeout(() => reject(new Error("The receiver did not acknowledge the completed transfer.")), 60_000))]);
      updateReceiver(peer.receiverId, "completed", receiverStates.get(peer.receiverId)?.progress);
      closePeer(peer.receiverId, "completed");
    } catch (error) { closePeer(peer.receiverId, "disconnected", asError(error, "Direct transfer failed").message); }
  };
  const createPeer = (receiverId: string) => {
    if (peers.has(receiverId) || cancelled || sessionEnded) return;
    const peer: SenderPeer = {
      receiverId, peer: new RTCPeerConnection({ iceServers: iceServers() }), channel: null as unknown as RTCDataChannel,
      pendingCandidates: [], remoteDescriptionSet: false, restartAttempts: 0, transferStartedAt: 0,
      transferredBytes: 0, chunkSize: INITIAL_CHUNK_SIZE, messageSizeLimit: INITIAL_CHUNK_SIZE, batchAck: Promise.resolve(), resolveBatchAck: () => undefined, closed: false,
    };
    peer.channel = peer.peer.createDataChannel("zipdrop-files", { ordered: true });
    peer.channel.bufferedAmountLowThreshold = LOW_BUFFER;
    peer.batchAck = new Promise<void>((resolve) => { peer.resolveBatchAck = resolve; });
    peers.set(receiverId, peer); updateReceiver(receiverId, "connecting");
    peer.peer.onicecandidate = event => { if (event.candidate) send(socket, { type: "signal", receiverId, signal: { candidate: event.candidate } }); };
    peer.peer.onconnectionstatechange = () => {
      if (peer.peer.connectionState === "connected") { if (peer.negotiationTimer !== undefined) window.clearTimeout(peer.negotiationTimer); peer.negotiationTimer = undefined; }
      else if (peer.peer.connectionState === "disconnected") scheduleIceRestart(peer);
      else if (peer.peer.connectionState === "failed" || peer.peer.connectionState === "closed") void restartIce(peer);
    };
    peer.peer.oniceconnectionstatechange = () => { if (peer.peer.iceConnectionState === "disconnected") scheduleIceRestart(peer); else if (peer.peer.iceConnectionState === "failed") void restartIce(peer); };
    peer.channel.onopen = () => {
      const negotiatedLimit = peer.peer.sctp?.maxMessageSize;
      peer.messageSizeLimit = Number.isFinite(negotiatedLimit) && (negotiatedLimit || 0) > 0 ? Math.max(MIN_CHUNK_SIZE, Math.min(MAX_CHUNK_SIZE, (negotiatedLimit as number) - 1024)) : 256 * 1024;
      peer.chunkSize = Math.min(peer.chunkSize, peer.messageSizeLimit);
      updateReceiver(receiverId, "transferring");
      void transferPeer(peer);
    };
    peer.channel.onmessage = event => { if (typeof event.data === "string") { try { if ((JSON.parse(event.data) as { type?: string }).type === "batch-ack") peer.resolveBatchAck(); } catch { /* ignore */ } } };
    peer.channel.onerror = () => closePeer(receiverId, "disconnected", "Data channel error");
    peer.negotiationTimer = window.setTimeout(() => closePeer(receiverId, "disconnected", "Receiver negotiation timed out"), NEGOTIATION_TIMEOUT_MS);
    void peer.peer.createOffer().then(async offer => { await peer.peer.setLocalDescription(offer); send(socket, { type: "signal", receiverId, signal: { description: peer.peer.localDescription } }); }).catch(error => closePeer(receiverId, "disconnected", asError(error, "Offer creation failed").message));
  };

  socket.onopen = () => { send(socket, { type: "register", code }); registrationTimer = window.setTimeout(() => failSession(new Error("Direct transfer registration timed out.")), REGISTRATION_TIMEOUT_MS); };
  socket.onerror = () => failSession(new Error("Signalling connection failed."));
  socket.onclose = () => { if (!cancelled && !sessionEnded) failSession(new Error("Signalling connection closed.")); };
  socket.onmessage = async event => {
    try {
      const message = JSON.parse(String(event.data)) as P2PMessage;
      if (message.type === "registered") {
        if (registrationTimer !== undefined) window.clearTimeout(registrationTimer);
        registrationTimer = undefined; onState("waiting"); heartbeat = window.setInterval(() => send(socket, { type: "heartbeat" }), HEARTBEAT_MS); registrationResolve();
      } else if (message.type === "peer-queued" && safeReceiverId(message.receiverId)) updateReceiver(message.receiverId, "queued");
      else if (message.type === "peer-joined" && safeReceiverId(message.receiverId)) createPeer(message.receiverId);
      else if (message.type === "peer-left" && safeReceiverId(message.receiverId)) closePeer(message.receiverId, "disconnected", "Receiver left");
      else if (message.type === "signal" && safeReceiverId(message.receiverId) && message.signal) {
        const peer = peers.get(message.receiverId); if (!peer || peer.closed) return;
        if (message.signal.description?.type === "answer") {
          await peer.peer.setRemoteDescription(message.signal.description); peer.remoteDescriptionSet = true;
          for (const candidate of peer.pendingCandidates.splice(0)) await peer.peer.addIceCandidate(candidate);
        } else if (message.signal.candidate) {
          if (peer.remoteDescriptionSet) await peer.peer.addIceCandidate(message.signal.candidate); else peer.pendingCandidates.push(message.signal.candidate);
        }
      } else if (message.type === "session-ended") failSession(new Error(message.reason || "Direct transfer ended."));
    } catch (error) { failSession(error); }
  };
  statsTimer = window.setInterval(() => { for (const peer of peers.values()) void reportStats(peer); }, 2_000);
  await registration;
  return { code, cancel, completion };
}

interface ReceiverCurrentFile {
  name: string;
  size: number;
  mimeType: string;
  chunks: ArrayBuffer[];
  received: number;
  nextChunk: number;
  hasher: { update(data: Uint8Array): void; digest(): string };
  writer?: FileSystemWritableFileStream;
  handle?: FileSystemFileHandle;
}

export async function receiveP2P(
  code: string, onState: (state: P2PState) => void, onProgress: (progress: P2PProgress) => void,
): Promise<Array<{ file_name: string; file_size: number; mime_type: string; file_url: string }>> {
  const socket = new WebSocket(SIGNALING_URL);
  const peer = new RTCPeerConnection({ iceServers: iceServers() });
  const files: Array<{ file_name: string; file_size: number; mime_type: string; file_url: string }> = [];
  let receiverId = "";
  let current: ReceiverCurrentFile | null = null;
  let batchTotal = 0; let batchTransferred = 0; let fileCount = 0; let transferStartedAt = 0;
  let heartbeat: number | undefined; let restartTimer: number | undefined; let negotiationTimer: number | undefined; let statsTimer: number | undefined;
  let remoteDescriptionSet = false; let settled = false;
  let lastProgress: P2PProgress | null = null;
  const pendingCandidates: RTCIceCandidateInit[] = [];
  let resolveFinished!: (value: Array<{ file_name: string; file_size: number; mime_type: string; file_url: string }>) => void;
  let rejectFinished!: (error: Error) => void;
  const finished = new Promise<Array<{ file_name: string; file_size: number; mime_type: string; file_url: string }>>((resolve, reject) => { resolveFinished = resolve; rejectFinished = reject; });
  void finished.catch(() => undefined);
  const cleanup = () => {
    if (heartbeat !== undefined) window.clearInterval(heartbeat);
    if (restartTimer !== undefined) window.clearTimeout(restartTimer);
    if (negotiationTimer !== undefined) window.clearTimeout(negotiationTimer);
    if (statsTimer !== undefined) window.clearInterval(statsTimer);
    heartbeat = undefined; restartTimer = undefined; negotiationTimer = undefined; statsTimer = undefined;
    if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) socket.close();
    if (peer.signalingState !== "closed") peer.close();
  };
  const fail = (value: unknown) => { if (settled) return; settled = true; cleanup(); onState("disconnected"); rejectFinished(asError(value, "Direct transfer failed.")); };
  const complete = () => { if (settled) return; settled = true; cleanup(); onState("completed"); resolveFinished(files); };
  const restartIce = async () => {
    if (settled || peer.signalingState === "closed" || !remoteDescriptionSet) return;
    try { peer.restartIce(); const offer = await peer.createOffer({ iceRestart: true }); await peer.setLocalDescription(offer); send(socket, { type: "signal", signal: { description: peer.localDescription } }); }
    catch (error) { fail(error); }
  };
  const scheduleRestart = () => { if (restartTimer === undefined) restartTimer = window.setTimeout(() => { restartTimer = undefined; void restartIce(); }, ICE_RESTART_DELAY_MS); };
  socket.onopen = () => { send(socket, { type: "join", code: code.toUpperCase() }); heartbeat = window.setInterval(() => send(socket, { type: "heartbeat" }), HEARTBEAT_MS); onState("connecting"); };
  socket.onerror = () => fail(new Error("Direct transfer signalling failed."));
  socket.onclose = () => { if (!settled) fail(new Error("Sender disconnected.")); };
  socket.onmessage = async event => {
    try {
      const message = JSON.parse(String(event.data)) as P2PMessage;
      if (message.type === "joined") {
        if (typeof message.receiverId === "string") receiverId = message.receiverId;
        negotiationTimer = window.setTimeout(() => fail(new Error("The direct transfer connection timed out.")), NEGOTIATION_TIMEOUT_MS);
      } else if (message.type === "queued") {
        if (typeof message.receiverId === "string") receiverId = message.receiverId;
        onState("waiting");
      } else if (message.type === "session-not-found") fail(new Error("No active direct transfer was found for that code."));
      else if (message.type === "session-full") fail(new Error("This direct transfer has reached its temporary receiver limit."));
      else if (message.type === "signal" && message.signal) {
        if (message.signal.description) {
          await peer.setRemoteDescription(message.signal.description); remoteDescriptionSet = true;
          for (const candidate of pendingCandidates.splice(0)) await peer.addIceCandidate(candidate);
          if (message.signal.description.type === "offer") { const answer = await peer.createAnswer(); await peer.setLocalDescription(answer); send(socket, { type: "signal", signal: { description: peer.localDescription } }); }
        } else if (message.signal.candidate) {
          if (remoteDescriptionSet) await peer.addIceCandidate(message.signal.candidate); else pendingCandidates.push(message.signal.candidate);
        }
      } else if (message.type === "peer-ended") fail(new Error(message.reason || "The sender ended this receiver connection."));
      else if (message.type === "session-ended") fail(new Error(message.reason || "Direct transfer ended."));
    } catch (error) { fail(error); }
  };
  peer.onicecandidate = event => { if (event.candidate) send(socket, { type: "signal", signal: { candidate: event.candidate } }); };
  peer.onconnectionstatechange = () => {
    if (peer.connectionState === "connected") { if (negotiationTimer !== undefined) window.clearTimeout(negotiationTimer); negotiationTimer = undefined; onState("transferring"); }
    else if (peer.connectionState === "disconnected" || peer.connectionState === "failed") scheduleRestart();
  };
  peer.oniceconnectionstatechange = () => { if (peer.iceConnectionState === "disconnected" || peer.iceConnectionState === "failed") scheduleRestart(); };
  statsTimer = window.setInterval(async () => {
    if (settled || !lastProgress) return;
    try {
      const stats = await peer.getStats();
      let rttMs: number | undefined;
      let candidateType: string | undefined;
      stats.forEach((report) => {
        if (report.type === "candidate-pair" && report.state === "succeeded" && report.nominated) {
          const local = stats.get(report.localCandidateId);
          candidateType = local?.candidateType;
          if (typeof report.currentRoundTripTime === "number") rttMs = report.currentRoundTripTime * 1000;
        }
      });
      const next = { ...lastProgress, rttMs, candidateType };
      lastProgress = next;
      onProgress(next);
    } catch { /* Diagnostic stats are optional. */ }
  }, 2_000);
  peer.ondatachannel = ({ channel }) => {
    channel.binaryType = "arraybuffer";
    let chain = Promise.resolve();
    channel.onmessage = event => {
      chain = chain.then(async () => {
        if (typeof event.data === "string") {
          const message = JSON.parse(event.data) as { type: string; name?: string; size?: number; mimeType?: string; fileIndex?: number; files?: number; totalBytes?: number; index?: number; sha256?: string };
          if (message.type === "batch") { batchTotal = Number(message.totalBytes) || 0; fileCount = Number(message.files) || 0; batchTransferred = 0; transferStartedAt = performance.now(); onState("transferring"); }
          else if (message.type === "file-start") {
            current = { name: String(message.name || "file"), size: Number(message.size) || 0, mimeType: message.mimeType || "application/octet-stream", chunks: [], received: 0, nextChunk: 0, hasher: await createHasher() };
            const storage = typeof window !== "undefined" && window.isSecureContext && typeof navigator !== "undefined" && navigator.storage
              ? navigator.storage as StorageManager & { getDirectory?: () => Promise<FileSystemDirectoryHandle> }
              : undefined;
            if (storage?.getDirectory) {
              try {
                const root = await storage.getDirectory(); const directory = await root.getDirectoryHandle("zipdrop-p2p", { create: true });
                const safeName = `${String(message.fileIndex || 0).padStart(4, "0")}-${current.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 180)}`;
                current.handle = await directory.getFileHandle(safeName, { create: true }); current.writer = await current.handle.createWritable();
              } catch { current.writer = undefined; current.handle = undefined; }
            }
          } else if (message.type === "chunk" && current) {
            if (message.index !== current.nextChunk) throw new Error(`Unexpected chunk order for ${current.name}`);
          } else if (message.type === "file-end" && current) {
            if (current.received !== current.size) throw new Error(`Incomplete file received: ${current.name}`);
            if (current.hasher.digest() !== message.sha256) throw new Error(`File integrity verification failed: ${current.name}`);
            if (current.writer) await current.writer.close();
            const blob = current.handle ? await current.handle.getFile() : new Blob(current.chunks, { type: current.mimeType });
            files.push({ file_name: current.name, file_size: current.size, mime_type: current.mimeType, file_url: URL.createObjectURL(blob) }); current = null;
          } else if (message.type === "batch-end") { channel.send(JSON.stringify({ type: "batch-ack" })); window.setTimeout(complete, 100); }
        } else if (current) {
          const buffer = event.data as ArrayBuffer;
          current.hasher.update(new Uint8Array(buffer));
          if (current.writer) await current.writer.write(buffer); else current.chunks.push(buffer);
          current.received += buffer.byteLength; current.nextChunk++; batchTransferred += buffer.byteLength;
          const speed = batchTransferred / Math.max(0.001, (performance.now() - transferStartedAt) / 1000);
          lastProgress = { receiverId, fileIndex: files.length, fileCount, fileName: current.name, fileBytes: current.size, totalBytes: batchTotal || current.size, transferredBytes: batchTransferred, speedBytesPerSecond: speed, etaSeconds: speed > 0 ? ((batchTotal || current.size) - batchTransferred) / speed : 0 };
          onProgress(lastProgress);
        }
      }).catch(fail);
    };
  };
  return finished;
}

export { MIN_CHUNK_SIZE as CHUNK_SIZE };
