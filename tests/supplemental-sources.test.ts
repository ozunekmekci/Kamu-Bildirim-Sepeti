import { describe, expect, it, vi } from 'vitest';
import { fetchAllOfficialSourcesV2 } from '@/modules/announcements/connectors';
import {
  addVerifiedApplicationDates, parseIlanGovListing, parseYerelYonetimlerListing, readSupplementalSource,
} from '@/modules/announcements/supplemental-sources';
import { canLinkSupplementalListing, mergeCrossSourceAnnouncements } from '@/modules/announcements/taxonomy';
import { isAlertCandidate } from '@/modules/tracking/announcement-alerts';

const ilan = `<a href="/ilan/2314368/kamu-akademik-personel-kamu-personel-alim-ve-sinavlari-selcuk">
  <div class="search-results-row"><div class="col col-border"><span>SELÇUK ÜNİVERSİTESİ REKTÖRLÜĞÜ</span></div>
  <div class="col col-border">Selçuk Üniversitesi Sözleşmeli Personel Alım İlanı</div>
  <div class="col col-border">DPB845637</div><div class="col col-border">KONYA</div></div></a>`;

describe('supplemental official sources', () => {
  it('reads the rendered personel list once per official id and ignores off-domain and non-personel links', () => {
    const foreign = ilan.replace('href="/', 'href="https://example.test/');
    const auction = ilan.replace('kamu-akademik-personel-', 'ihale-');
    const items = parseIlanGovListing(ilan + ilan + foreign + auction);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ id: 'ilan_gov-2314368', city: 'KONYA', deadlineAt: '', status: 'kapali' });
  });

  it('verifies an application window separately from publication and keeps eligibility alerts closed', () => {
    const [listing] = parseIlanGovListing(ilan);
    const item = addVerifiedApplicationDates(listing,
      'Müracaatlar 04.12.2026 ile 21.12.2026 tarihleri arasında yapılacaktır. Resmî Gazete Yayım Tarihi 03.12.2026',
      '2026-12-05');
    expect(item).toMatchObject({
      publishedAt: '2026-12-04', deadlineAt: '2026-12-21', sourceListedOn: '2026-12-03', status: 'acik',
    });
    expect(isAlertCandidate(item, new Date('2026-12-05T08:00:00Z'))).toBe(false);
    expect(addVerifiedApplicationDates(listing, 'Sınav 21.12.2026 tarihinde yapılacaktır.', '2026-12-05').deadlineAt).toBe('');
    const monthNamed = addVerifiedApplicationDates(listing,
      'Kariyer Kapısı ön başvurusu 14 Aralık 2026 saat 09.00 – 23 Aralık 2026 saat 23.59',
      '2026-12-12');
    expect(monthNamed).toMatchObject({
      publishedAt: '2026-12-14', deadlineAt: '2026-12-23', status: 'yaklasan', enrichmentStatus: 'enriched',
    });
  });

  it('only imports dated municipal recruitment cards and preserves separate correction notices', () => {
    const item = `<a class="duyurular-category-card-wrapper" href="/izmir-duyuru-42">
      <span>4 Aralık 2026</span><p>İZMİR BELEDİYE BAŞKANLIĞINA MEMUR ALIM İLANI...</p></a>`;
    const correction = item.replace('duyuru-42', 'duyuru-43').replace('ALIM İLANI', 'ALIMI DÜZELTME İLANI');
    const nonRecruitment = item.replace('MEMUR ALIM İLANI', 'BÜTÇE DUYURUSU');
    const rows = parseYerelYonetimlerListing(item + item + nonRecruitment + correction);
    expect(rows.map(({ id, sourceListedOn, noticeType }) => ({ id, sourceListedOn, noticeType }))).toEqual([
      { id: 'yerel_yonetimler-42', sourceListedOn: '2026-12-04', noticeType: 'ilan' },
      { id: 'yerel_yonetimler-43', sourceListedOn: '2026-12-04', noticeType: 'duzeltme' },
    ]);
    expect(mergeCrossSourceAnnouncements(rows)).toHaveLength(2);
  });

  it('records an empty Angular shell as a failed check', async () => {
    const result = await readSupplementalSource('ilan_gov', async () => '<app-root></app-root>');
    expect(result.items).toEqual([]);
    expect(result.checkpoint.lastSuccessfulFetchAt).toBeUndefined();
    expect(result.checkpoint.lastError).toContain('doğrulanabilir');
  });

  it('links the demonstrated İlan.gov.tr and Kariyer Kapısı duplicate when the deadline agrees', () => {
    const [listing] = parseIlanGovListing(ilan);
    const published = { ...listing, deadlineAt: '2026-12-21' };
    const original = {
      ...published, source: 'kariyer_kapisi' as const,
      title: 'SELÇUK ÜNİVERSİTESİ REKTÖRLÜĞÜ SÖZLEŞMELİ (4/B) PERSONEL ALIM İLANI',
    };
    expect(canLinkSupplementalListing(original, published)).toBe(true);
    expect(canLinkSupplementalListing(original, { ...published, deadlineAt: '2026-12-14' })).toBe(false);
    expect(canLinkSupplementalListing(original, { ...published, noticeType: 'duzeltme' })).toBe(false);
    const linked = { ...original, verifiedSources: [{ source: published.source, sourceName: published.sourceName, url: published.sourceUrl }] };
    expect(canLinkSupplementalListing(linked, listing)).toBe(true);
  });

  it('retries yerel_yonetimler once on timeout or 5xx with Accept-Language and allows priorityOnly opt-in', async () => {
    const yerelCard = `<a class="duyurular-category-card-wrapper" href="/ankara-duyuru-99">
      <span>4 Aralık 2026</span><p>ANKARA BELEDİYE BAŞKANLIĞINA MEMUR ALIM İLANI</p></a>`;

    const defaultPriorityFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('GetIseAlimPage')) return new Response(JSON.stringify({ searchIlan: [] }), { status: 200 });
      if (url.includes('kamuilan.sbb.gov.tr')) {
        return new Response('<ul id="nav2"><li><a href="ilanDetay.aspx?kod=1"><p class="alt_p1">ANKARA ÜNİVERSİTESİ</p><p class="alt_p2">1 MEMUR ALACAK</p></a></li></ul>', { status: 200 });
      }
      return new Response('', { status: 404 });
    }) as unknown as typeof fetch;

    const skippedRes = await fetchAllOfficialSourcesV2(defaultPriorityFetch, { priorityOnly: true });
    expect(skippedRes.sourceCheckpoints.map((cp) => cp.source)).toEqual(['kariyer_kapisi', 'sbb']);

    let yerelCalls = 0;
    let capturedAcceptLang: string | null = null;
    const timeoutSpy = vi.spyOn(AbortSignal, 'timeout');

    const retryFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('GetIseAlimPage')) return new Response(JSON.stringify({ searchIlan: [] }), { status: 200 });
      if (url.includes('kamuilan.sbb.gov.tr')) {
        return new Response('<ul id="nav2"><li><a href="ilanDetay.aspx?kod=1"><p class="alt_p1">ANKARA ÜNİVERSİTESİ</p><p class="alt_p2">1 MEMUR ALACAK</p></a></li></ul>', { status: 200 });
      }
      if (url.includes('yerelyonetimler.csb.gov.tr')) {
        yerelCalls += 1;
        capturedAcceptLang = new Headers(init?.headers).get('Accept-Language');
        if (yerelCalls === 1) {
          throw Object.assign(new Error('timed out'), { name: 'TimeoutError' });
        }
        return new Response(yerelCard, { status: 200 });
      }
      return new Response('', { status: 404 });
    }) as unknown as typeof fetch;

    const timeoutRetryRes = await fetchAllOfficialSourcesV2(retryFetch, {
      timeoutMs: 3_000,
      priorityOnly: true,
      includeYerelYonetimler: true,
    });
    expect(yerelCalls).toBe(2);
    expect(capturedAcceptLang).toBe('tr-TR,tr;q=0.9');
    expect(timeoutSpy).toHaveBeenCalledWith(8_000);
    expect(timeoutRetryRes.items.some((item) => item.id === 'yerel_yonetimler-99')).toBe(true);

    let fiveXxCalls = 0;
    const fiveXxFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('GetIseAlimPage')) return new Response(JSON.stringify({ searchIlan: [] }), { status: 200 });
      if (url.includes('kamuilan.sbb.gov.tr')) {
        return new Response('<ul id="nav2"><li><a href="ilanDetay.aspx?kod=1"><p class="alt_p1">ANKARA ÜNİVERSİTESİ</p><p class="alt_p2">1 MEMUR ALACAK</p></a></li></ul>', { status: 200 });
      }
      if (url.includes('yerelyonetimler.csb.gov.tr')) {
        fiveXxCalls += 1;
        if (fiveXxCalls === 1) return new Response('Bad Gateway', { status: 502 });
        return new Response(yerelCard, { status: 200 });
      }
      return new Response('', { status: 404 });
    }) as unknown as typeof fetch;

    const fiveXxRes = await fetchAllOfficialSourcesV2(fiveXxFetch, {
      priorityOnly: true,
      includeYerelYonetimler: true,
    });
    expect(fiveXxCalls).toBe(2);
    expect(fiveXxRes.sourceCheckpoints.find((cp) => cp.source === 'yerel_yonetimler')?.lastError).toBeNull();

    let notFoundCalls = 0;
    const notFoundFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('GetIseAlimPage')) return new Response(JSON.stringify({ searchIlan: [] }), { status: 200 });
      if (url.includes('kamuilan.sbb.gov.tr')) {
        return new Response('<ul id="nav2"><li><a href="ilanDetay.aspx?kod=1"><p class="alt_p1">ANKARA ÜNİVERSİTESİ</p><p class="alt_p2">1 MEMUR ALACAK</p></a></li></ul>', { status: 200 });
      }
      if (url.includes('yerelyonetimler.csb.gov.tr')) {
        notFoundCalls += 1;
        return new Response('Not Found', { status: 404 });
      }
      return new Response('', { status: 404 });
    }) as unknown as typeof fetch;

    const notFoundRes = await fetchAllOfficialSourcesV2(notFoundFetch, {
      priorityOnly: true,
      includeYerelYonetimler: true,
    });
    expect(notFoundCalls).toBe(1);
    expect(notFoundRes.sourceCheckpoints.find((cp) => cp.source === 'yerel_yonetimler')?.lastError).toContain('404');

    timeoutSpy.mockRestore();
  });
});
