import { describe,it,expect } from 'vitest';
import { MAX_BYTES,validateSize,validCode,detectFile,conversionsFor,safeFilename,actionAllowed,isTerminal } from './core';
describe('file capabilities',()=>{
  it('detects extension and MIME without treating unknown links as files',()=>{
    expect(detectFile('PHOTO.JPEG')).toBe('jpg');
    expect(detectFile('download','application/pdf')).toBe('pdf');
    expect(detectFile('https://example.org/about')).toBeUndefined();
  });
  it('matches only supported conversions and context actions',()=>{
    expect(conversionsFor('pdf').map(c=>c.id)).toContain('pdf-to-word');
    expect(conversionsFor('zip')).toHaveLength(0);
    expect(actionAllowed('compress','zip')).toBe(true);
    expect(actionAllowed('convert','zip')).toBe(false);
  });
  it('checks exact byte limits and sharing codes',()=>{
    expect(()=>validateSize(MAX_BYTES)).not.toThrow();
    expect(()=>validateSize(MAX_BYTES+1)).toThrow();
    expect(()=>validateSize(-1)).toThrow();
    expect(validCode('A1b2')).toBe(true);
    expect(validCode('abc')).toBe(false);
  });
  it('sanitizes filenames and tracks terminal operations',()=>{
    expect(safeFilename('../a/b.pdf')).not.toMatch(/[\\/]/);
    expect(isTerminal('running')).toBe(false);
    expect(isTerminal('cancelled')).toBe(true);
  });
});

