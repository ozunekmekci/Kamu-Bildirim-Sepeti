import { normalizeTrSearch } from '@/lib/turkish';
import type { AnnouncementUpdate, DatabaseAdapter } from '@/modules/db/types';
import type { Announcement } from './types';

export function isFollowupNotice(item: Announcement): boolean {
  return !item.isDemo && (item.noticeType === 'iptal' || item.noticeType === 'duzeltme' ||
    item.noticeType === 'sonuc' || /\b(sinav takvimi|mulakat takvimi|evrak teslim|belge teslim|sinava katilmaya hak kazanan)/.test(normalizeTrSearch(item.title)));
}

export function officialReferences(text: string): string[] {
  const urls = text.match(/https:\/\/[^\s<>"'\])}]+/g) ?? [];
  return [...new Set(urls.map((url) => url.replace(/[.,;:]+$/, '')))].slice(0, 12);
}

export async function recordOfficialFollowups(db: DatabaseAdapter, items: Announcement[], now = new Date()) {
  for (const notice of items.filter(isFollowupNotice)) {
    const references = new Set([
      ...(notice.noticeReferences ?? []),
      ...officialReferences(notice.summary + ' ' + (notice.criteria.extractedTextExcerpt ?? '')),
    ].slice(0, 20));
    references.delete(notice.sourceUrl);
    if (references.size === 0 || !notice.sourceUrl.startsWith('https://')) continue;

    const candidates = await db.listAnnouncements({
      excludeDemo: true, includePositions: false,
      relatedListings: { deadlines: [], sourceUrls: [...references] },
    });
    const institution = normalizeTrSearch(notice.institution).trim();
    const matches = candidates.filter((item) => item.id !== notice.id && item.noticeType === 'ilan' &&
      !isFollowupNotice(item) && institution && normalizeTrSearch(item.institution).trim() === institution);
    if (matches.length === 1) await db.recordLinkedNotice(matches[0].id, notice, now.toISOString());
  }
}

export function updateTitle(update: AnnouncementUpdate): string {
  switch (update.kind) {
    case 'deadline': return 'Son başvuru tarihi değişti';
    case 'requirements': return 'Başvuru şartları değişti';
    case 'correction': return 'Resmî düzeltme yayımlandı';
    case 'cancellation': return 'İlan iptal edildi';
    case 'followup': return 'Başvuruyla ilgili yeni duyuru';
  }
}

export function updateDescription(update: AnnouncementUpdate): string | null {
  if (update.kind === 'deadline' && update.previousValue && update.currentValue) {
    return formatDeadline(update.previousValue) + ' → ' + formatDeadline(update.currentValue);
  }
  if (update.kind === 'requirements') {
    return update.previousValue !== update.currentValue
      ? 'Asgari KPSS puanı ' + (update.previousValue ?? 'belirtilmemiş') + ' → ' + (update.currentValue ?? 'belirtilmemiş')
      : 'Güncel şartları resmî metinden kontrol edin.';
  }
  return update.currentValue;
}

function formatDeadline(day: string): string {
  return day.split('-').reverse().join('.');
}
