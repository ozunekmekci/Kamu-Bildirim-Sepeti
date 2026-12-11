import { describe, expect, it } from 'vitest';
import { fetchIskurKamuMemur, fetchKariyerKapisiApi, parseSbbKamuIlanHtml } from '@/modules/announcements/connectors';
import { withApplicationStatus } from '@/modules/announcements/application-status';
import { MemoryDbAdapter } from '@/modules/db/memory-adapter';
import { missingListingIds } from '@/modules/announcements/filters';
import { gazetteDocuments, parseGazetteDocument } from '../scripts/gazette';
import { scanIlanGov } from '../scripts/ilan-gov';
import { POST as postCronIngest } from '@/app/api/cron/ingest/route';
import { resetMemoryDb } from '@/modules/db';

const timeline = (range: string, day = '8', month = 'Aralık') =>
  `<ul id="nav2"><li><time><h4>${day}</h4><h3>${month}</h3></time>
    <a href="ilanDetay.aspx?kod=123"><img src="logo.png#12.12.2026">
    <p class="alt_p1">BOZKÖY BELEDİYE BAŞKANLIĞI</p>
    <p class="alt_p2">1 ZABITA MEMURU ALACAK<em>(${range})</em></p></a></li></ul>`;

describe('source coverage', () => {
  it('keeps the saved SBB link when a December notice accepts applications only in January', () => {
    for (const day of ['2026-12-12', '2027-01-03', '2027-01-18']) {
      const [item] = parseSbbKamuIlanHtml(timeline('18 Ocak - 20 Ocak'), day);
      expect(withApplicationStatus(item, day)).toMatchObject({
        id: 'sbb-96059bc9af73ea8a', publishedAt: '2027-01-18', deadlineAt: '2027-01-20',
        sourceListedOn: '2026-12-08', status: day === '2027-01-18' ? 'acik' : 'yaklasan',
      });
    }
  });

  it('keeps a cross-year range stable after January and honors explicit dates', () => {
    const html = timeline('20 Aralık - 05 Ocak');
    const [first] = parseSbbKamuIlanHtml(html, '2026-12-29');
    expect(parseSbbKamuIlanHtml(html.replace('12.12.2026', '01.01.2027'), '2027-01-01')[0])
      .toMatchObject({ id: first.id, publishedAt: '2026-12-20', deadlineAt: '2027-01-05' });
    expect(parseSbbKamuIlanHtml(timeline('18 Ocak 2026 - 20 Ocak 2026'), '2026-12-12')[0].deadlineAt).toBe('2026-01-20');
  });

  it('reads every active province and reports truncated or incomplete responses', async () => {
    const map = Array.from({ length: 31 }, (_, i) =>
      `<g data-plakakodu="${i + 1}" data-iladi="Ankara" data-count="1"></g>`).join('');
    const read = async (input: RequestInfo | URL) => {
      const id = new URL(String(input)).searchParams.get('idId');
      return new Response(id ? `<tr class="clickable-row" data-file-url="/${id}.pdf"><td>25.12.2026</td><td>Memur alımı</td></tr>` : map);
    };
    expect((await fetchIskurKamuMemur(read)).items).toHaveLength(31);
    const capped = await fetchIskurKamuMemur(read, { maxCities: 30 });
    expect(capped.checkpoint.lastError).toBeTruthy();
    expect(capped.checkpoint.lastSuccessfulFetchAt).toBeFalsy();
    const partial = await fetchIskurKamuMemur(async input =>
      String(input).includes('?idId=1&') ? new Response('<table/>') : read(input));
    expect(partial.items).toHaveLength(30);
    expect(partial.checkpoint.lastSuccessfulFetchAt).toBeFalsy();
    expect(partial.errors).toHaveLength(1);
  });

  it('preserves valid rows without reporting a full scan when a source row is unreadable', async () => {
    const result = await fetchKariyerKapisiApi(async () => Response.json({ searchIlan: [
      { guid: 'one', kurumAdi: 'Kurum', ilanBaslik: 'Personel Alımı' }, { guid: 'two' },
    ] }));
    expect(result.items).toHaveLength(1);
    expect(result.checkpoint.lastError).toBeTruthy();
    expect(result.checkpoint.lastSuccessfulFetchAt).toBeFalsy();
  });
});


it('checks the stored identity, including a verified alias, rather than write totals', async () => {
  const [item] = parseSbbKamuIlanHtml(timeline('18 Ocak - 20 Ocak'), '2026-12-12');
  const db = new MemoryDbAdapter([]);
  const canonical = 'kariyer_kapisi-kariyer_kapisi-8b27a0d4-9c23-4999-92f2-90964dfa52f2';
  await db.upsertAnnouncements([{ ...item, id: canonical }]);
  expect(await missingListingIds(db, [{ id: 'sbb-f12bc7d48297a0f5' }, item])).toEqual([item.id]);
});

it('scans same-day gazette PDFs only and separates two recruitment sections in one file', () => {
  const day = '2026-12-12';
  const files = gazetteDocuments('<a href="20261212-4-8.pdf"><a href="20261211-4-1.pdf"><a href="https://other.test/20261212-4-9.pdf">', day);
  expect(files).toEqual(['https://www.resmigazete.gov.tr/ilanlar/eskiilanlar/2026/12/20261212-4-8.pdf']);
  const items = parseGazetteDocument([
    'Örnek Üniversitesi Rektörlüğünden:', 'ÖĞRETİM ÜYESİ ALIM İLANI',
    'Başvuru süresi ilanın Resmi Gazete ’de yayımlandığı tarihten itibaren (yayımlandığı tarih dâhil) 15 (on beş) gündür.',
    'Örnek Üniversitesi Rektörlüğünden:', 'ÖĞRETİM ELEMANI ALIM İLANI',
    'Başvuru Başlama ve Son Başvuru Tarihi 12.12.2026 – 26.12.2026',
    'Örnek Bakanlığından:', 'İHALELERE KATILMAKTAN YASAKLAMA KARARI',
  ].join('\n'), files[0], day);
  expect(items).toHaveLength(2);
  expect(items[0].id).not.toBe(items[1].id);
  expect(items.every(item => item.deadlineAt === '2026-12-26')).toBe(true);
});

it('scans ilan.gov.tr via Chromium dump, caches detail text and links supplemental duplicates on ingest', async () => {
  const { mkdtemp, rm } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const dir = await mkdtemp(tmpdir() + '/kbs-ilan-test-');
  const listingHtml = `<a href="/ilan/2322615/kamu-akademik-personel-tika-uzman">
    <div class="search-results-row">
      <div class="col col-border">TÜRK İŞBİRLİĞİ VE KOORDİNASYON AJANSI BAŞKANLIĞI</div>
      <div class="col col-border">Sözleşmeli Alan Uzmanı Alım İlanı</div>
      <div class="col col-border">DPB999111</div>
      <div class="col col-border">ANKARA</div>
    </div></a>`;
  const detailHtml = '<html><body><h1>TİKA</h1><p>Kariyer Kapısı ön başvurusu 14 Aralık 2026 saat 09.00 – 23 Aralık 2026 saat 23.59</p></body></html>';
  const fetched: string[] = [];
  const dumpDom = async (url: string) => {
    fetched.push(url);
    return url.includes('currentPage=1') ? listingHtml : detailHtml;
  };
  try {
    const first = await scanIlanGov(dir, dumpDom, new Date('2026-12-12T08:00:00Z'));
    expect(first.errors).toEqual([]);
    expect(first.items).toHaveLength(1);
    expect(first.items[0]).toMatchObject({
      id: 'ilan_gov-2322615', publishedAt: '2026-12-14', deadlineAt: '2026-12-23', status: 'yaklasan',
    });
    expect(fetched).toHaveLength(2);

    const second = await scanIlanGov(dir, dumpDom, new Date('2026-12-12T08:20:00Z'));
    expect(second.items[0].deadlineAt).toBe('2026-12-23');
    expect(fetched).toHaveLength(3); // Reused cached detail page

    const db = resetMemoryDb();
    db.reset([]);
    const canonical = {
      ...first.items[0],
      id: 'kariyer_kapisi-tika-1',
      externalId: 'KARIYER_KAPISI-tika-1',
      source: 'kariyer_kapisi' as const,
      sourceName: 'Kariyer Kapısı',
      sourceUrl: 'https://kariyerkapisi.gov.tr/IlanDetay?i=tika-1',
      isDemo: false,
    };
    await db.upsertAnnouncements([canonical]);
    const res = await postCronIngest(new Request('http://localhost/api/cron/ingest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: first.items,
        checkpoints: first.sourceCheckpoints,
        triggeredBy: 'ilan_gov_runner',
        stage: 'listings',
      }),
    }));
    expect(res.status).toBe(200);
    const stored = await db.getAnnouncementById(canonical.id);
    expect(stored?.verifiedSources?.some((ref) => ref.source === 'ilan_gov')).toBe(true);
    expect(await db.getAnnouncementById('ilan_gov-2322615')).toBeNull();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
