import { afterEach, describe, expect, it, vi } from 'vitest';
import { clickedContext, fetchContextFile, inspectContext } from './contextFiles';

afterEach(()=>vi.unstubAllGlobals());
describe('context attachments',()=>{
  it('recognizes Gmail attachment URLs without extensions',()=>{
    expect(inspectContext('https://mail.google.com/mail/u/0/?attid=0.1&view=att')).toMatchObject({gmail:true,candidate:true});
    expect(inspectContext('https://example.com/article.html').candidate).toBe(false);
    expect(clickedContext({linkUrl:'https://example.com/page',srcUrl:'https://example.com/picture.png',mediaType:'image'}).kind).toBe('png');
  });
  it('preserves the response filename and bytes',async()=>{
    vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response('%PDF-1.7 test',{
      headers:{'content-type':'application/pdf','content-disposition':'attachment; filename="original.pdf"'}
    })));
    const file=await fetchContextFile('https://example.com/download?id=1');
    expect(file.name).toBe('original.pdf');
    expect(await file.text()).toBe('%PDF-1.7 test');
  });
  it('rejects Gmail sign-in pages and disguised PDF responses',async()=>{
    const fetch=vi.fn().mockResolvedValue(new Response('<html>Sign in</html>',{headers:{'content-type':'text/html'}}));
    vi.stubGlobal('fetch',fetch);
    await expect(fetchContextFile('https://mail.google.com/mail/?attid=1')).rejects.toThrow('web page');
    expect(fetch.mock.calls[0]?.[1]).toMatchObject({credentials:'include',redirect:'error'});
    fetch.mockResolvedValue(new Response('<html>Sign in</html>',{headers:{'content-type':'application/pdf'}}));
    await expect(fetchContextFile('https://example.com/file.pdf')).rejects.toThrow('web page');
  });
});
