import { describe, expect, it } from 'vitest';
import type { Announcement, AnnouncementPosition } from '@/modules/announcements/types';
import { enrichAnnouncementFromPdfText } from '@/modules/announcements/pdf-criteria';
import { extractCriteriaFromText } from '@/modules/announcements/parsers';
import { canVerifyRequirements, DETAIL_PARSER_VERSION } from '@/modules/announcements/requirements-review';
import { mergeCrossSourceAnnouncements } from '@/modules/announcements/taxonomy';
import { MemoryDbAdapter } from '@/modules/db/memory-adapter';
import { createEmptyProfile } from '@/modules/identity/service';
import { evaluateAnnouncementMatch } from '@/modules/matching';
import { getAlertReason } from '@/modules/tracking/announcement-alerts';

const criteria = { ...extractCriteriaFromText('Lisans mezunu. KPSS P3 en az 70 puan.', 'ANKARA'), requirementsReviewed: true };
const listing: Announcement = {
  id: 'listing-a', externalId: 'listing-a', source: 'kariyer_kapisi', sourceName: 'Kariyer Kapısı',
  title: 'Sözleşmeli personel alımı', summary: '', city: 'ANKARA', institution: 'Örnek Kurum',
  sourceUrl: 'https://kariyerkapisi.gov.tr/ilan/a', category: 'personel_alimi', noticeType: 'ilan',
  status: 'acik', quota: 3, publishedAt: '2099-12-01', deadlineAt: '2099-12-15',
  enrichmentStatus: 'enriched', criteria, lastSeenAt: '2099-12-07T00:00:00.000Z',
};
const candidate = { ...createEmptyProfile('user'), educationLevel: 'lisans' as const,
  kpssScoreType: 'P3' as const, kpssScore: 85, militaryStatus: 'tecilli' as const };

describe('listing integrity', () => {
  it('preserves distinct official IDs and groups the verified mirror records', () => {
    const other = { ...listing, id: 'listing-b', externalId: 'listing-b', deadlineAt: '2099-12-17' };
    expect(mergeCrossSourceAnnouncements([listing, other])).toHaveLength(2);
    const canonical = { ...listing, id: 'kariyer_kapisi-kariyer_kapisi-8b27a0d4-9c23-4999-92f2-90964dfa52f2' };
    const sbb = { ...listing, id: 'sbb-f12bc7d48297a0f5', source: 'sbb' as const, sourceUrl: 'https://kamuilan.sbb.gov.tr/ilan' };
    const iskur = { ...listing, id: 'iskur-fcbda5020bde9a32', source: 'iskur' as const, sourceUrl: 'https://www.iskur.gov.tr/ilan' };
    expect(mergeCrossSourceAnnouncements([sbb, iskur, canonical])).toMatchObject([{
      id: canonical.id, verifiedSources: [{ source: 'kariyer_kapisi' }, { source: 'sbb' }, { source: 'iskur' }],
    }]);
  });

  it('rejects stale observations and emits one update for a changed position', async () => {
    const db = new MemoryDbAdapter([]);
    const position: AnnouncementPosition = {
      id: 'first', announcementId: listing.id, title: 'Mühendis', unvan: null,
      city: 'ANKARA', district: null, quota: 1, educationLevel: 'lisans', kpssScoreType: 'P3',
      minKpssScore: 80, maxAge: null, militaryRequired: false, qualificationCodes: [],
      evaluationMethod: null, isInterviewFree: true, requirementsSummary: '', criteria,
    };
    const old = { ...listing, positions: [position] };
    const changed = { ...old, deadlineAt: '2099-12-18', lastSeenAt: '2099-12-07T00:05:00.000Z',
      positions: [{ ...position, minKpssScore: 85, criteria: { ...criteria, minKpssScore: 85 } }] };
    for (const item of [old, changed, old, changed]) await db.upsertAnnouncements([item], { persistPositions: true });
    expect(await db.getAnnouncementById(listing.id)).toMatchObject({ deadlineAt: '2099-12-18' });
    const updates = await db.listAnnouncementUpdates(listing.id);
    expect(updates.filter(({ kind }) => kind === 'deadline')).toHaveLength(1);
    expect(updates.filter(({ kind }) => kind === 'requirements')).toMatchObject([{ previousValue: '80', currentValue: '85' }]);
  });

  it('rebuilds a legacy placeholder from PDF sections with separate city and quota rows', () => {
    const input = { ...listing, source: 'iskur' as const,
      positions: [{ id: 'legacy', title: 'Büro Personeli', quota: 3 }] as AnnouncementPosition[] };
    const enriched = enrichAnnouncementFromPdfText(input, [
      'İNŞAAT TEKNİKERİ', 'Nitelik ve Özel Şartlar:',
      'Ön lisans mezunu. KPSSP93 puan türünden en az 70 puan. B sınıfı sürücü belgesi.',
      'Birimi: Kişi', 'Bölge Müdürlüğü (Kayseri) 1',
      'BÜRO PERSONELİ (LİSANS MEZUNU)', 'Nitelik ve Özel Şartlar:',
      'Lisans mezunu. KPSSP3 puan türünden en az 70 puan.',
      'Bilgisayar sertifikası veya bilgisayar dersi transkript belgesi.',
      'Birimi: Kişi', 'Genel Müdürlük (Ankara) 1', 'Bölge Müdürlüğü (Antalya) 1',
    ].join('\n'));
    expect(enriched.positions?.map(({ city, quota, kpssScoreType }) => [city, quota, kpssScoreType]))
      .toEqual([['KAYSERİ', 1, 'P93'], ['ANKARA', 1, 'P3'], ['ANTALYA', 1, 'P3']]);
    expect(enriched.positions?.[1].criteria).toMatchObject({ driverLicenses: [], computerCourseAccepted: true });
  });

  it('reschedules old parser results once and leaves current manual cases out of the automatic queue', async () => {
    const db = new MemoryDbAdapter([]);
    const waiting = { ...listing, criteria: { ...criteria, requirementsReviewed: false } };
    const now = '2099-12-07T00:15:00.000Z';
    await db.upsertAnnouncements([waiting]);
    expect(await db.listDetailCandidates('kariyer_kapisi', now, 3)).toHaveLength(1);
    expect(await db.listEnrichedAnnouncementIds()).not.toContain(listing.id);
    await db.upsertAnnouncements([{ ...waiting, criteria: { ...waiting.criteria, detailParserVersion: DETAIL_PARSER_VERSION } }]);
    expect(await db.listDetailCandidates('kariyer_kapisi', now, 3)).toHaveLength(0);
    expect(await db.listEnrichedAnnouncementIds()).toContain(listing.id);
  });

  it('honors explicit deferment and keeps unverified field work out of definite matches', () => {
    const text = 'Lisans mezunu. KPSS P3 en az 70 puan. Askerliğini yapmış, tecilli veya muaf olmak.';
    const extracted = extractCriteriaFromText(text, 'ANKARA');
    expect(evaluateAnnouncementMatch(candidate, { ...listing, criteria: {
      ...extracted, requirementsReviewed: canVerifyRequirements(extracted, text),
    } }, true).eligible).toBe(true);
    expect(canVerifyRequirements(criteria, text + ' Seyahate ve/veya arazide çalışmaya elverişli olmak.')).toBe(false);
  });

  it('keeps archived and wrong-status listings out of new alerts', () => {
    const prefs = { userId: 'user', updatedAt: '2099-12-07T00:00:00.000Z', emailEnabled: true,
      instantNewAnnouncements: true, onlyMatchingProfile: false, deadlineRemindersEnabled: true, reminderDaysBefore: 3 };
    const search = { id: 'search', userId: 'user', name: 'Yaklaşan', filters: { status: 'yaklasan' },
      notifyPush: true, notifyEmail: true, createdAt: prefs.updatedAt };
    const current = { ...listing, firstIngestedAt: '2099-12-07T00:05:00.000Z' };
    expect(getAlertReason({ ...current, firstIngestedAt: '2099-12-01T00:00:00.000Z' }, prefs, null, [])).toBeNull();
    const savedOnly = { ...prefs, instantNewAnnouncements: false };
    expect(getAlertReason(current, savedOnly, null, [search])).toBeNull();
    expect(getAlertReason({ ...current, status: 'yaklasan' }, savedOnly, null, [search])?.searchId).toBe('search');
  });
});
