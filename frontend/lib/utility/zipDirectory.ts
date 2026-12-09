const MAX_DIRECTORY = 1_048_576;
const MAX_ENTRIES = 4096;
export const PROPERTY_LIMIT = 262_144;
export const viewOf = (bytes: Uint8Array) => new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
export const readRange = async (file: Blob, start: number, length: number) =>
  new Uint8Array(await file.slice(start,start+length).arrayBuffer());

export type ZipEntry = { name: string; offset: number; compressed: number; size: number; method: number; flags: number };

export async function readZipDirectory(file: Blob) {
  const tailStart = Math.max(0,file.size-65557);
  const tail = viewOf(await readRange(file,tailStart,file.size-tailStart));
  let end = tail.byteLength-22;
  for (;end>=0;end--) {
    if (tail.getUint32(end,true) === 0x06054b50 && end+22+tail.getUint16(end+20,true) === tail.byteLength) break;
  }
  if (end<0 || tail.getUint16(end+4,true) || tail.getUint16(end+6,true)) return;
  const count = tail.getUint16(end+10,true), size = tail.getUint32(end+12,true), start = tail.getUint32(end+16,true);
  if (count > MAX_ENTRIES || size > MAX_DIRECTORY || start+size > tailStart+end ||
      count !== tail.getUint16(end+8,true)) return;
  const bytes = await readRange(file,start,size);
  const data = viewOf(bytes);
  const entries = new Map<string,ZipEntry>();
  const decoder = new TextDecoder();
  let cursor = 0;
  for (let index=0;index<count;index++) {
    if (cursor+46 > size || data.getUint32(cursor,true) !== 0x02014b50) return;
    const nameSize = data.getUint16(cursor+28,true);
    const next = cursor+46+nameSize+data.getUint16(cursor+30,true)+data.getUint16(cursor+32,true);
    if (next>size) return;
    const name = decoder.decode(bytes.subarray(cursor+46,cursor+46+nameSize));
    if (entries.has(name)) return;
    entries.set(name,{name,offset:data.getUint32(cursor+42,true),compressed:data.getUint32(cursor+20,true),
      size:data.getUint32(cursor+24,true),method:data.getUint16(cursor+10,true),flags:data.getUint16(cursor+8,true)});
    cursor=next;
  }
  if (cursor !== size) return;
  return entries;
}

export async function readZipProperty(file: Blob, entry: ZipEntry) {
  if (entry.size>PROPERTY_LIMIT || entry.compressed>PROPERTY_LIMIT || entry.flags&1 || ![0,8].includes(entry.method)) {
    throw new Error("A document property exceeds the safe ZIP inspection limits or uses unsupported encryption.");
  }
  const header = viewOf(await readRange(file,entry.offset,30));
  if (header.byteLength!==30 || header.getUint32(0,true)!==0x04034b50 ||
      header.getUint16(8,true)!==entry.method || header.getUint16(6,true)!==entry.flags) throw new Error("Invalid ZIP property header.");
  const nameSize = header.getUint16(26,true);
  const start = entry.offset+30+nameSize+header.getUint16(28,true);
  if (start+entry.compressed>file.size || new TextDecoder().decode(await readRange(file,entry.offset+30,nameSize))!==entry.name) {
    throw new Error("Invalid ZIP property bounds.");
  }
  const bytes = await readRange(file,start,entry.compressed);
  if (entry.method===0) {
    if (bytes.length!==entry.size) throw new Error("Invalid ZIP property size.");
    return bytes;
  }
  const {Inflate} = await import("fflate");
  const output = new Uint8Array(entry.size);
  let used=0;
  const inflator = new Inflate(chunk => {
    if (used+chunk.length>output.length) throw new Error("ZIP property expands beyond its declared size.");
    output.set(chunk,used);
    used+=chunk.length;
  });
  for (let offset=0;offset<bytes.length;offset+=256) {
    inflator.push(bytes.subarray(offset,offset+256),offset+256>=bytes.length);
  }
  if (used!==entry.size) throw new Error("ZIP property size did not match its directory entry.");
  return output;
}

/**
 * Read one ZIP entry with strict bounds and expansion checks. This is intended
 * for the browser extractor, where an untrusted archive must not allocate
 * unbounded memory or write outside the selected extraction directory.
 */
export async function readZipEntry(file: Blob, entry: ZipEntry, limits?: { maxEntryBytes?: number; maxRatio?: number }) {
  const maxEntryBytes = limits?.maxEntryBytes ?? 256 * 1024 * 1024;
  const maxRatio = limits?.maxRatio ?? 200;
  if (entry.flags & 1) throw new Error("Password-protected ZIP archives are not supported in the browser.");
  if (![0, 8].includes(entry.method)) throw new Error(`Unsupported ZIP compression method for ${entry.name}.`);
  if (entry.size > maxEntryBytes || entry.size > Math.max(64 * 1024 * 1024, entry.compressed * maxRatio)) {
    throw new Error(`The archive entry ${entry.name} exceeds safe extraction limits.`);
  }

  const header = viewOf(await readRange(file, entry.offset, 30));
  if (header.byteLength !== 30 || header.getUint32(0, true) !== 0x04034b50 ||
      header.getUint16(8, true) !== entry.method || header.getUint16(6, true) !== entry.flags) {
    throw new Error("Invalid ZIP entry header.");
  }
  const nameSize = header.getUint16(26, true);
  const extraSize = header.getUint16(28, true);
  const start = entry.offset + 30 + nameSize + extraSize;
  const entryName = new TextDecoder().decode(await readRange(file, entry.offset + 30, nameSize));
  if (entryName !== entry.name || start + entry.compressed > file.size) throw new Error("Invalid ZIP entry bounds.");
  if (entry.method === 0) {
    const data = await readRange(file, start, entry.compressed);
    if (data.length !== entry.size) throw new Error("ZIP entry size did not match its directory entry.");
    return data;
  }

  const { Inflate } = await import("fflate");
  const output = new Uint8Array(entry.size);
  let used = 0;
  const inflator = new Inflate((chunk) => {
    if (used + chunk.length > output.length) throw new Error("ZIP entry expands beyond its declared size.");
    output.set(chunk, used);
    used += chunk.length;
  });
  for (let offset = 0; offset < entry.compressed; offset += 1024 * 1024) {
    const chunk = await readRange(file, start + offset, Math.min(1024 * 1024, entry.compressed - offset));
    inflator.push(chunk, offset + chunk.length >= entry.compressed);
  }
  if (used !== entry.size) throw new Error("ZIP entry size did not match its directory entry.");
  return output;
}
