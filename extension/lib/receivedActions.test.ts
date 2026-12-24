import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { API, type ReceivedFile } from './api';
import { forwardReceivedFile, previewReceivedFile, receivedEditorUrl, receivedKind, receivedPreviewKind } from './receivedActions';

const file=(name:string,size=4,mime_type='application/octet-stream'):ReceivedFile=>({
  file_name:name,file_size:size,file_url:'/download/AB12/0',mime_type,
});
const json=(data:unknown)=>Response.json(data);
afterEach(()=>vi.unstubAllGlobals());

describe('received file actions',()=>{
  it('selects supported editors and previews without offering unsupported actions',()=>{
    expect(receivedKind(file('photo.png'))).toBe('image');
    expect(new URL(receivedEditorUrl(file('photo.png'))!).pathname).toBe('/image-tools/editor');
    for(const name of ['file.pdf','file.docx','file.txt']){
      const url=new URL(receivedEditorUrl(file(name))!);
      expect(url.pathname).toBe('/editor');
      expect(url.searchParams.get('filename')).toBe(name);
      expect(url.searchParams.get('fileUrl')).toBe(API+'/download/AB12/0');
      expect(url.searchParams.get('type')).toBe(name.endsWith('.pdf')?'pdf':'word');
    }
    expect(receivedEditorUrl(file('sheet.xlsx'))).toBeUndefined();
    expect(receivedPreviewKind(file('sheet.xlsx'))).toBeUndefined();
    expect(receivedPreviewKind(file('page.html'))).toBe('text');
  });
  it('renders text as text and limits the preview',async()=>{
    const content='<script>alert(1)</script>'+ 'x'.repeat(140000);
    vi.stubGlobal('fetch',vi.fn(async()=>new Response(content)));
    const preview=await previewReceivedFile(file('notes.txt',content.length),new AbortController().signal);
    expect('text' in preview && preview.text.startsWith('<script>')).toBe(true);
    expect('text' in preview && preview.text.length).toBe(128*1024);
  });
  it('rejects untrusted URLs and invalid PDF content',async()=>{
    const fetcher=vi.fn(async()=>new Response('not a PDF'));
    vi.stubGlobal('fetch',fetcher);
    await expect(previewReceivedFile({...file('file.pdf'),file_url:'https://evil.example/file'},new AbortController().signal)).rejects.toThrow('Unsupported download URL');
    expect(fetcher).not.toHaveBeenCalled();
    await expect(previewReceivedFile(file('file.pdf',9),new AbortController().signal)).rejects.toThrow('valid PDF');
  });
  it('forwards multiple chunks with the original bytes and metadata',async()=>{
    const bytes=Buffer.alloc(4*1024*1024+31,42),parts:Buffer[]=[];
    const requests:string[]=[];
    vi.stubGlobal('fetch',vi.fn(async(url:string,init?:RequestInit)=>{
      const path=new URL(url).pathname;requests.push(path);
      if(path.startsWith('/download/'))return new Response(bytes);
      if(path==='/api/upload-session'){
        const body=JSON.parse(String(init?.body));
        expect(body.files[0]).toMatchObject({fileName:'report.pdf',fileSize:bytes.length,chunkCount:2});
        return json({sessionId:'session',uploadToken:'token'});
      }
      if(path.startsWith('/api/upload-standard-chunk/')){
        parts.push(Buffer.from(await (init?.body as Blob).arrayBuffer()));return json({ok:true});
      }
      if(path.startsWith('/api/upload-finalize/'))return json({code:'AB12',files:[file('report.pdf',bytes.length)]});
      throw new Error('Unexpected request');
    }));
    const progress=vi.fn();
    expect(await forwardReceivedFile(file('report.pdf',bytes.length),new AbortController().signal,progress)).toBe('AB12');
    const hash=(b:Buffer)=>createHash('sha256').update(b).digest('hex');
    expect(hash(Buffer.concat(parts))).toBe(hash(bytes));
    expect(requests.filter(p=>p.startsWith('/api/upload-standard-chunk/'))).toHaveLength(2);
    expect(progress).toHaveBeenLastCalledWith(100);
  });
  it('aborts the upload session on a size mismatch',async()=>{
    const calls:string[]=[];
    vi.stubGlobal('fetch',vi.fn(async(url:string,init?:RequestInit)=>{
      const path=new URL(url).pathname;calls.push((init?.method||'GET')+' '+path);
      if(path.startsWith('/download/'))return new Response('abc');
      if(path==='/api/upload-session')return json({sessionId:'session',uploadToken:'token'});
      return json({ok:true});
    }));
    await expect(forwardReceivedFile(file('x.pdf',4),new AbortController().signal,()=>{})).rejects.toThrow('size did not match');
    expect(calls).toContain('DELETE /api/upload-session/session');
    expect(calls.some(c=>c.includes('upload-finalize'))).toBe(false);
  });
});
