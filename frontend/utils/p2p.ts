const configuredApi = process.env.NEXT_PUBLIC_API_URL || "https://api.getzipdrop.com";
const localApiConfigured = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(configuredApi);
const browserIsRemote = typeof window !== "undefined" && !/^(localhost|127\.0\.0\.1|\[::1\])$/i.test(window.location.hostname);
// A checked-in development .env may contain localhost. Never let a deployed
// browser use its own device's localhost for the share registry/signalling.
const API = localApiConfigured && browserIsRemote ? "https://api.getzipdrop.com" : configuredApi;
const configuredSignaling = process.env.NEXT_PUBLIC_P2P_SIGNALING_URL;
const SIGNALING_URL = configuredSignaling && !(browserIsRemote && /^wss?:\/\/(localhost|127\.0\.0\.1|\[::1\])/i.test(configuredSignaling))
  ? configuredSignaling
  : `${API.replace(/^http/, "ws")}/ws/p2p`;
const CHUNK_SIZE = 256 * 1024;
const BUFFER_LIMIT = 4 * 1024 * 1024;
const REGISTRATION_TIMEOUT_MS = 15_000;
const NEGOTIATION_TIMEOUT_MS = 90_000;

export type P2PState = "connecting" | "waiting" | "transferring" | "completed" | "disconnected";
export interface P2PProgress {
  fileIndex: number;
  fileCount: number;
  fileName: string;
  fileBytes: number;
  totalBytes: number;
  transferredBytes: number;
  speedBytesPerSecond: number;
  etaSeconds: number;
}
export interface P2PSenderSession { code: string; cancel: () => void; completion: Promise<void>; }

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
function waitForBuffer(channel: RTCDataChannel): Promise<void> {
  if (channel.bufferedAmount <= BUFFER_LIMIT) return Promise.resolve();
  return new Promise(resolve => {
    const check = () => { if (channel.bufferedAmount <= BUFFER_LIMIT) { channel.removeEventListener("bufferedamountlow", check); resolve(); } };
    channel.addEventListener("bufferedamountlow", check);
    window.setTimeout(check, 50);
  });
}
async function digest(data: ArrayBuffer): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function startP2PSender(
  files: File[], onState: (state: P2PState) => void, onProgress: (progress: P2PProgress) => void,
  onError?: (error: Error) => void, existingCode?: string, onReady?: (cancel: () => void) => void,
): Promise<P2PSenderSession> {
  const code = existingCode || await createP2PSession();
  const socket = new WebSocket(SIGNALING_URL);
  const peer = new RTCPeerConnection({ iceServers: iceServers() });
  const channel = peer.createDataChannel("zipdrop-files", { ordered: true });
  channel.bufferedAmountLowThreshold = BUFFER_LIMIT / 2;
  let cancelled = false;
  let completed = false;
  let heartbeat: number | undefined;
  let registrationTimer: number | undefined;
  let negotiationTimer: number | undefined;
  let negotiationStarted = false;
  let remoteDescriptionSet = false;
  const pendingCandidates: RTCIceCandidateInit[] = [];
  let resolveRegistration!: () => void;
  let rejectRegistration!: (error: Error) => void;
  const registration = new Promise<void>((resolve, reject) => { resolveRegistration = resolve; rejectRegistration = reject; });
  let resolveConnection!: () => void;
  let rejectConnection!: (error: Error) => void;
  const connected = new Promise<void>((resolve, reject) => { resolveConnection = resolve; rejectConnection = reject; });
  let resolveCompletion!: () => void;
  let rejectCompletion!: (error: Error) => void;
  const completion = new Promise<void>((resolve, reject) => { resolveCompletion = resolve; rejectCompletion = reject; });
  let resolveBatchAck!: () => void;
  const batchAck = new Promise<void>(resolve => { resolveBatchAck = resolve; });
  // These promises are also settled by cancellation/failure before the caller
  // can attach its continuation. Mark them handled to avoid browser-level
  // unhandled-rejection errors while preserving their await/reject semantics.
  void registration.catch(() => undefined);
  void connected.catch(() => undefined);
  void completion.catch(() => undefined);
  void batchAck.catch(() => undefined);
  const clearTimers = () => {
    if (registrationTimer !== undefined) window.clearTimeout(registrationTimer);
    if (negotiationTimer !== undefined) window.clearTimeout(negotiationTimer);
    registrationTimer = undefined; negotiationTimer = undefined;
  };
  const cleanup = () => {
    clearTimers();
    if (heartbeat !== undefined) window.clearInterval(heartbeat);
    heartbeat = undefined;
    if (channel.readyState !== "closed") channel.close();
    if (peer.signalingState !== "closed") peer.close();
    if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) socket.close();
  };
  const cancel = () => {
    if (cancelled || completed) return;
    cancelled = true; cleanup();
    const error = new Error("Direct transfer cancelled.");
    rejectRegistration(error); rejectConnection(error); resolveCompletion();
  };
  onReady?.(cancel);
  const fail = (value: unknown) => {
    if (cancelled || completed) return;
    const error = asError(value, "Direct transfer failed.");
    cancelled = true; cleanup(); onState("disconnected");
    rejectRegistration(error); rejectConnection(error); rejectCompletion(error); onError?.(error);
  };
  socket.onopen = () => {
    send(socket, { type: "register", code });
    registrationTimer = window.setTimeout(() => fail(new Error("Direct transfer registration timed out.")), REGISTRATION_TIMEOUT_MS);
  };
  socket.onerror = () => fail(new Error("Signalling connection failed."));
  socket.onclose = () => { if (!cancelled && !completed) fail(new Error("Signalling connection closed.")); };
  socket.onmessage = async event => {
    try {
      const message = JSON.parse(String(event.data)) as { type?: string; signal?: { description?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit }; reason?: string };
      if (message.type === "registered") {
        if (registrationTimer !== undefined) window.clearTimeout(registrationTimer);
        registrationTimer = undefined; onState("waiting");
        heartbeat = window.setInterval(() => send(socket, { type: "heartbeat" }), 10_000);
        resolveRegistration(); return;
      }
      if (message.type === "peer-joined") {
        if (negotiationStarted) return;
        negotiationStarted = true;
        negotiationTimer = window.setTimeout(() => fail(new Error("The receiver connection timed out.")), NEGOTIATION_TIMEOUT_MS);
        const offer = await peer.createOffer(); await peer.setLocalDescription(offer);
        send(socket, { type: "signal", signal: { description: peer.localDescription } }); return;
      }
      if (message.type === "signal" && message.signal) {
        if (message.signal.description?.type === "answer") {
          await peer.setRemoteDescription(message.signal.description); remoteDescriptionSet = true;
          for (const candidate of pendingCandidates.splice(0)) await peer.addIceCandidate(candidate);
        } else if (message.signal.candidate) {
          if (remoteDescriptionSet) await peer.addIceCandidate(message.signal.candidate); else pendingCandidates.push(message.signal.candidate);
        }
        return;
      }
      if (message.type === "session-ended" || message.type === "peer-left") fail(new Error(message.reason || "Receiver disconnected."));
    } catch (error) { fail(error); }
  };
  peer.onicecandidate = event => { if (event.candidate) send(socket, { type: "signal", signal: { candidate: event.candidate } }); };
  peer.onconnectionstatechange = () => {
    if (peer.connectionState === "connected") {
      if (negotiationTimer !== undefined) window.clearTimeout(negotiationTimer);
      negotiationTimer = undefined; onState("transferring"); resolveConnection();
    } else if (negotiationStarted && ["failed", "closed"].includes(peer.connectionState)) fail(new Error("Direct transfer connection failed."));
  };
  channel.onopen = async () => {
    try {
      await connected;
      let transferredBytes = 0; const transferStartedAt = performance.now(); const totalBytes = files.reduce((sum, file) => sum + file.size, 0);
      send(channel as unknown as WebSocket, { type: "batch", files: files.length, totalBytes });
      for (let fileIndex = 0; fileIndex < files.length; fileIndex++) {
        const file = files[fileIndex]; const relativePath = (file as File & { relativePath?: string }).relativePath || file.name; const totalChunks = Math.ceil(file.size / CHUNK_SIZE);
        channel.send(JSON.stringify({ type: "file-start", fileIndex, name: relativePath, size: file.size, mimeType: file.type || "application/octet-stream", totalChunks }));
        for (let index = 0; index < totalChunks; index++) {
          if (cancelled) throw new Error("Direct transfer cancelled.");
          const buffer = await file.slice(index * CHUNK_SIZE, Math.min(file.size, (index + 1) * CHUNK_SIZE)).arrayBuffer();
          await waitForBuffer(channel); channel.send(JSON.stringify({ type: "chunk", index, hash: await digest(buffer) }));
          await waitForBuffer(channel); channel.send(buffer); transferredBytes += buffer.byteLength;
          const speed = transferredBytes / Math.max(0.001, (performance.now() - transferStartedAt) / 1000);
          onProgress({ fileIndex, fileCount: files.length, fileName: relativePath, fileBytes: file.size, totalBytes, transferredBytes, speedBytesPerSecond: speed, etaSeconds: speed > 0 ? (totalBytes - transferredBytes) / speed : 0 });
        }
        await waitForBuffer(channel); channel.send(JSON.stringify({ type: "file-end", fileIndex }));
      }
      await waitForBuffer(channel); channel.send(JSON.stringify({ type: "batch-end" }));
      // Keep the DataChannel alive until the receiver has consumed the final
      // ordered message. Closing immediately after send can drop batch-end
      // while the receiver is still writing its last file.
      await Promise.race([
        batchAck,
        new Promise<void>((_, reject) => window.setTimeout(() => reject(new Error("The receiver did not acknowledge the completed transfer.")), 30_000)),
      ]);
      completed = true; onState("completed"); resolveCompletion(); cleanup();
    } catch (error) { fail(error); }
  };
  channel.onmessage = event => {
    if (typeof event.data !== "string") return;
    try {
      if ((JSON.parse(event.data) as { type?: string }).type === "batch-ack") resolveBatchAck();
    } catch { /* ignore non-protocol messages */ }
  };
  await registration;
  return { code, cancel, completion };
}

export async function receiveP2P(
  code: string, onState: (state: P2PState) => void, onProgress: (progress: P2PProgress) => void,
): Promise<Array<{ file_name: string; file_size: number; mime_type: string; file_url: string }>> {
  const socket = new WebSocket(SIGNALING_URL); const peer = new RTCPeerConnection({ iceServers: iceServers() });
  const files: Array<{ file_name: string; file_size: number; mime_type: string; file_url: string }> = [];
  let current: { name: string; size: number; mimeType: string; chunks: ArrayBuffer[]; expectedHash?: string; received: number; writer?: FileSystemWritableFileStream; handle?: FileSystemFileHandle } | null = null;
  let batchTotal = 0; let batchTransferred = 0; let transferStartedAt = 0; let heartbeat: number | undefined; let negotiationTimer: number | undefined; let negotiationStarted = false; let remoteDescriptionSet = false;
  const pendingCandidates: RTCIceCandidateInit[] = []; let settled = false;
  let resolveFinished!: (value: Array<{ file_name: string; file_size: number; mime_type: string; file_url: string }>) => void;
  let rejectFinished!: (error: Error) => void;
  const finished = new Promise<Array<{ file_name: string; file_size: number; mime_type: string; file_url: string }>>((resolve, reject) => { resolveFinished = resolve; rejectFinished = reject; });
  const cleanup = () => {
    if (heartbeat !== undefined) window.clearInterval(heartbeat);
    if (negotiationTimer !== undefined) window.clearTimeout(negotiationTimer);
    heartbeat = undefined; negotiationTimer = undefined;
    if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) socket.close();
    if (peer.signalingState !== "closed") peer.close();
  };
  const complete = () => { if (settled) return; settled = true; cleanup(); onState("completed"); resolveFinished(files); };
  const fail = (value: unknown) => { if (settled) return; settled = true; cleanup(); rejectFinished(asError(value, "Direct transfer failed.")); };
  socket.onopen = () => { send(socket, { type: "join", code: code.toUpperCase() }); heartbeat = window.setInterval(() => send(socket, { type: "heartbeat" }), 10_000); onState("connecting"); };
  socket.onerror = () => fail(new Error("Direct transfer signalling failed."));
  socket.onclose = () => { if (!settled) fail(new Error("Sender disconnected.")); };
  peer.onicecandidate = event => { if (event.candidate) send(socket, { type: "signal", signal: { candidate: event.candidate } }); };
  peer.onconnectionstatechange = () => {
    if (peer.connectionState === "connected") { if (negotiationTimer !== undefined) window.clearTimeout(negotiationTimer); negotiationTimer = undefined; onState("transferring"); }
    else if (negotiationStarted && ["failed", "closed"].includes(peer.connectionState)) fail(new Error("Direct transfer connection failed."));
  };
  socket.onmessage = async event => {
    try {
      const message = JSON.parse(String(event.data)) as { type?: string; signal?: { description?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit }; reason?: string };
      if (message.type === "session-not-found") return fail(new Error("No active direct transfer was found for that code."));
      if (message.type === "session-busy") return fail(new Error("That direct transfer already has a receiver."));
      if (message.type === "signal" && message.signal) {
        if (message.signal.description?.type === "offer") {
          negotiationStarted = true;
          if (negotiationTimer === undefined) negotiationTimer = window.setTimeout(() => fail(new Error("The direct transfer connection timed out.")), NEGOTIATION_TIMEOUT_MS);
          await peer.setRemoteDescription(message.signal.description); remoteDescriptionSet = true;
          for (const candidate of pendingCandidates.splice(0)) await peer.addIceCandidate(candidate);
          const answer = await peer.createAnswer(); await peer.setLocalDescription(answer); send(socket, { type: "signal", signal: { description: peer.localDescription } });
        } else if (message.signal.candidate) {
          if (remoteDescriptionSet) await peer.addIceCandidate(message.signal.candidate); else pendingCandidates.push(message.signal.candidate);
        }
        return;
      }
      if (message.type === "session-ended" || message.type === "peer-left") fail(new Error(message.reason || "Direct transfer ended."));
    } catch (error) { fail(error); }
  };
  peer.ondatachannel = ({ channel }) => {
    channel.binaryType = "arraybuffer"; let chain = Promise.resolve();
    channel.onmessage = event => {
      chain = chain.then(async () => {
        if (typeof event.data === "string") {
          const message = JSON.parse(event.data) as { type: string; name?: string; size?: number; mimeType?: string; fileIndex?: number; totalBytes?: number; hash?: string };
          if (message.type === "batch") { batchTotal = Number(message.totalBytes) || 0; batchTransferred = 0; transferStartedAt = performance.now(); }
          else if (message.type === "file-start") {
            current = { name: String(message.name || "file"), size: Number(message.size) || 0, mimeType: message.mimeType || "application/octet-stream", chunks: [], received: 0 };
            const storage = navigator.storage as StorageManager & { getDirectory?: () => Promise<FileSystemDirectoryHandle> };
            if (storage.getDirectory) {
              try {
                const root = await storage.getDirectory(); const directory = await root.getDirectoryHandle("zipdrop-p2p", { create: true });
                const safeName = `${String(message.fileIndex || 0).padStart(4, "0")}-${current.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
                current.handle = await directory.getFileHandle(safeName, { create: true }); current.writer = await current.handle.createWritable();
              } catch { current.writer = undefined; current.handle = undefined; }
            }
            onState("transferring");
          } else if (message.type === "chunk" && current) current.expectedHash = message.hash;
          else if (message.type === "file-end" && current) {
            if (current.received !== current.size) throw new Error(`Incomplete file received: ${current.name}`);
            if (current.writer) await current.writer.close();
            const blob = current.handle ? await current.handle.getFile() : new Blob(current.chunks, { type: current.mimeType });
            files.push({ file_name: current.name, file_size: current.size, mime_type: current.mimeType, file_url: URL.createObjectURL(blob) }); current = null;
          } else if (message.type === "batch-end") {
            // Acknowledge only after all preceding ordered chunks and file-end
            // messages have been processed, so the sender can close safely.
            channel.send(JSON.stringify({ type: "batch-ack" }));
            complete();
          }
        } else if (current) {
          const buffer = event.data as ArrayBuffer;
          if (current.expectedHash && await digest(buffer) !== current.expectedHash) throw new Error("File integrity verification failed.");
          if (current.writer) await current.writer.write(buffer); else current.chunks.push(buffer);
          current.expectedHash = undefined; current.received += buffer.byteLength; batchTransferred += buffer.byteLength;
          const speed = batchTransferred / Math.max(0.001, (performance.now() - transferStartedAt) / 1000);
          onProgress({ fileIndex: files.length, fileCount: files.length + 1, fileName: current.name, fileBytes: current.size, totalBytes: batchTotal || current.size, transferredBytes: batchTransferred, speedBytesPerSecond: speed, etaSeconds: speed > 0 ? ((batchTotal || current.size) - batchTransferred) / speed : 0 });
        }
      }).catch(fail);
    };
  };
  return finished;
}

export { CHUNK_SIZE };
