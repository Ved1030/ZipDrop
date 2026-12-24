import { afterEach, describe, expect, it, vi } from 'vitest';
import { contextError, contextFailure, ContextRetrievalError, failureFromError, readContextFailure } from './contextErrors';
import { fetchContextFile } from './contextFiles';

afterEach(()=>vi.unstubAllGlobals());
describe('sanitized attachment failures',()=>{
  it('returns fixed codes and stages without exception details',()=>{
    expect(contextError('CROSS_ORIGIN')).toEqual({ok:false,failure:{code:'CROSS_ORIGIN',stage:'routing'}});
    expect(readContextFailure({code:'secret URL',stage:'private'})).toEqual(contextFailure('CHANNEL_FAILED'));
    expect(failureFromError(new Error('https://example.com/?token=secret'),'FETCH_FAILED')).toEqual(contextFailure('FETCH_FAILED'));
    expect(failureFromError(new ContextRetrievalError('AUTH_REQUIRED'),'TRANSFER_FAILED')).toEqual(contextFailure('AUTH_REQUIRED'));
  });
  it('never fetches an origin without browser-granted permission',async()=>{
    const fetch=vi.fn();
    vi.stubGlobal('fetch',fetch);
    vi.stubGlobal('chrome',{permissions:{contains:vi.fn().mockResolvedValue(false)}});
    await expect(fetchContextFile('https://example.com/file.pdf','file.pdf',undefined,undefined,'share',undefined,true))
      .rejects.toMatchObject({failure:contextFailure('PERMISSION_REQUIRED')});
    expect(fetch).not.toHaveBeenCalled();
  });
  it('rejects redirects to an ungranted origin before reading the body',async()=>{
    const response=new Response('%PDF-1.4\\n%%EOF',{headers:{'content-type':'application/pdf'}});
    Object.defineProperty(response,'url',{value:'https://other.example/file.pdf'});
    vi.stubGlobal('fetch',vi.fn().mockResolvedValue(response));
    vi.stubGlobal('chrome',{permissions:{contains:vi.fn().mockImplementation(async({origins})=>origins[0]==='https://example.com/*')}});
    await expect(fetchContextFile('https://example.com/file.pdf','file.pdf',undefined,undefined,'share',undefined,true))
      .rejects.toMatchObject({failure:contextFailure('REDIRECT_NOT_PERMITTED')});
  });
});
