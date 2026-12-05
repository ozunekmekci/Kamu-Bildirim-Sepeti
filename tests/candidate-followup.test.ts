import { describe, expect, it } from 'vitest';
import { recordOfficialFollowups } from '@/modules/announcements/followup';
import { enrichAnnouncementFromPdfText } from '@/modules/announcements/pdf-criteria';
import { supplementalCheckDue } from '@/modules/announcements/supplemental-sources';
import { sourceHealth } from '@/modules/announcements/source-health';
import type { Announcement, SourceCheckpoint } from '@/modules/announcements/types';
import { MemoryDbAdapter } from '@/modules/db';
import { createEmptyProfile } from '@/modules/identity/service';
import { dispatchSavedAnnouncementUpdates, InMemoryWebPushAdapter } from '@/modules/push';

const original: Announcement = {
  id: 'official-application', externalId: 'official-application', source: 'kariyer_kapisi',
  sourceName: 'Kariyer Kapısı', sourceUrl: 'https://kariyerkapisi.gov.tr/ilan/example',
  title: 'Koruma ve güvenlik görevlisi alımı', institution: 'Örnek Üniversite Rektörlüğü',
  category: 'personel_alimi', city: 'ANKARA', status: 'acik',
  publishedAt: '2026-12-01', deadlineAt: '2026-12-15', quota: 1, summary: '',
  noticeType: 'ilan', enrichmentStatus: 'enriched', isDemo: false,
  criteria: {
    requirementsReviewed: true, educationLevels: ['lisans'], kpssScoreTypes: ['P3'], minKpssScore: 70,
    cities: [], militaryRequired: false, driverLicenses: [], certificates: [], qualificationCodes: [], summaryLines: [],
  },
};

describe('saved candidate follow-up', () => {
  it('records real date changes once and sends each event once across simultaneous workers', async () => {
    const db = new MemoryDbAdapter();
    await db.upsertAnnouncements([original]);
    await db.saveAnnouncement('candidate', original.id, '2026-12-01T00:00:00.000Z');
    await db.upsertPushSubscription({
      id: 'receiver', userId: 'candidate', endpoint: 'https://notification.example.test/t',
      p256dh: 'key', auth: 'secret', createdAt: '2026-12-01T00:00:00.000Z', userAgent: null,
    });
    const updated = { ...original, deadlineAt: '2026-12-22' };
    await db.upsertAnnouncements([updated]);
    await db.upsertAnnouncements([updated]);
    const [change] = await db.listAnnouncementUpdates(original.id);
    expect(change).toMatchObject({ kind: 'deadline', previousValue: '2026-12-15', currentValue: '2026-12-22' });
    expect(await db.listAnnouncementUpdates(original.id)).toHaveLength(1);
    const adapter = new InMemoryWebPushAdapter();
    const sends = await Promise.all([
      dispatchSavedAnnouncementUpdates(db, adapter), dispatchSavedAnnouncementUpdates(db, adapter),
    ]);
    expect(sends[0] + sends[1]).toBe(1);
    expect(await dispatchSavedAnnouncementUpdates(db, adapter)).toBe(0);
  });

  it('requires an exact original link and matching institution before closing an announcement', async () => {
    const db = new MemoryDbAdapter();
    await db.upsertAnnouncements([original]);
    const cancellation: Announcement = {
      ...original, id: 'paper-cancellation', externalId: 'paper-cancellation',
      title: 'Alım iptal ilanı', sourceUrl: 'https://www.resmigazete.gov.tr/test.pdf',
      noticeType: 'iptal', summary: 'Asıl ilan: ' + original.sourceUrl,
    };
    await recordOfficialFollowups(db, [{ ...cancellation, institution: 'Başka Üniversite' }]);
    expect((await db.getAnnouncementById(original.id))?.cancellationUrl).toBeUndefined();
    await recordOfficialFollowups(db, [cancellation]);
    await recordOfficialFollowups(db, [cancellation]);
    await db.upsertAnnouncements([original]);
    expect(await db.getAnnouncementById(original.id)).toMatchObject({
      status: 'kapali', cancellationUrl: cancellation.sourceUrl, applyUrl: null,
    });
    expect(await db.listAnnouncementUpdates(original.id)).toHaveLength(1);
  });

  it('isolates checklist items and named profiles by account', async () => {
    const db = new MemoryDbAdapter();
    await db.upsertAnnouncements([original]);
    for (const user of ['a', 'b']) await db.saveAnnouncement(user, original.id, '2026-12-01');
    await db.setChecklistItem('a', original.id, 'KPSS belgesi', true);
    expect((await db.listSavedAnnouncements('a'))[0].checklist).toEqual(['KPSS belgesi']);
    expect((await db.listSavedAnnouncements('b'))[0].checklist).toEqual([]);
    await db.removeSavedAnnouncement('a', original.id);
    await db.saveAnnouncement('a', original.id, '2026-12-02');
    expect((await db.listSavedAnnouncements('a'))[0].checklist).toEqual([]);
    await db.upsertNamedProfile('a', { slot: 2, name: 'İkinci aday', profile: createEmptyProfile('a'), alertsEnabled: true });
    expect(await db.listNamedProfiles('a')).toHaveLength(1);
    expect(await db.listNamedProfiles('b')).toHaveLength(0);
    expect(await db.deleteNamedProfile('b', 2)).toBe(false);
  });

  it('anchors an excerpt to the actual PDF page', () => {
    const sourced = enrichAnnouncementFromPdfText({ ...original, sourceUrl: 'https://www.resmigazete.gov.tr/test.pdf' },
      'Kurum başlığı\fAdayların KPSS P3 puanı en az 70 olmalıdır.');
    expect(sourced.criteria.evidence).toContainEqual({
      excerpt: 'Adayların KPSS P3 puanı en az 70 olmalıdır.',
      page: 2, url: 'https://www.resmigazete.gov.tr/test.pdf#page=2',
    });
  });

  it('marks old source data as stale and waits longer after throttling', () => {
    const checkpoint: SourceCheckpoint = {
      source: 'ilan_gov', lastCheckedAt: '2026-12-05T16:00:00Z', lastChangedAt: null,
      etag: null, lastModified: null, bodyHash: null, activeCount: 0, lastError: 'HTTP 429',
      lastSuccessfulFetchAt: '2026-12-05T14:00:00Z', lastSuccessfulIngestAt: '2026-12-05T14:01:00Z',
    };
    const now = new Date('2026-12-05T16:25:00Z');
    expect(supplementalCheckDue(checkpoint, now)).toBe(false);
    expect(sourceHealth('ilan_gov', checkpoint, now.getTime())).toMatchObject({ status: 'stale', ageMinutes: 145 });
    expect(supplementalCheckDue(checkpoint, new Date('2026-12-05T17:00:00Z'))).toBe(true);
  });
});
