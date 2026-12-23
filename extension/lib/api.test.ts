import { afterEach,describe,it,expect,vi } from 'vitest';
import { receive,downloadUrl,share } from './api';
afterEach(()=>vi.unstubAllGlobals());
describe('API validation',()=>{
  it('rejects invalid codes and foreign download URLs',async()=>{
    await expect(receive('abc')).rejects.toThrow('four-character');
    expect(()=>downloadUrl('https://example.org/download/ABCD/0')).toThrow();
    expect(downloadUrl('/download/ABCD/0')).toBe('https://api.getzipdrop.com/download/ABCD/0');
  });
  it('uses a real server response for sharing',async()=>{
    const fetch=vi.fn().mockResolvedValue(new Response(JSON.stringify({code:'AB12'}),{status:200}));
    vi.stubGlobal('fetch',fetch);
    expect((await share(new File(['hello'],'hello.txt'),new AbortController().signal,()=>{})).code).toBe('AB12');
    expect(fetch.mock.calls[0]?.[0]).toBe('https://api.getzipdrop.com/api/upload');
  });
  it('surfaces server rejection and cancellation',async()=>{
    vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response(JSON.stringify({error:'Rejected'}),{status:400})));
    await expect(share(new File(['x'],'x.txt'),new AbortController().signal,()=>{})).rejects.toThrow('Rejected');
    const c=new AbortController();c.abort();
    await expect(share(new File([new Uint8Array(1)],'x.txt'),c.signal,()=>{})).rejects.toThrow();
  });
  it('aborts a chunked session after cancellation',async()=>{
    const controller=new AbortController();
    const fetch=vi.fn().mockImplementation(async(url:string,_options?:RequestInit)=>{
      void _options;
      if(url.endsWith('/upload-session')) return new Response(JSON.stringify({sessionId:'s',uploadToken:'t'}));
      if(url.includes('/upload-standard-chunk/')){controller.abort();return new Response();}
      return new Response();
    });
    vi.stubGlobal('fetch',fetch);
    const block=new Uint8Array(1024*1024);
    const file=new File(Array.from({length:81},()=>block),'large.bin');
    await expect(share(file,controller.signal,()=>{})).rejects.toThrow();
    expect(fetch.mock.calls.some(([url,options])=>String(url).endsWith('/upload-session/s') && options?.method==='DELETE')).toBe(true);
  });
});

