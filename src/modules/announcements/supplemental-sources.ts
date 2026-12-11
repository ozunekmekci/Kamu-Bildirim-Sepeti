import { isFollowupNotice, officialReferences } from './followup';
import { normalizeTrSearch } from '@/lib/turkish';
import { computeStatus, extractAttr, extractCriteriaFromText, OFFICIAL_SOURCE_URLS, stripTags } from './parsers';
import {
  classifyAnnouncement, computeContentHash, inferCityFromInstitutionOrText, parseCityAndDistrict,
  parseTurkishDateRange,
} from './taxonomy';
import type { Announcement, SourceCheckpoint } from './types';
import type { ConnectorFetchResult } from './connectors';

export type SupplementalSource = 'ilan_gov' | 'yerel_yonetimler';
export interface RenderedIlanPage {
  html: string;
  details: Record<string, string>;
}

export type RenderIlanPage = (url: string, firstSuccessfulRead: boolean) => Promise<RenderedIlanPage>;

const renderedLink = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
const turkeyDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' });
const exactDate = '\\d{1,2}[./]\\d{1,2}[./]\\d{4}';
const turkishMonth = '(?:ocak|şubat|mart|nisan|mayıs|haziran|temmuz|ağustos|eylül|ekim|kasım|aralık)';
const writtenDate = `(?:${exactDate}|\\d{1,2}\\s+${turkishMonth}\\s+\\d{4})`;
const explicitApplicationRange = new RegExp(
  `(?:başvurular|müracaatlar|başvuruların|ön\\s+başvurusu)\\b[^.!?]{0,75}?(${writtenDate})(?:\\s+saat\\s+\\d{1,2}[.:]\\d{2})?\\s*(?:tarihi\\s*)?(?:ile|ve|[-–])\\s*(${writtenDate})`,
  'u',
);

function verifiedDate(raw: string): string | null {
  const date = parseTurkishDateRange(raw).startDate;
  if (!date) return null;
  const time = Date.parse(date);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === date ? date : null;
}

export function addVerifiedApplicationDates(item: Announcement, detail: string, today: string): Announcement {
  if (isFollowupNotice(item)) return { ...item, noticeReferences: officialReferences(detail) };
  if (item.noticeType !== 'ilan') return item;
  const text = detail.toLocaleLowerCase('tr-TR').replace(/\s+/g, ' ');
  const namedPublication = text.match(new RegExp(`(?:resmî|resmi) gazete yayım tarihi\\s*[: ]\\s*(${exactDate})`, 'u'));
  const published = (namedPublication && verifiedDate(namedPublication[1])) || item.sourceListedOn;
  const dates = text.match(explicitApplicationRange);
  const start = dates && verifiedDate(dates[1]);
  const end = dates && verifiedDate(dates[2]);
  if (!start || !end || start > end || Date.parse(end) - Date.parse(start) > 90 * 86_400_000) {
    return published ? { ...item, sourceListedOn: published, publishedAt: published } : item;
  }
  return {
    ...item, sourceListedOn: published, publishedAt: start, deadlineAt: end,
    status: start > today ? 'yaklasan' : computeStatus(end, today),
    // The detail verifies the dates. Assignment requirements remain unchecked.
    enrichmentStatus: 'enriched',
  };
}

function readLink(attrs: string, base: string): URL | null {
  const href = extractAttr(attrs, 'href');
  if (!href) return null;
  try {
    const url = new URL(href, base);
    if (url.protocol !== 'https:' || url.host !== new URL(base).host || url.username || url.password) return null;
    url.search = '';
    url.hash = '';
    return url;
  } catch {
    return null;
  }
}

function listItem(
  source: SupplementalSource, key: string, sourceUrl: string, institution: string, title: string,
  city: string, listedDay: string | null,
): Announcement {
  const id = `${source}-${key}`;
  return {
    id, externalId: id, source, sourceName: OFFICIAL_SOURCE_URLS[source].name, sourceUrl,
    institution, title, city,
    publishedAt: listedDay ?? '', sourceListedOn: listedDay, deadlineAt: '', status: 'kapali',
    quota: null, summary: title,
    criteria: { ...extractCriteriaFromText('', city), requirementsReviewed: false },
    ...classifyAnnouncement({ source, institution, title }),
    enrichmentStatus: 'pending',
  };
}

export function parseIlanGovListing(html: string): Announcement[] {
  const rows = new Map<string, Announcement>();
  for (const [, attrs, body] of html.matchAll(renderedLink)) {
    const url = readLink(attrs, OFFICIAL_SOURCE_URLS.ilan_gov.url);
    const match = url?.pathname.match(/^\/ilan\/(\d+)\/kamu-akademik-personel-/);
    if (!url || !match || !body.includes('search-results-row')) continue;
    const columns = [...body.matchAll(/<div\b[^>]*class="[^"]*\bcol-border\b[^"]*"[^>]*>([\s\S]*?)<\/div>/gi)]
      .map((m) => stripTags(m[1]));
    const [institution, title, code, city] = columns;
    if (!institution || !title || !/^[A-Z]+\d+$/i.test(code ?? '')) continue;
    const id = match[1];
    rows.set(id, listItem('ilan_gov', id, url.href, institution, title,
      parseCityAndDistrict(city, institution).city, null));
  }
  return [...rows.values()];
}

export function parseYerelYonetimlerListing(html: string): Announcement[] {
  const rows = new Map<string, Announcement>();
  for (const [, attrs, body] of html.matchAll(renderedLink)) {
    const cls = extractAttr(attrs, 'class') ?? '';
    if (!cls.split(/\s+/).includes('duyurular-category-card-wrapper')) continue;
    const url = readLink(attrs, OFFICIAL_SOURCE_URLS.yerel_yonetimler.url);
    const id = url?.pathname.match(/-duyuru-(\d+)$/)?.[1];
    if (!url || !id) continue;
    const title = stripTags(body.match(/<p\b[^>]*>([\s\S]*?)<\/p>/i)?.[1] ?? '').replace(/(?:\.{3}|…)$/, '');
    const text = normalizeTrSearch(title);
    if (!/\b(?:belediye(?:si)?|mahalli idare|il ozel idaresi)\b/.test(text) ||
        !/\b(?:memur|zabita|itfaiye|personel|isci)\b.*\balim/.test(text)) continue;
    const institution = title.match(/^(.+?\s+BELEDİYE(?:\s+BAŞKANLIĞI(?:NA|NDAN)?|Sİ)?)(?:\s|$)/iu)?.[1]
      ?.replace(/BAŞKANLIĞI(?:NA|NDAN)$/u, 'BAŞKANLIĞI') ?? title;
    const dayText = stripTags(body.match(/<span\b[^>]*>([\s\S]*?)<\/span>/i)?.[1] ?? '');
    const listedDay = /^\d{1,2}\s+\p{L}+\s+\d{4}$/u.test(dayText)
      ? parseTurkishDateRange(dayText).startDate : null;
    if (!listedDay) continue;
    rows.set(id, listItem('yerel_yonetimler', id, url.href, institution, title,
      inferCityFromInstitutionOrText(institution, title), listedDay));
  }
  return [...rows.values()];
}

export async function readSupplementalSource(
  source: SupplementalSource,
  read: (url: string) => Promise<string | RenderedIlanPage>,
  previous?: SourceCheckpoint,
  now = new Date(),
): Promise<ConnectorFetchResult> {
  const { name, url } = OFFICIAL_SOURCE_URLS[source];
  const checkedAt = now.toISOString();
  const checkpoint: SourceCheckpoint = {
    source, etag: null, lastModified: null, bodyHash: previous?.bodyHash ?? null,
    lastChangedAt: previous?.lastChangedAt ?? null, lastCheckedAt: checkedAt,
    activeCount: 0, lastError: null,
  };
  try {
    const data = await read(url);
    const html = typeof data === 'string' ? data : data.html;
    const items = source === 'ilan_gov'
      ? parseIlanGovListing(html).map((item) => {
        const detail = typeof data !== 'string' && data.details[item.sourceUrl];
        return detail ? addVerifiedApplicationDates(item, detail, turkeyDay.format(now)) : item;
      })
      : parseYerelYonetimlerListing(html);
    if (items.length === 0) {
      throw new Error('Resmî listeden doğrulanabilir personel ilanı çıkarılamadı.');
    }
    const bodyHash = computeContentHash(items.map(({ id, title, sourceListedOn, deadlineAt }) => [id, title, sourceListedOn, deadlineAt]));
    return {
      items: items.map((item) => ({ ...item, lastSeenAt: checkedAt })),
      error: null,
      checkpoint: {
        ...checkpoint, bodyHash,
        lastChangedAt: bodyHash === previous?.bodyHash ? checkpoint.lastChangedAt : checkedAt,
        lastSuccessfulFetchAt: new Date().toISOString(),
        activeCount: items.length,
      },
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Kaynak erişim hatası.';
    return { items: [], checkpoint: { ...checkpoint, lastError: message }, error: {
      source, sourceName: name, url, message,
    } };
  }
}

export function supplementalCheckDue(checkpoint: SourceCheckpoint | undefined, now = new Date()): boolean {
  if (!checkpoint) return true;
  const delayMinutes = checkpoint.lastError?.includes('HTTP 429') ? 60 : 25;
  return Date.parse(checkpoint.lastCheckedAt) <= now.getTime() - delayMinutes * 60_000;
}
