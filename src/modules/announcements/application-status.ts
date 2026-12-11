import type { Announcement, AnnouncementStatus } from './types';

const turkeyDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' });
export function getIstanbulDay(date = new Date()): string {
  return turkeyDate.format(date);
}

const startDateLabel = new Intl.DateTimeFormat('tr-TR', {
  day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
});

// The 27 November notice names the 8 November recruitment, which remains listed under both IDs.
const verifiedCancellations = new Map([
  ['sbb-19e513b2ca14a4ca', 'https://www.resmigazete.gov.tr/ilanlar/eskiilanlar/2026/11/20261127-4-2.pdf'],
  ['iskur-b727b9192671a043', 'https://www.resmigazete.gov.tr/ilanlar/eskiilanlar/2026/11/20261127-4-2.pdf'],
]);

export function withApplicationStatus(item: Announcement, today?: string): Announcement {
  const cancellationUrl = item.cancellationUrl ?? verifiedCancellations.get(item.id);
  if (cancellationUrl) {
    return { ...item, status: 'kapali', cancellationUrl, applyUrl: null };
  }
  return { ...item, status: getApplicationStatus(item, today) };
}

export function getApplicationStatus(
  item: Pick<Announcement, 'id' | 'status' | 'noticeType' | 'source' | 'publishedAt' | 'deadlineAt'>,
  today = getIstanbulDay(),
): AnnouncementStatus {
  if (verifiedCancellations.has(item.id) || item.status === 'kapali' || item.noticeType === 'iptal') return 'kapali';

  const deadlineDay = item.deadlineAt.slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(deadlineDay) && deadlineDay < today) return 'kapali';

  // These connectors use publishedAt for the official application start day.
  if (
    (item.source === 'sbb' || item.source === 'kariyer_kapisi' || item.source === 'ilan_gov' || item.source === 'resmi_gazete') &&
    (item.noticeType ?? 'ilan') === 'ilan' &&
    /^\d{4}-\d{2}-\d{2}$/.test(item.publishedAt) &&
    item.publishedAt <= item.deadlineAt &&
    item.publishedAt > today
  ) {
    return 'yaklasan';
  }

  return 'acik';
}

export function getApplicationStatusLabel(item: Announcement): string {
  if (item.cancellationUrl) return 'İlan İptal Edildi';
  if (item.noticeType === 'iptal') return 'İptal Duyurusu';
  if (!item.deadlineAt) return 'Son Tarih Doğrulanmadı';
  if (item.status === 'yaklasan') {
    return `Başvuru başlangıcı ${startDateLabel.format(new Date(item.publishedAt))}`;
  }
  return item.status === 'acik' ? 'Başvuruya Açık' : 'Başvuru Kapalı';
}
