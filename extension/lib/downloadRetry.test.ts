import {describe,it,expect} from 'vitest';
import {retryableDownload} from './downloadRetry';

describe('native download retry policy',()=>{
  const failed={state:'interrupted' as const,error:'SERVER_FAILED' as const,bytesReceived:0};
  it('bounds retries to two zero-byte server failures',()=>{
    expect(retryableDownload(failed,0)).toBe(true);
    expect(retryableDownload(failed,1)).toBe(true);
    expect(retryableDownload(failed,2)).toBe(false);
  });
  it('never retries partial, cancelled, missing or active downloads',()=>{
    expect(retryableDownload({...failed,bytesReceived:1},0)).toBe(false);
    expect(retryableDownload({...failed,error:'USER_CANCELED'},0)).toBe(false);
    expect(retryableDownload({...failed,error:'SERVER_BAD_CONTENT'},0)).toBe(false);
    expect(retryableDownload({...failed,state:'in_progress'},0)).toBe(false);
  });
});
