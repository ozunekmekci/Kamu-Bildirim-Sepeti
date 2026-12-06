import { getIstanbulDay } from '@/modules/announcements/application-status';
import { resolveOfficialLink } from '@/modules/announcements/official-link';
import { matchesSavedSearchFilters } from '@/modules/announcements/filters';
import type { Announcement } from '@/modules/announcements/types';
import type { AlertDeliveryKey, DatabaseAdapter, NotificationPreferences, SavedSearchRecord, UserProfile } from '@/modules/db/types';
import { generateId } from '@/modules/identity/crypto';
import { evaluateAnnouncementMatch } from '@/modules/matching';

const shortDate = new Intl.DateTimeFormat('tr-TR', { timeZone: 'UTC', dateStyle: 'short' });

export function isAlertCandidate(announcement: Announcement, now: Date): boolean {
  return !announcement.isDemo && !announcement.cancellationUrl &&
    (announcement.noticeType ?? 'ilan') === 'ilan' &&
    (announcement.status === 'acik' || announcement.status === 'yaklasan') &&
    /^\d{4}-\d{2}-\d{2}$/.test(announcement.deadlineAt) &&
    Number.isFinite(Date.parse(announcement.deadlineAt)) &&
    announcement.deadlineAt >= getIstanbulDay(now) &&
    announcement.enrichmentStatus === 'enriched' &&
    announcement.criteria.requirementsReviewed === true;
}

export async function listAlertCandidates(db: DatabaseAdapter, now = new Date()): Promise<Announcement[]> {
  const announcements = await db.listAnnouncements({
    status: 'hepsi', excludeDemo: true, forAlerts: true,
  });
  return announcements.filter((item) => isAlertCandidate(item, now));
}

export function ingestedAfter(announcement: Announcement, startedAt: string): boolean {
  const ingested = Date.parse(announcement.firstIngestedAt ?? '');
  const started = Date.parse(startedAt);
  return !Number.isFinite(ingested) || !Number.isFinite(started) || ingested >= started;
}

export function getAlertReason(
  announcement: Announcement,
  prefs: NotificationPreferences,
  profile: UserProfile | null,
  searches: SavedSearchRecord[],
): { reason: string; searchId?: string; searchName?: string } | null {
  if (prefs.instantNewAnnouncements && ingestedAfter(announcement, prefs.updatedAt)) {
    const needsProfile = prefs.onlyMatchingProfile || Boolean(profile?.watchPreferences);
    if (!needsProfile) return { reason: 'Yeni ilan bildirimi tercihiniz' };
    if (profile) {
      const match = evaluateAnnouncementMatch(profile, announcement);
      if (match.eligible) {
        return { reason: match.matchedReasons.filter((reason) =>
          !reason.includes('kadro profilinizle uyumlu')).join(', ') };
      }
    }
  }

  const search = searches.find(({ filters, createdAt }) =>
    ingestedAfter(announcement, createdAt) && matchesSavedSearchFilters(announcement, filters));
  return search ? {
    reason: 'Kayıtlı aramanızla eşleşti (' + search.name + ')',
    searchId: search.id,
    searchName: search.name,
  } : null;
}

export function getAlertText(announcement: Announcement, reason: string) {
  const deadline = shortDate.format(new Date(announcement.deadlineAt));
  const datedSource = announcement.source === 'sbb' || announcement.source === 'kariyer_kapisi';
  const validStart = datedSource && Number.isFinite(Date.parse(announcement.publishedAt)) &&
    announcement.publishedAt < announcement.deadlineAt;
  const dates = validStart
    ? 'Başvuru ' + shortDate.format(new Date(announcement.publishedAt)) + ' / ' + deadline
    : 'Son başvuru ' + deadline;
  const body = [announcement.institution + ' · ' + announcement.title, dates, reason]
    .filter(Boolean).join('\n');
  return { body, officialUrl: resolveOfficialLink(announcement).href };
}

export async function alertDeliveryId(key: AlertDeliveryKey): Promise<string> {
  const input = new TextEncoder().encode(JSON.stringify([
    key.userId, key.announcementId, key.channel, key.destinationId,
  ]));
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', input));
  return Array.from(digest.slice(0, 16), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function attemptAlertDelivery(
  db: DatabaseAdapter,
  key: AlertDeliveryKey,
  now: Date,
  send: () => Promise<boolean>,
): Promise<boolean> {
  const token = generateId();
  if (!await db.claimAlertDelivery(
    key, token, now.toISOString(), new Date(now.getTime() + 120_000).toISOString(),
  )) return false;

  const delivered = await send().catch(() => false);
  await db.finishAlertDelivery(key, token, delivered ? { sentAt: now.toISOString() } : {
    retryAt: new Date(now.getTime() + 300_000).toISOString(),
  });
  return delivered;
}
