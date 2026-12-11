import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { normalizeTrSearch } from '../src/lib/turkish';
import { getIstanbulDay } from '../src/modules/announcements/application-status';
import { officialReferences } from '../src/modules/announcements/followup';
import { extractCriteriaFromText, OFFICIAL_SOURCE_URLS } from '../src/modules/announcements/parsers';
import { classifyAnnouncement, computeContentHash, inferCityFromInstitutionOrText, isPublicRecruitmentResmiGazeteItem, parseTurkishDateRange } from '../src/modules/announcements/taxonomy';
import type { Announcement } from '../src/modules/announcements/types';
import type { FetchAllOfficialV2Result } from '../src/modules/announcements/connectors';
import { fetchAndExtractPdfText } from './pdf-extract';

const source = 'resmi_gazete';
const { name: sourceName, url } = OFFICIAL_SOURCE_URLS[source];

export function gazetteDocuments(index: string, day: string): string[] {
  const prefix = day.replaceAll('-', '') + '-4-';
  const folder = url + 'ilanlar/eskiilanlar/' + day.slice(0, 7).replace('-', '/') + '/';
  const names = Array.from(index.matchAll(/href\s*=\s*["'](?:\.\/)?(\d{8}-4-\d+\.pdf)["']/gi), m => m[1]);
  return [...new Set(names.filter(name => name.startsWith(prefix)).map(name => folder + name))];
}

// A single PDF can carry several calls. Only accept institution + recruitment
// headings. A date elsewhere in the document may describe an exam or a prior call.
export function parseGazetteDocument(text: string, sourceUrl: string, day: string): Announcement[] {
  const results: Announcement[] = [];
  const sections = [...text.matchAll(/^[ \t\f]*([^\r\n:]{4,170}(?:ndan|nden|dan|den)):\s*([^\r\n]{4,175})/gmi)];
  for (const [index, match] of sections.entries()) {
    const body = text.slice(match.index, sections[index + 1]?.index).replace(/\s+/g, ' ').trim();
    const institution = match[1].trim().replace(/lığından$/u, 'lığı').replace(/lüğünden$/u, 'lüğü');
    const title = match[2].trim().replace(/\s+/g, ' ');
    const head = normalizeTrSearch(title);
    const followup = /^(?:iptal|duzeltme|sure uzatim|sure uzatma) ilani/.test(head);
    const summary = body.slice(0, 400);
    if (!isPublicRecruitmentResmiGazeteItem(title, summary) ||
        (!followup && !/\b(?:alim|alimi|alinacaktir|istihdami|giris sinavi|alimina)\b/.test(head))) continue;
    const classification = classifyAnnouncement({ source, institution, title });
    const dates = body.match(/başvuru başlama ve son başvuru tarihi\s*:?\s*(\d{2}\.\d{2}\.\d{4}\s*[-–]\s*\d{2}\.\d{2}\.\d{4})/iu);
    const range = dates && parseTurkishDateRange(dates[1]);
    const inclusive = body.match(/Başvuru süresi ilanın Resm[iî] Gazete\s*['’]de yayımlandığı tarihten itibaren\s*\(yayımlandığı tarih d[âa]hil\)\s*(\d{1,2})\b/iu);
    const days = Number(inclusive?.[1]);
    const deadlineAt = followup ? '' : range?.endDate || (days > 0 && days <= 90
      ? new Date(Date.parse(day) + (days - 1) * 86_400_000).toISOString().slice(0, 10) : '');
    const city = inferCityFromInstitutionOrText(institution, title);
    const id = 'resmi_gazete-' + computeContentHash([sourceUrl, index]);
    results.push({
      id, externalId: id, source, sourceName, sourceUrl, title, institution, city, quota: null,
      ...classification, noticeType: followup && head.startsWith('sure') ? 'duzeltme' : classification.noticeType,
      sourceListedOn: day, publishedAt: range?.startDate ?? day, deadlineAt,
      status: deadlineAt && deadlineAt >= day ? 'acik' : 'kapali', summary,
      ...(followup ? { noticeReferences: officialReferences(body) } : {}),
      criteria: { ...extractCriteriaFromText(title, city), requirementsReviewed: false },
      enrichmentStatus: 'pending', isDemo: false,
    });
  }
  return results;
}

export async function scanGazette(fetcher: typeof fetch, cacheDir?: string): Promise<FetchAllOfficialV2Result> {
  const checked = new Date();
  const day = getIstanbulDay(checked);
  const checkedAt = checked.toISOString();
  const cacheFile = cacheDir && path.join(cacheDir, 'gazette.json');
  const documents: Record<string, Announcement[]> = {};
  const errors: FetchAllOfficialV2Result['errors'] = [];
  const fail = (address: string, message: string) => errors.push({ source, sourceName, url: address, message });
  const folder = day.slice(0, 7).replace('-', '/');
  const indexUrl = url + 'ilanlar/eskiilanlar/' + folder + '/' + day.replaceAll('-', '') + '-4.htm';
  try {
    const response = await fetcher(indexUrl, { signal: AbortSignal.timeout(25_000) });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const files = gazetteDocuments(await response.text(), day);
    if (!files.length) throw new Error('Günlük ilan dizini doğrulanamadı.');
    const cached: Record<string, Announcement[]> = cacheFile
      ? await readFile(cacheFile, 'utf8').then(raw => JSON.parse(raw)).catch(() => ({})) : {};
    for (let i = 0; i < files.length; i += 3) {
      await Promise.all(files.slice(i, i + 3).map(async address => {
        if (Array.isArray(cached[address])) {
          documents[address] = cached[address];
          return;
        }
        const { text } = await fetchAndExtractPdfText(address, { fetcher, source, enableOcr: true });
        if (!text.split('\f').some(page => page.trim().length >= 100)) {
          fail(address, 'PDF metni doğrulanamadı.');
          return;
        }
        documents[address] = parseGazetteDocument(text, address, day);
      }));
      if (cacheFile) await writeFile(cacheFile, JSON.stringify(documents), { mode: 0o600 });
    }
  } catch (error) {
    fail(indexUrl, error instanceof Error ? error.message : 'İlan dizini okunamadı.');
  }
  const items = Object.values(documents).flat().map(item => ({ ...item, lastSeenAt: checkedAt }));
  return {
    items, rawCount: items.length, dedupedCount: items.length, errors,
    sourceCheckpoints: [{
      source, lastCheckedAt: checkedAt, lastChangedAt: checkedAt, etag: null, lastModified: null,
      bodyHash: computeContentHash(items.map(item => item.id).sort()), activeCount: items.length,
      lastSuccessfulFetchAt: errors.length ? null : new Date().toISOString(),
      lastError: errors.length ? errors.length + ' belge veya dizin hatası. ' + errors[0].message : null,
    }],
  };
}
