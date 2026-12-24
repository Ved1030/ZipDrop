import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { MAX_BYTES } from './core';
import { ShareSizeError, totalFileSize, validateShareFiles } from './shareFilesPolicy';
import { receive, shareFiles } from './api';

afterEach(()=>vi.unstubAllGlobals());
describe('multi-file sharing',()=>{
  it('accepts the exact combined limit and rejects only the attempted addition',()=>{
    const selected=[{size:500_000_000}];
    expect(validateShareFiles([{size:400_000_000},selected[0]!])).toBe(900_000_000);
    expect(validateShareFiles([...selected,{size:500_000_000}])).toBe(MAX_BYTES);
    expect(()=>validateShareFiles([...selected,{size:600_000_000}])).toThrow(ShareSizeError);
    expect(totalFileSize(selected)).toBe(500_000_000);
  });
  it('uploads all bytes under one code and receives every file',async()=>{
    const files=[new File(['first contents'],'a.pdf'),new File(['second contents'],'b.txt')];
    const uploaded:Blob[][]=[[],[]];let sessionCount=0,finalCount=0;
    const metadata=files.map(f=>({file_name:f.name,file_size:f.size,file_url:'/download/AB12/'+files.indexOf(f)}));
    vi.stubGlobal('fetch',vi.fn(async(url:string,options?:RequestInit)=>{
      if(url.endsWith('/upload-session')){sessionCount++;return Response.json({sessionId:'s',uploadToken:'t',files:files.map((_,index)=>({index,chunkCount:1}))});}
      if(url.includes('/upload-standard-chunk/')){const index=Number(url.split('/').at(-2));uploaded[index]!.push(options!.body as Blob);return Response.json({success:true});}
      if(url.endsWith('/upload-finalize/s')){finalCount++;return Response.json({code:'AB12',files:metadata});}
      if(url.endsWith('/receive/AB12'))return Response.json({type:'files',files:metadata});
      throw new Error('Unexpected request');
    }));
    const progress:number[]=[];
    expect((await shareFiles(files,new AbortController().signal,n=>{progress.push(n);})).code).toBe('AB12');
    expect((await receive('AB12')).map(f=>f.file_name)).toEqual(['a.pdf','b.txt']);
    for(let i=0;i<files.length;i++){
      const hash=async(blob:Blob)=>createHash('sha256').update(new Uint8Array(await blob.arrayBuffer())).digest('hex');
      expect(await hash(new Blob(uploaded[i]!))).toBe(await hash(files[i]!));
    }
    expect([sessionCount,finalCount]).toEqual([1,1]);expect(progress.at(-1)).toBe(100);
  });
  it('aborts the session without finalizing on cancellation',async()=>{
    const controller=new AbortController();const calls:string[]=[];
    vi.stubGlobal('fetch',vi.fn(async(url:string)=>{
      calls.push(url);
      if(url.endsWith('/upload-session'))return Response.json({sessionId:'s',uploadToken:'t',files:[{index:0,chunkCount:1},{index:1,chunkCount:1}]});
      if(url.includes('/upload-standard-chunk/')){controller.abort();return Response.json({success:true});}
      return Response.json({});
    }));
    await expect(shareFiles([new File(['a'],'a'),new File(['b'],'b')],controller.signal,()=>undefined)).rejects.toThrow();
    expect(calls.some(url=>url.endsWith('/upload-session/s'))).toBe(true);
    expect(calls.some(url=>url.includes('/upload-finalize/'))).toBe(false);
  });
  it('does not report success when the server confirms fewer files',async()=>{
    vi.stubGlobal('fetch',vi.fn(async(url:string)=>url.endsWith('/upload-session')
      ?Response.json({sessionId:'s',uploadToken:'t',files:[{index:0,chunkCount:1},{index:1,chunkCount:1}]})
      :url.includes('/upload-finalize/')?Response.json({code:'AB12',files:[]}):Response.json({})));
    await expect(shareFiles([new File(['a'],'a'),new File(['b'],'b')],new AbortController().signal,()=>undefined)).rejects.toThrow('confirm all files');
  });
});
