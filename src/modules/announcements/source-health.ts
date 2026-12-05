import type { SourceCheckpoint } from './types';

export const monitoredSources = [
  'sbb', 'kariyer_kapisi', 'iskur', 'resmi_gazete', 'ilan_gov', 'yerel_yonetimler',
] as const;

export function sourceHealth(source: string, checkpoint: SourceCheckpoint | undefined, now = Date.now()) {
  const limitMinutes = source === 'ilan_gov' || source === 'yerel_yonetimler' ? 75 : source === 'sbb' || source === 'kariyer_kapisi' ? 12 : 60;
  const fetchAt = Date.parse(checkpoint?.lastSuccessfulFetchAt ?? '');
  const ingestAt = Date.parse(checkpoint?.lastSuccessfulIngestAt ?? '');
  const age = Math.min(fetchAt, ingestAt);
  return {
    source, limitMinutes,
    ageMinutes: Number.isFinite(age) ? Math.max(0, Math.floor((now - age) / 60_000)) : null,
    status: !Number.isFinite(age) ? 'unverified' :
      now - age > limitMinutes * 60_000 ? 'stale' : checkpoint?.lastError ? 'error' : 'current',
  } as const;
}
