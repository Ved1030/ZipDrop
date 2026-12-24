import { describe, expect, it, vi } from 'vitest';
import { classifyDriveAuthError, createDriveAuthBroker, driveAuthMessage, type DriveAuthResult } from './driveAuthBroker';

describe('Drive authorization lifecycle',()=>{
  it('distinguishes cancellation, denied permission, network and unknown failures',()=>{
    expect(classifyDriveAuthError('The user did not approve access.')).toBe('cancelled');
    expect(classifyDriveAuthError('User cancelled the dialog flow.')).toBe('cancelled');
    expect(classifyDriveAuthError('access_denied')).toBe('denied');
    expect(classifyDriveAuthError('OAuth2 request failed: Connection failed')).toBe('network');
    expect(classifyDriveAuthError('Invalid client')).toBe('failed');
    expect(driveAuthMessage('cancelled')).toBe('Google Drive connection cancelled. Please try again.');
  });
  it('prevents duplicate native prompts and permits retry after cancellation',async()=>{
    let finish!:(result:DriveAuthResult)=>void;
    const native=vi.fn(()=>new Promise<DriveAuthResult>(resolve=>{finish=resolve;}));
    const request=createDriveAuthBroker(native);
    const first=request();
    expect(await request()).toEqual({ok:false,reason:'busy'});
    await Promise.resolve();
    finish({ok:false,reason:'cancelled'});
    expect(await first).toEqual({ok:false,reason:'cancelled'});
    const retry=request(true);
    await Promise.resolve();
    finish({ok:true,token:'test-token'});
    expect(await retry).toEqual({ok:true,token:'test-token'});
    expect(native.mock.calls).toEqual([[false],[true]]);
  });
  it('clears pending state after an unexpected failure or timeout',async()=>{
    vi.useFakeTimers();
    try{
      const native=vi.fn().mockRejectedValueOnce(new Error('failure')).mockImplementationOnce(()=>new Promise(()=>{})).mockResolvedValue({ok:true,token:'test'});
      const request=createDriveAuthBroker(native,100);
      expect(await request()).toEqual({ok:false,reason:'failed'});
      const hung=request();await vi.advanceTimersByTimeAsync(101);
      expect(await hung).toEqual({ok:false,reason:'failed'});
      expect(await request()).toEqual({ok:true,token:'test'});
    }finally{vi.useRealTimers();}
  });
  it('ignores a late result after cancellation without clearing the replacement',async()=>{
    const finishes:Array<(result:DriveAuthResult)=>void>=[];
    const request=createDriveAuthBroker(()=>new Promise(resolve=>finishes.push(resolve)));
    const first=request(false,'first');await Promise.resolve();
    request.cancel('first',true);
    expect(await first).toEqual({ok:false,reason:'cancelled'});
    const second=request(false,'second');await Promise.resolve();
    finishes[0]!({ok:true,token:'old'});await Promise.resolve();
    expect(request.current()?.id).toBe('second');
    finishes[1]!({ok:true,token:'new'});
    expect(await second).toEqual({ok:true,token:'new'});
  });
  it('does not open a second native prompt while a cancelled caller still has one open',async()=>{
    let finish!:(result:DriveAuthResult)=>void;
    const native=vi.fn(()=>new Promise<DriveAuthResult>(resolve=>{finish=resolve;}));
    const request=createDriveAuthBroker(native);
    const first=request(false,'first');await Promise.resolve();
    request.cancel('first');
    expect(await first).toEqual({ok:false,reason:'cancelled'});
    expect(await request()).toEqual({ok:false,reason:'busy'});
    finish({ok:false,reason:'cancelled'});
    await vi.waitFor(()=>expect(request.current()).toBeUndefined());
    expect(native).toHaveBeenCalledTimes(1);
  });
});
