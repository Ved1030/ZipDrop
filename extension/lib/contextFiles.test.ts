import { afterEach, describe, expect, it, vi } from 'vitest';
import { strToU8, zipSync } from 'fflate';
import { clickedContext, contextFileLimit, contextResponseInfo, fetchContextFile, inspectContext, ORIGINAL_FILE_ERROR, validateContextFile } from './contextFiles';
import { parseDownloadMetadata } from './hoverTargets';

afterEach(()=>vi.unstubAllGlobals());
const pdf='%PDF-1.4\n/Type /Pages /Count 2\n%%EOF\n';
const file=(parts:BlobPart[],name:string,type:string)=>new File(parts,name,{type});
describe('original attachment validation',()=>{
  it('reads Gmail download metadata without using the preview URL',()=>{
    expect(parseDownloadMetadata('application/pdf:Two pages.pdf:https://mail.google.com/mail/?attid=0.1&view=att'))
      .toEqual({mime:'application/pdf',name:'Two pages.pdf',url:'https://mail.google.com/mail/?attid=0.1&view=att'});
    expect(parseDownloadMetadata('image/webp:https://example.com/preview.webp')).toBeUndefined();
    expect(inspectContext('https://mail.google.com/mail/u/0/?attid=0.1&view=att')).toMatchObject({gmail:true,candidate:true});
    expect(clickedContext({linkUrl:'https://example.com/page',srcUrl:'https://example.com/picture.png',mediaType:'image'}).kind).toBe('png');
  });
  it('preserves the original PDF bytes and filename',async()=>{
    vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response(pdf,{headers:{
      'content-type':'application/pdf','content-disposition':'attachment; filename="original.pdf"','content-length':String(Buffer.byteLength(pdf)),
    }})));
    const result=await fetchContextFile('https://example.com/download?id=1','original.pdf');
    expect(result.name).toBe('original.pdf');
    expect(await result.text()).toBe(pdf);
  });
  it('rejects thumbnails, wrong MIME, wrong filenames, HTML and disguised content',async()=>{
    for(const mime of ['image/webp','image/png','text/html','application/json']){
      expect(()=>contextResponseInfo(new Response('preview',{headers:{'content-type':mime}}),'https://mail.google.com/file','original.pdf'))
        .toThrow(ORIGINAL_FILE_ERROR);
    }
    expect(()=>contextResponseInfo(new Response(pdf,{headers:{'content-type':'application/pdf','content-disposition':'attachment; filename="other.pdf"'}}),
      'https://example.com/file','original.pdf')).toThrow(ORIGINAL_FILE_ERROR);
    await expect(validateContextFile(file(['<html>Sign in</html>'],'original.pdf','application/pdf'))).rejects.toThrow();
    await expect(validateContextFile(file(['RIFFxxxxWEBPpreview'],'original.pdf','application/pdf'))).rejects.toThrow();
    await expect(validateContextFile(file([pdf],'original.pdf','image/webp'))).rejects.toThrow(ORIGINAL_FILE_ERROR);
  });
  it('rejects truncated PDFs, ZIPs and mismatched OOXML packages',async()=>{
    await expect(validateContextFile(file(['%PDF-1.4\npartial'],'original.pdf','application/pdf'))).rejects.toThrow();
    const archive=zipSync({'hello.txt':strToU8('hello')});
    await expect(validateContextFile(file([archive.slice(0,-10)],'original.zip','application/zip'))).rejects.toThrow();
    await expect(validateContextFile(file([archive],'original.docx','application/vnd.openxmlformats-officedocument.wordprocessingml.document'))).rejects.toThrow();
    const docx=zipSync({'[Content_Types].xml':strToU8('<Types/>'),'word/document.xml':strToU8('<document/>')});
    await expect(validateContextFile(file([docx],'original.docx','application/vnd.openxmlformats-officedocument.wordprocessingml.document'))).resolves.toBeUndefined();
    await expect(validateContextFile(file([archive],'original.zip','application/zip'))).resolves.toBeUndefined();
  });
  it('rejects incomplete transfers and reliable size mismatches',async()=>{
    vi.stubGlobal('fetch',vi.fn().mockImplementation(async()=>new Response(pdf,{headers:{'content-type':'application/pdf','content-length':'10000'}})));
    await expect(fetchContextFile('https://example.com/file.pdf','original.pdf')).rejects.toThrow(ORIGINAL_FILE_ERROR);
    await expect(fetchContextFile('https://example.com/file.pdf','original.pdf',undefined,undefined,'share',9999)).rejects.toThrow(ORIGINAL_FILE_ERROR);
  });
  it('accepts an original PNG and respects tool limits',async()=>{
    const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aL1cAAAAASUVORK5CYII=','base64');
    await expect(validateContextFile(file([png],'original.png','image/png'))).resolves.toBeUndefined();
    expect(contextFileLimit('compress','pdf')).toBe(100*1024*1024);
    expect(contextFileLimit('convert','pdf')).toBe(50*1024*1024);
    expect(()=>contextFileLimit('compress','docx')).toThrow('does not support');
  });
});
