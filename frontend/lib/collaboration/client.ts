// The current relay is server-readable. Production requires explicit operator
// acknowledgement; encrypted mode must never fall back to the legacy relay.
export const collaborationEnabled = process.env.NEXT_PUBLIC_COLLABORATION_ENABLED === "true" &&
  process.env.NEXT_PUBLIC_COLLABORATION_ENCRYPTED_ENABLED !== "true" &&
  (process.env.NODE_ENV !== "production" ||
    process.env.NEXT_PUBLIC_COLLABORATION_SERVER_READABLE_ACKNOWLEDGED === "true");
const api = (process.env.NEXT_PUBLIC_API_URL || "https://api.getzipdrop.com").replace(/\/$/, "").replace(/\/api$/, "");
export type Member = { id: string; name: string; role: "host" | "editor"; status: string; color: string; presenceId: number; online?: boolean };
export type LocalWorkspace = { id: string; token: string; filename?: string; update?: Uint8Array; dirty?: boolean; recoveryOnly?: boolean; stopReason?:"ended"|"revoked"|"left"|"error"|"replaced" };
export function encode(bytes: Uint8Array) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(binary);
}
export function decode(value: string) { return Uint8Array.from(atob(value), c => c.charCodeAt(0)); }
export function newCredential() { return encode(crypto.getRandomValues(new Uint8Array(32))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
export async function collaborationRequest(path: string, body: unknown, token?: string, signal?: AbortSignal) {
  const response = await fetch(`${api}/api/collaboration${path}`, {
    method: "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body), cache: "no-store", credentials: "omit", signal,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Collaboration is unavailable.");
  return data;
}
export function collaborationSocket() { return `${api.replace(/^http/, "ws")}/api/ws/collaboration`; }
async function localStore<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>, storeName = "workspaces"): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("zipdrop-collaboration", 2);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains("workspaces")) request.result.createObjectStore("workspaces", { keyPath: "id" });
      if (!request.result.objectStoreNames.contains("keys")) request.result.createObjectStore("keys");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("Browser storage is blocked."));
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const request = work(tx.objectStore(storeName));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = tx.onabort = () => reject(tx.error || new Error("Browser storage is unavailable."));
    });
  } finally { db.close(); }
}
type SealedWorkspace = { id: string; version: 1; iv: Uint8Array; ciphertext: ArrayBuffer };
let keyPromise: Promise<CryptoKey> | undefined;
function recoveryKey(): Promise<CryptoKey> {
  if (!keyPromise) keyPromise = (async () => {
    if (!crypto.subtle) throw new Error("Protected collaboration recovery is unavailable in this browser.");
    const read = () => localStore<CryptoKey | undefined>("readonly", store => store.get("recovery"), "keys");
    const existing = await read();
    if (existing) return existing;
    const generated = await crypto.subtle.generateKey({ name:"AES-GCM", length:256 }, false, ["encrypt","decrypt"]);
    try {
      await localStore<IDBValidKey>("readwrite", store => store.add(generated, "recovery"), "keys");
      return generated;
    } catch (error) {
      // Another tab may have created the key in the meantime.
      const winner = await read();
      if (winner) return winner;
      throw error;
    }
  })().catch(error => { keyPromise = undefined; throw error; });
  return keyPromise;
}
export async function readWorkspace(id: string): Promise<LocalWorkspace | undefined> {
  const stored = await localStore<SealedWorkspace | LocalWorkspace | undefined>("readonly", store => store.get(id));
  if (!stored) return undefined;
  if (!("version" in stored)) {
    // Upgrade a previous local recovery record without sending it anywhere.
    await saveWorkspace(stored);
    return stored;
  }
  const bytes = await crypto.subtle.decrypt({ name:"AES-GCM", iv:stored.iv as Uint8Array<ArrayBuffer>,
    additionalData:new TextEncoder().encode(id) }, await recoveryKey(), stored.ciphertext);
  const value = JSON.parse(new TextDecoder().decode(bytes)) as Omit<LocalWorkspace, "update"> & { update?: string };
  return { ...value, ...(value.update ? { update:decode(value.update) } : {}) } as LocalWorkspace;
}
export async function saveWorkspace(room: LocalWorkspace) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new TextEncoder().encode(JSON.stringify({ ...room, ...(room.update ? { update:encode(room.update) } : {}) }));
  const ciphertext = await crypto.subtle.encrypt({ name:"AES-GCM", iv, additionalData:new TextEncoder().encode(room.id) },
    await recoveryKey(), data);
  const record: SealedWorkspace = { id:room.id, version:1, iv, ciphertext };
  return localStore<IDBValidKey>("readwrite", store => store.put(record));
}
export const forgetWorkspace = (id: string) => localStore<undefined>("readwrite", store => store.delete(id));
