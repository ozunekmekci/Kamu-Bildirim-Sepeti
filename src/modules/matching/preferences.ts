import { WATCH_REGIONS, type WatchPreferences } from '@/data/locations';
import { normalizeTrSearch } from '@/lib/turkish';

function normalizeTitle(title: string): string {
  return normalizeTrSearch(title)
    .replace(/\btibbi sekreterlik\b/g, 'tibbi sekreter')
    .replace(/\bkatip(?:lik|ligi|i)\b/g, 'katip');
}

function containsPhrase(text: string, phrase: string): boolean {
  return (' ' + text + ' ').includes(' ' + phrase + ' ');
}

export function evaluateWatchPreferences(
  preferences: WatchPreferences | undefined,
  roles: string[],
  city: string,
  institution: string,
  matched: string[],
  missing: string[],
  unknown: string[],
): void {
  if (!preferences) return;
  const title = preferences.titles.find((preferred) =>
    roles.some((role) => containsPhrase(normalizeTitle(role), normalizeTitle(preferred))));
  if (title) matched.push('Kadro tercihi uyumlu (' + title + ')');
  else if (preferences.titles.length) missing.push('Kadro unvanı tercihlerinize uymuyor.');

  const cities = [...preferences.cities, ...preferences.regions.flatMap((region) => WATCH_REGIONS[region] ?? [])];
  if (cities.length) {
    const normalized = normalizeTrSearch(city);
    if (cities.some((preferred) => normalizeTrSearch(preferred) === normalized)) {
      matched.push('Görev yeri tercihi uyumlu (' + city + ')');
    } else if (!normalized || normalized === 'turkiye geneli') {
      unknown.push('Tercih kontrolü için kadronun görev ili gerekli.');
    } else {
      missing.push('Görev ili tercihlerinize uymuyor (' + city + ').');
    }
  }

  const employer = preferences.institutions.find((preferred) =>
    containsPhrase(normalizeTrSearch(institution), normalizeTrSearch(preferred)));
  if (employer) matched.push('Kurum tercihi uyumlu (' + employer + ')');
  else if (preferences.institutions.length) missing.push('Kurum tercihlerinize uymuyor.');
}
