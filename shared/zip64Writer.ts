// Streaming ZIP64 writer for folders that exceed classic ZIP's size or entry-count fields.
type Deflater = { push: (data: Uint8Array, final: boolean) => void };
type CreateDeflater = (output: (data: Uint8Array) => void) => Deflater;
const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let i = 0; i < 8; i++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function header(length: number) {
  const bytes = new Uint8Array(length), view = new DataView(bytes.buffer);
  return {
    bytes,
    u16: (offset: number, value: number) => view.setUint16(offset, value, true),
    u32: (offset: number, value: number) => view.setUint32(offset, value, true),
    u64: (offset: number, value: number) => {
      view.setUint32(offset, value >>> 0, true);
      view.setUint32(offset + 4, Math.floor(value / 0x100000000), true);
    },
  };
}
export function createZip64Writer(output: (chunk: Uint8Array) => void, createDeflater: CreateDeflater) {
  let offset = 0, ended = false;
  const entries: Array<{ name: Uint8Array; directory: boolean; offset: number; crc: number; size: number; compressed: number }> = [];
  const emit = (data: Uint8Array) => { if (data.length) { output(data); offset += data.length; } };
  return {
    add(path: string, directory: boolean) {
      if (ended) throw new Error("The ZIP archive is already closed.");
      const name = new TextEncoder().encode(path + (directory ? "/" : ""));
      if (name.length > 65535) throw new Error("An archive path is too long.");
      const entry = { name, directory, offset, crc: 0xffffffff, size: 0, compressed: 0 };
      const local = header(30);
      local.u32(0, 0x04034b50); local.u16(4, 45); local.u16(6, 0x0808);
      local.u16(8, directory ? 0 : 8); local.u16(12, 0x21);
      local.u32(18, 0xffffffff); local.u32(22, 0xffffffff);
      local.u16(26, name.length); local.u16(28, 20);
      const extra = header(20); extra.u16(0, 1); extra.u16(2, 16);
      emit(local.bytes); emit(name); emit(extra.bytes);
      const compressed = (data: Uint8Array) => { entry.compressed += data.length; emit(data); };
      const deflater = directory ? undefined : createDeflater(compressed);
      return (data: Uint8Array, final: boolean) => {
        entry.size += data.length;
        for (const byte of data) entry.crc = crcTable[(entry.crc ^ byte) & 255]! ^ (entry.crc >>> 8);
        if (deflater) deflater.push(data, final);
        else if (data.length) throw new Error("A directory cannot contain file bytes.");
        if (final) {
          entry.crc = (entry.crc ^ 0xffffffff) >>> 0;
          const descriptor = header(24);
          descriptor.u32(0, 0x08074b50); descriptor.u32(4, entry.crc);
          descriptor.u64(8, entry.compressed); descriptor.u64(16, entry.size);
          emit(descriptor.bytes); entries.push(entry);
        }
      };
    },
    end() {
      ended = true;
      const centralOffset = offset;
      for (const entry of entries) {
        const central = header(46);
        central.u32(0, 0x02014b50); central.u16(4, 45); central.u16(6, 45);
        central.u16(8, 0x0808); central.u16(10, entry.directory ? 0 : 8); central.u16(14, 0x21);
        central.u32(16, entry.crc); central.u32(20, 0xffffffff); central.u32(24, 0xffffffff);
        central.u16(28, entry.name.length); central.u16(30, 28);
        central.u32(38, entry.directory ? 0x10 : 0); central.u32(42, 0xffffffff);
        const extra = header(28); extra.u16(0, 1); extra.u16(2, 24);
        extra.u64(4, entry.size); extra.u64(12, entry.compressed); extra.u64(20, entry.offset);
        emit(central.bytes); emit(entry.name); emit(extra.bytes);
      }
      const centralSize = offset - centralOffset, zip64Offset = offset;
      const end64 = header(56);
      end64.u32(0, 0x06064b50); end64.u64(4, 44); end64.u16(12, 45); end64.u16(14, 45);
      end64.u64(24, entries.length); end64.u64(32, entries.length);
      end64.u64(40, centralSize); end64.u64(48, centralOffset); emit(end64.bytes);
      const locator = header(20);
      locator.u32(0, 0x07064b50); locator.u64(8, zip64Offset); locator.u32(16, 1); emit(locator.bytes);
      const end = header(22);
      end.u32(0, 0x06054b50); end.u16(8, 0xffff); end.u16(10, 0xffff);
      end.u32(12, 0xffffffff); end.u32(16, 0xffffffff); emit(end.bytes);
    },
    terminate() { entries.length = 0; },
  };
}
