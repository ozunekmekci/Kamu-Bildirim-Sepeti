// These three official records describe the same verified 14-person recruitment.
const karayollari = 'kariyer_kapisi-kariyer_kapisi-8b27a0d4-9c23-4999-92f2-90964dfa52f2';
const verifiedAliases = new Map([
  ['sbb-f12bc7d48297a0f5', karayollari],
  ['iskur-fcbda5020bde9a32', karayollari],
]);

export function verifiedCanonicalId(id: string): string {
  return verifiedAliases.get(id) ?? id;
}

// Preserve saved links and checklist ownership for the eight January 2027
// timelines originally ingested with 2026 dates. Keys include both corrected dates.
export const sbbLegacyHashes = new Map([
  ['0ffcd9a84ed1c988', '96059bc9af73ea8a'],
  ['d2a8cd471794944e', '7cc68daab8986dd8'],
  ['624d47b61dce056d', 'c78fd0baab3e3cd3'],
  ['ee199deee51498f3', '5aabc49816ed60b1'],
  ['54e158a05085c1ac', '83e603b074ca018e'],
  ['fec1475e45cb6d0b', '6e4b57a7e3f8e1c1'],
  ['e3a72d7cfd7ef20b', '13b962ceac754831'],
  ['d1c50eff1704135a', '1ed2c85d183b85c4'],
]);
