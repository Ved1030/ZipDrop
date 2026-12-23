// Repository policy last-updated dates. Review and bump when policies change.
export const POLICY_VERSIONS = { privacy: '2026-12-29', terms: '2026-11-02' } as const;
export const POLICY_KEY = 'policyAcceptance';
export const POLICY_URLS = {
  privacy: 'https://www.getzipdrop.com/privacy-policy',
  terms: 'https://www.getzipdrop.com/terms',
} as const;

export function isCurrentAcceptance(value: unknown, versions: {privacy:string;terms:string}=POLICY_VERSIONS): boolean {
  if (!value || typeof value !== 'object') return false;
  const a = value as Record<string, unknown>;
  return a.privacyAccepted === true && a.termsAccepted === true &&
    typeof a.acceptedAt === 'number' && Number.isFinite(a.acceptedAt) && a.acceptedAt > 0 &&
    a.privacyVersion === versions.privacy && a.termsVersion === versions.terms;
}

export async function hasAcceptedPolicies(): Promise<boolean> {
  const data = await chrome.storage.local.get(POLICY_KEY);
  return isCurrentAcceptance(data[POLICY_KEY]);
}

export async function acceptPolicies(privacy: boolean, terms: boolean): Promise<void> {
  if (!privacy || !terms) throw new Error('Both policies must be accepted.');
  await chrome.storage.local.set({ [POLICY_KEY]: {
    privacyAccepted: true, termsAccepted: true, acceptedAt: Date.now(),
    privacyVersion: POLICY_VERSIONS.privacy, termsVersion: POLICY_VERSIONS.terms,
  } });
  if (!await hasAcceptedPolicies()) throw new Error('Could not save your acceptance.');
}
