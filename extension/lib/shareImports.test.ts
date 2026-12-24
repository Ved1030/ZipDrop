import { afterEach, describe, expect, it, vi } from 'vitest';
import { readImportedFile, importUrlFile } from './shareImports';
import { importDriveFiles, listDriveFiles } from './driveImport';
import { ShareSizeError } from './shareFilesPolicy';

afterEach(()=>vi.unstubAllGlobals());
const signal=()=>new AbortController().signal;
describe('shared import sources',()=>{
  it('rejects unsafe URLs before requesting the backend',async()=>{
    const fetch=vi.fn();vi.stubGlobal('fetch',fetch);
    await expect(importUrlFile('file:///etc/passwd',100,signal(),()=>{})).rejects.toThrow('HTTP or HTTPS');
    await expect(importUrlFile('https://user:pass@example.com/a',100,signal(),()=>{})).rejects.toThrow('without credentials');
    expect(fetch).not.toHaveBeenCalled();
  });
  it('uses the URL import endpoint and preserves bytes and filename',async()=>{
    const fetch=vi.fn().mockResolvedValue(new Response('hello',{headers:{'X-Import-Filename':'sample.txt','Content-Type':'text/plain'}}));
    vi.stubGlobal('fetch',fetch);
    const file=await importUrlFile('https://example.com/sample.txt',100,signal(),()=>{});
    expect(file.name).toBe('sample.txt');expect(file.type).toBe('text/plain');expect(await file.text()).toBe('hello');
    expect(String(fetch.mock.calls[0]?.[0])).toMatch(/\/imports\/url$/);
  });
  it('stops unknown-length streams at the remaining combined limit',async()=>{
    await expect(readImportedFile(new Response('123456'),'x.txt','text/plain',5,signal(),()=>{})).rejects.toBeInstanceOf(ShareSizeError);
  });
  it('honors cancellation',async()=>{
    const controller=new AbortController();controller.abort();
    await expect(readImportedFile(new Response('x'),'x.txt','text/plain',100,controller.signal,()=>{})).rejects.toThrow();
  });
  it('lists and exports supported Google Workspace files without exposing tokens',async()=>{
    const fetch=vi.fn().mockImplementation(async(url:string)=>url.includes('/files?')
      ?new Response(JSON.stringify({files:[{id:'1',name:'Notes',mimeType:'application/vnd.google-apps.document'},{id:'2',name:'Folder',mimeType:'application/vnd.google-apps.folder'}]}))
      :new Response('docx content'));
    vi.stubGlobal('fetch',fetch);
    const page=await listDriveFiles('test-token','',signal());
    expect(page.files).toHaveLength(1);
    const files=await importDriveFiles(page.files,'test-token',100,signal(),()=>{});
    expect(files[0]?.name).toBe('Notes.docx');expect(await files[0]?.text()).toBe('docx content');
    expect(fetch.mock.calls[1]?.[0]).toContain('/files/1/export?');
    expect(fetch.mock.calls[1]?.[1]?.headers.Authorization).toBe('Bearer test-token');
  });
  it('rejects known oversized Drive selections before fetching',async()=>{
    const fetch=vi.fn();vi.stubGlobal('fetch',fetch);
    await expect(importDriveFiles([{id:'1',name:'big',mimeType:'application/pdf',size:'101'}],'token',100,signal(),()=>{})).rejects.toBeInstanceOf(ShareSizeError);
    expect(fetch).not.toHaveBeenCalled();
  });
});
