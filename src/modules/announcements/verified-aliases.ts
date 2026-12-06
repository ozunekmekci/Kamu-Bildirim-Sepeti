// These three official records describe the same verified 14-person recruitment.
const karayollari = 'kariyer_kapisi-kariyer_kapisi-8b27a0d4-9c23-4999-92f2-90964dfa52f2';
const verifiedAliases = new Map([
  ['sbb-f12bc7d48297a0f5', karayollari],
  ['iskur-fcbda5020bde9a32', karayollari],
]);

export function verifiedCanonicalId(id: string): string {
  return verifiedAliases.get(id) ?? id;
}
