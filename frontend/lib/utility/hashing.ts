export const HASH_LIMIT = 500_000_000;
const CHUNK = 2 * 1024 * 1024;
export const hashAlgorithms = ["SHA-256", "SHA-384", "SHA-512", "SHA-1", "MD5"] as const;
export type HashAlgorithm = typeof hashAlgorithms[number];

export async function hashFile(file: Blob, algorithms: HashAlgorithm[], progress: (bytes: number) => void) {
  if (file.size > HASH_LIMIT) throw new Error("Choose a file of 500 MB or less.");
  if (!algorithms.length || algorithms.some(algorithm => !hashAlgorithms.includes(algorithm))) {
    throw new Error("Select at least one supported hash algorithm.");
  }
  const native = file.size <= CHUNK && crypto.subtle;
  const incremental = algorithms.filter(algorithm => !native || algorithm === "MD5");
  const results = new Map<HashAlgorithm, string>();
  if (native && incremental.length < algorithms.length) {
    const bytes = await file.arrayBuffer();
    for (const algorithm of algorithms) {
      if (algorithm === "MD5") continue;
      const digest = new Uint8Array(await native.digest(algorithm, bytes));
      results.set(algorithm, Array.from(digest, byte => byte.toString(16).padStart(2, "0")).join(""));
    }
  }
  if (incremental.length) {
    const {createSHA256,createSHA384,createSHA512,createSHA1,createMD5} = await import("hash-wasm");
    const create = {"SHA-256":createSHA256,"SHA-384":createSHA384,"SHA-512":createSHA512,"SHA-1":createSHA1,MD5:createMD5};
    const hashers = await Promise.all(incremental.map(algorithm => create[algorithm]()));
    for (let offset = 0; offset < file.size; offset += CHUNK) {
      const bytes = new Uint8Array(await file.slice(offset,offset+CHUNK).arrayBuffer());
      for (const hasher of hashers) hasher.update(bytes);
      progress(offset+bytes.length);
    }
    incremental.forEach((algorithm,index) => results.set(algorithm,hashers[index].digest("hex")));
  }
  progress(file.size);
  return algorithms.map(algorithm => [algorithm,results.get(algorithm)!] as const);
}
