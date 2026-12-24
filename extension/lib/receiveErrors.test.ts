import { afterEach, describe, expect, it, vi } from 'vitest';
import { receive, ReceiveLookupError } from './api';

afterEach(()=>{vi.unstubAllGlobals();vi.useRealTimers();});
describe('Receive lookup errors',()=>{
  it.each([
    [410,{code:'EXPIRED',error:'File has expired'},'This sharing code has expired. Please ask the sender to generate a new code.'],
    [404,{message:'Invalid code'},'Invalid or expired sharing code. Please check the code and try again.'],
    [400,{code:'INVALID_CODE_FORMAT'},'Invalid or expired sharing code. Please check the code and try again.'],
    [429,{code:'EXPIRED'},'Too many requests. Please wait before trying again.'],
    [500,null,'This share could not be opened. Please try again.'],
  ])('maps HTTP %i without confusing rate limits and expiry',async(status,body,message)=>{
    vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response(JSON.stringify(body),{status})));
    await expect(receive('AB12')).rejects.toThrow(message);
  });
  it('honors Retry-After without retrying',async()=>{
    vi.useFakeTimers();vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    const fetch=vi.fn().mockResolvedValue(new Response('{"code":"RATE_LIMITED","retryAfter":10}',{status:429,headers:{'Retry-After':'30'}}));
    vi.stubGlobal('fetch',fetch);
    await expect(receive('AB12')).rejects.toMatchObject({message:'Too many requests. Please wait before trying again.',retryAt:Date.now()+30000});
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it('separates network failure from cancellation',async()=>{
    const fetch=vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));vi.stubGlobal('fetch',fetch);
    await expect(receive('AB12')).rejects.toBeInstanceOf(ReceiveLookupError);
    await expect(receive('AB12')).rejects.toThrow('Unable to connect to ZipDrop. Please try again.');
    const controller=new AbortController();controller.abort();
    await expect(receive('AB12',controller.signal)).rejects.toThrow('Failed to fetch');
  });
});
