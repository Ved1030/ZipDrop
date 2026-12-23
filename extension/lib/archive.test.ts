import { describe,it,expect } from 'vitest';
import { zipSync, strToU8 } from 'fflate';
import { archiveOperation, createArchive } from './archive';

describe('local ZIP processing',()=>{
  it('extracts actual file contents',async()=>{
    const bytes=zipSync({'folder/example.txt':strToU8('hello')});
    const files=await archiveOperation(new File([new Uint8Array(bytes).buffer],'test.zip'),new AbortController().signal);
    expect(files).toHaveLength(1);
    expect(files[0]?.name).toBe('example.txt');
    expect(await files[0]?.text()).toBe('hello');
  });
  it('rejects unsafe paths and cancelled work',async()=>{
    const bytes=zipSync({'../escape.txt':strToU8('bad')});
    await expect(archiveOperation(new File([new Uint8Array(bytes).buffer],'test.zip'),new AbortController().signal)).rejects.toThrow('Unsafe');
    const controller=new AbortController();controller.abort();
    await expect(createArchive(new File(['x'],'x.txt'),controller.signal)).rejects.toThrow();
  });
  it('creates a ZIP with a real archive signature',async()=>{
    const file=await createArchive(new File(['hello'],'hello.txt'),new AbortController().signal);
    expect([...new Uint8Array(await file.slice(0,2).arrayBuffer())]).toEqual([80,75]);
  });
});
