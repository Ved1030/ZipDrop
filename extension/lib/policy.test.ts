import { describe, expect, it } from 'vitest';
import { isCurrentAcceptance, POLICY_VERSIONS } from './policy';

const record={privacyAccepted:true,termsAccepted:true,acceptedAt:1234,
  privacyVersion:POLICY_VERSIONS.privacy,termsVersion:POLICY_VERSIONS.terms};
describe('policy acceptance',()=>{
  it('requires both explicit acceptances, a timestamp and matching versions',()=>{
    expect(isCurrentAcceptance(record)).toBe(true);
    expect(isCurrentAcceptance(null)).toBe(false);
    expect(isCurrentAcceptance({...record,privacyAccepted:false})).toBe(false);
    expect(isCurrentAcceptance({...record,termsAccepted:false})).toBe(false);
    expect(isCurrentAcceptance({...record,acceptedAt:0})).toBe(false);
    expect(isCurrentAcceptance(record,{...POLICY_VERSIONS,terms:'next'})).toBe(false);
    expect(isCurrentAcceptance(record,{...POLICY_VERSIONS,privacy:'next'})).toBe(false);
  });
});
