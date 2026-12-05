import archiveSummaryRaw from '@/data/kpss_archive_summary.json';
import { QUALIFICATIONS_BY_CODE } from '@/data/qualifications';
import { normalizeTrSearch, toTurkishUpper } from '@/lib/turkish';
import { OFFICIAL_SOURCE_URLS } from '@/modules/announcements/parsers';
import { INITIAL_ANNOUNCEMENTS } from '@/modules/announcements/seed';
import {
  Announcement,
  AnnouncementCategory,
  AnnouncementSource,
} from '@/modules/announcements/types';
import { evaluateAnnouncementMatch, MatchingProfileInput } from '@/modules/matching';
import { PlacementRecord } from '@/types/kpss';

export interface InstitutionInsight {
  name: string;
  count: number;
  quota: number;
  avgMinScore: number | null;
}

export interface CityInsight {
  slug: string;
  city: string;
  archivePostsCount: number;
  archiveQuota: number;
  openAnnouncementsCount: number;
  avgMinScore: number | null;
}

export interface QualificationCodeInsight {
  code: string;
  label: string;
  count: number;
}

export interface PeriodInsight {
  period: string;
  postsCount: number;
  totalQuota: number;
  avgMinScore: number | null;
}

export interface CategoryInsight {
  category: AnnouncementCategory;
  label: string;
  openCount: number;
  totalCount: number;
}

export interface PublicInsightsSummary {
  totalArchivePosts: number;
  totalArchiveQuota: number;
  totalOpenAnnouncements: number;
  totalAllAnnouncements: number;
  topInstitutions: InstitutionInsight[];
  topCities: CityInsight[];
  topQualificationCodes: QualificationCodeInsight[];
  periodBreakdown: PeriodInsight[];
  categoryBreakdown: CategoryInsight[];
}

export interface CitySeoCatalogEntry {
  slug: string;
  city: string;
  openAnnouncementsCount: number;
  archivePostsCount: number;
  archiveQuota: number;
  avgMinScore: number | null;
}

export interface CityLandingData {
  slug: string;
  city: string;
  announcements: Announcement[];
  nationalAnnouncements: Announcement[];
  archivePostsCount: number;
  archiveQuota: number;
  avgMinScore: number | null;
  topInstitutions: InstitutionInsight[];
}

export type OfficialSourceSlug =
  | 'kariyer-kapisi'
  | 'kamuilan-sbb'
  | 'iskur'
  | 'resmi-gazete'
  | 'ilan-gov-tr'
  | 'yerel-yonetimler';

export interface SourceLandingData {
  slug: OfficialSourceSlug;
  source: Exclude<AnnouncementSource, 'osym_kpss'>;
  sourceName: string;
  sourceUrl: string;
  description: string;
  announcements: Announcement[];
}

export interface ProfileScenarioComparison {
  baseEligibleCount: number;
  altEligibleCount: number;
  deltaCount: number;
  gained: Announcement[];
  lost: Announcement[];
}

const CATEGORY_DEFINITIONS: Array<{ category: AnnouncementCategory; label: string }> = [
  { category: 'atama', label: 'Atama' },
  { category: 'personel_alimi', label: 'Personel Alımı' },
  { category: 'gorevlendirme', label: 'Görevlendirme' },
];

const SOURCE_CONFIG: Record<
  OfficialSourceSlug,
  {
    source: Exclude<AnnouncementSource, 'osym_kpss'>;
    description: string;
  }
> = {
  'kariyer-kapisi': {
    source: 'kariyer_kapisi',
    description:
      'Cumhurbaşkanlığı İnsan Kaynakları Ofisi Kariyer Kapısı üzerinde yayımlanan merkezi ve sözleşmeli kamu personel alım ilanları.',
  },
  'kamuilan-sbb': {
    source: 'sbb',
    description:
      'T.C. Cumhurbaşkanlığı Strateji ve Bütçe Başkanlığı (SBB) Kamu İlan portalında yayımlanan merkezi kurum, akademik ve sözleşmeli alım duyuruları.',
  },
  iskur: {
    source: 'iskur',
    description:
      'Türkiye İş Kurumu (İŞKUR) kamu iş ilanları kapısında yayımlanan sürekli işçi ve kamu kurumu alım duyuruları.',
  },
  'ilan-gov-tr': {
    source: 'ilan_gov',
    description: 'Basın İlan Kurumu İlan Portalında yayımlanan kamu ve akademik personel ilanları.',
  },
  'yerel-yonetimler': {
    source: 'yerel_yonetimler',
    description: 'Yerel Yönetimler Genel Müdürlüğünün yayımladığı belediye memur ve sözleşmeli personel alım duyuruları.',
  },
  'resmi-gazete': {
    source: 'resmi_gazete',
    description:
      'T.C. Resmî Gazete Çeşitli İlanlar bölümünde yayımlanan memur alımı, uzman yardımcılığı, atama ve görevlendirme duyuruları.',
  },
};

const CITY_CACHE_MAX = 512;
const citySlugCache = new Map<string, string>();
const canonicalCityCache = new Map<string, string>();

/**
 * Converts a Turkish city name into an ASCII URL slug using Turkish search normalization.
 */
export function slugifyTurkishCity(city: string): string {
  const cached = citySlugCache.get(city);
  if (cached !== undefined) return cached;
  const computed = normalizeTrSearch(city).replace(/\s+/g, '-');
  if (citySlugCache.size < CITY_CACHE_MAX) {
    citySlugCache.set(city, computed);
  }
  return computed;
}

function canonicalizeCityName(rawCity: string): string {
  const cached = canonicalCityCache.get(rawCity);
  if (cached !== undefined) return cached;
  const withoutParens = rawCity.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
  const computed = withoutParens ? toTurkishUpper(withoutParens) : '';
  if (canonicalCityCache.size < CITY_CACHE_MAX) {
    canonicalCityCache.set(rawCity, computed);
  }
  return computed;
}

function isGenericNationalCity(city: string): boolean {
  const norm = normalizeTrSearch(city);
  return !norm || norm === 'turkiye geneli' || norm === 'merkez';
}

function computeAverageScore(scores: number[]): number | null {
  if (scores.length === 0) return null;
  const total = scores.reduce((acc, value) => acc + value, 0);
  return Number((total / scores.length).toFixed(2));
}

function parsePeriodOrderKey(period: string): number {
  const parts = period.split('/');
  const year = parseInt(parts[0] ?? '0', 10) || 0;
  const term = parseInt(parts[1] ?? '0', 10) || 0;
  return year * 100 + term;
}

function sortAnnouncementsForDisplay(items: Announcement[]): Announcement[] {
  const statusOrder = { acik: 0, yaklasan: 1, kapali: 2 };
  return [...items].sort((a, b) => {
    if (a.status !== b.status) {
      return statusOrder[a.status] - statusOrder[b.status];
    }
    if (a.status === 'acik') {
      return a.deadlineAt.localeCompare(b.deadlineAt);
    }
    if (a.status === 'yaklasan') {
      return a.publishedAt.localeCompare(b.publishedAt);
    }
    return b.publishedAt.localeCompare(a.publishedAt);
  });
}

function buildInstitutionInsights(records: PlacementRecord[], limit = 10): InstitutionInsight[] {
  const instMap = new Map<
    string,
    { count: number; quota: number; scores: number[] }
  >();

  for (const record of records) {
    if (!record.kurumAdi) continue;
    let bucket = instMap.get(record.kurumAdi);
    if (!bucket) {
      bucket = { count: 0, quota: 0, scores: [] };
      instMap.set(record.kurumAdi, bucket);
    }
    bucket.count += 1;
    bucket.quota += record.kontenjan || 0;
    if (record.tabanPuan !== null && !Number.isNaN(record.tabanPuan)) {
      bucket.scores.push(record.tabanPuan);
    }
  }

  return Array.from(instMap.entries())
    .map(([name, data]) => ({
      name,
      count: data.count,
      quota: data.quota,
      avgMinScore: computeAverageScore(data.scores),
    }))
    .sort((a, b) => {
      if (b.quota !== a.quota) return b.quota - a.quota;
      if (b.count !== a.count) return b.count - a.count;
      return a.name.localeCompare(b.name, 'tr-TR');
    })
    .slice(0, limit);
}

interface ArchiveCitySummary {
  slug: string;
  city: string;
  archivePostsCount: number;
  archiveQuota: number;
  avgMinScore: number | null;
  topInstitutions: InstitutionInsight[];
}

interface ArchiveSummaryData {
  totalArchivePosts: number;
  totalArchiveQuota: number;
  topInstitutions: InstitutionInsight[];
  topQualificationCodes: QualificationCodeInsight[];
  periodBreakdown: PeriodInsight[];
  cities: ArchiveCitySummary[];
}

const ARCHIVE_SUMMARY = archiveSummaryRaw as ArchiveSummaryData;

const ARCHIVE_CITIES_BY_SLUG = new Map<string, ArchiveCitySummary>(
  ARCHIVE_SUMMARY.cities.map((entry) => [entry.slug, entry])
);

function buildCityEntries(
  records: PlacementRecord[] | undefined,
  announcements: Announcement[]
): CityInsight[] {
  const cityMap = new Map<string, CityInsight>();

  if (records !== undefined) {
    const scoresBySlug = new Map<string, number[]>();
    for (const record of records) {
      const canonical = canonicalizeCityName(record.sehir);
      if (!canonical || isGenericNationalCity(canonical)) continue;
      const slug = slugifyTurkishCity(canonical);
      if (!slug || slug === 'turkiye-geneli') continue;

      let entry = cityMap.get(slug);
      if (!entry) {
        entry = {
          slug,
          city: canonical,
          archivePostsCount: 0,
          archiveQuota: 0,
          openAnnouncementsCount: 0,
          avgMinScore: null,
        };
        cityMap.set(slug, entry);
        scoresBySlug.set(slug, []);
      }
      entry.archivePostsCount += 1;
      entry.archiveQuota += record.kontenjan || 0;
      if (record.tabanPuan !== null && !Number.isNaN(record.tabanPuan)) {
        scoresBySlug.get(slug)!.push(record.tabanPuan);
      }
    }

    for (const [slug, entry] of cityMap.entries()) {
      entry.avgMinScore = computeAverageScore(scoresBySlug.get(slug) ?? []);
    }
  } else {
    for (const city of ARCHIVE_SUMMARY.cities) {
      cityMap.set(city.slug, {
        slug: city.slug,
        city: city.city,
        archivePostsCount: city.archivePostsCount,
        archiveQuota: city.archiveQuota,
        openAnnouncementsCount: 0,
        avgMinScore: city.avgMinScore,
      });
    }
  }

  for (const item of announcements) {
    if (item.status !== 'acik') continue;
    const itemSlugsSeen = new Set<string>();
    const rawCities = [item.city, ...(item.criteria?.cities ?? [])];
    for (const rawCity of rawCities) {
      const canonical = canonicalizeCityName(rawCity);
      if (!canonical || isGenericNationalCity(canonical)) continue;
      const slug = slugifyTurkishCity(canonical);
      if (!slug || slug === 'turkiye-geneli') continue;
      if (itemSlugsSeen.has(slug)) continue;
      itemSlugsSeen.add(slug);

      let entry = cityMap.get(slug);
      if (!entry) {
        entry = {
          slug,
          city: canonical,
          archivePostsCount: 0,
          archiveQuota: 0,
          openAnnouncementsCount: 0,
          avgMinScore: null,
        };
        cityMap.set(slug, entry);
      }
      entry.openAnnouncementsCount += 1;
    }
  }

  return Array.from(cityMap.values());
}

/**
 * Computes aggregate public analytics from precomputed archive summary or explicit KPSS placement records.
 */
export function getPublicInsightsSummary(
  records?: PlacementRecord[],
  announcements: Announcement[] = INITIAL_ANNOUNCEMENTS
): PublicInsightsSummary {
  const totalOpenAnnouncements = announcements.filter((a) => a.status === 'acik').length;
  const categoryBreakdown: CategoryInsight[] = CATEGORY_DEFINITIONS.map(
    ({ category, label }) => {
      let openCount = 0;
      let totalCount = 0;
      for (const item of announcements) {
        if (item.category === category) {
          totalCount += 1;
          if (item.status === 'acik') {
            openCount += 1;
          }
        }
      }
      return {
        category,
        label,
        openCount,
        totalCount,
      };
    }
  );

  const topCities: CityInsight[] = buildCityEntries(records, announcements)
    .sort((a, b) => {
      if (b.archiveQuota !== a.archiveQuota) return b.archiveQuota - a.archiveQuota;
      if (b.archivePostsCount !== a.archivePostsCount) {
        return b.archivePostsCount - a.archivePostsCount;
      }
      if (b.openAnnouncementsCount !== a.openAnnouncementsCount) {
        return b.openAnnouncementsCount - a.openAnnouncementsCount;
      }
      return a.city.localeCompare(b.city, 'tr-TR');
    })
    .slice(0, 15);

  if (records === undefined) {
    return {
      totalArchivePosts: ARCHIVE_SUMMARY.totalArchivePosts,
      totalArchiveQuota: ARCHIVE_SUMMARY.totalArchiveQuota,
      totalOpenAnnouncements,
      totalAllAnnouncements: announcements.length,
      topInstitutions: ARCHIVE_SUMMARY.topInstitutions,
      topCities,
      topQualificationCodes: ARCHIVE_SUMMARY.topQualificationCodes,
      periodBreakdown: ARCHIVE_SUMMARY.periodBreakdown,
      categoryBreakdown,
    };
  }

  let totalArchiveQuota = 0;
  const codeCounts = new Map<string, number>();
  const periodMap = new Map<
    string,
    { postsCount: number; totalQuota: number; scores: number[] }
  >();

  for (const record of records) {
    const quota = record.kontenjan || 0;
    totalArchiveQuota += quota;

    if (record.donem) {
      let periodBucket = periodMap.get(record.donem);
      if (!periodBucket) {
        periodBucket = { postsCount: 0, totalQuota: 0, scores: [] };
        periodMap.set(record.donem, periodBucket);
      }
      periodBucket.postsCount += 1;
      periodBucket.totalQuota += quota;
      if (record.tabanPuan !== null && !Number.isNaN(record.tabanPuan)) {
        periodBucket.scores.push(record.tabanPuan);
      }
    }

    const uniqueCodes = new Set(record.nitelikKodlari ?? []);
    for (const code of uniqueCodes) {
      codeCounts.set(code, (codeCounts.get(code) ?? 0) + 1);
    }
  }

  const topInstitutions = buildInstitutionInsights(records, 10);

  const topQualificationCodes: QualificationCodeInsight[] = Array.from(codeCounts.entries())
    .map(([code, count]) => ({
      code,
      label: QUALIFICATIONS_BY_CODE[code]?.kisaTanim ?? `Nitelik Kodu ${code}`,
      count,
    }))
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return a.code.localeCompare(b.code, 'tr-TR');
    })
    .slice(0, 10);

  const periodBreakdown: PeriodInsight[] = Array.from(periodMap.entries())
    .map(([period, data]) => ({
      period,
      postsCount: data.postsCount,
      totalQuota: data.totalQuota,
      avgMinScore: computeAverageScore(data.scores),
    }))
    .sort((a, b) => parsePeriodOrderKey(a.period) - parsePeriodOrderKey(b.period));

  return {
    totalArchivePosts: records.length,
    totalArchiveQuota,
    totalOpenAnnouncements,
    totalAllAnnouncements: announcements.length,
    topInstitutions,
    topCities,
    topQualificationCodes,
    periodBreakdown,
    categoryBreakdown,
  };
}

/**
 * Returns deterministic Turkish province catalog sorted by combined activity descending.
 */
export function getCitySeoCatalog(
  records?: PlacementRecord[],
  announcements: Announcement[] = INITIAL_ANNOUNCEMENTS
): CitySeoCatalogEntry[] {
  return buildCityEntries(records, announcements)
    .map((entry) => ({
      slug: entry.slug,
      city: entry.city,
      openAnnouncementsCount: entry.openAnnouncementsCount,
      archivePostsCount: entry.archivePostsCount,
      archiveQuota: entry.archiveQuota,
      avgMinScore: entry.avgMinScore,
    }))
    .sort((a, b) => {
      const activityA = a.openAnnouncementsCount * 500 + a.archiveQuota + a.archivePostsCount;
      const activityB = b.openAnnouncementsCount * 500 + b.archiveQuota + b.archivePostsCount;
      if (activityB !== activityA) return activityB - activityA;
      if (b.archiveQuota !== a.archiveQuota) return b.archiveQuota - a.archiveQuota;
      return a.city.localeCompare(b.city, 'tr-TR');
    });
}

interface CityArchiveBucket {
  city: string;
  records: PlacementRecord[];
  archiveQuota: number;
  scores: number[];
  topInstitutions?: InstitutionInsight[];
}

const cityArchiveIndexCache = new WeakMap<PlacementRecord[], Map<string, CityArchiveBucket>>();

function getCityArchiveIndex(records: PlacementRecord[]): Map<string, CityArchiveBucket> {
  const cached = cityArchiveIndexCache.get(records);
  if (cached) return cached;

  const index = new Map<string, CityArchiveBucket>();
  for (const record of records) {
    const canonical = canonicalizeCityName(record.sehir);
    if (!canonical || isGenericNationalCity(canonical)) continue;
    const slug = slugifyTurkishCity(canonical);
    if (!slug || slug === 'turkiye-geneli' || slug === 'merkez') continue;

    let bucket = index.get(slug);
    if (!bucket) {
      bucket = { city: canonical, records: [], archiveQuota: 0, scores: [] };
      index.set(slug, bucket);
    }
    bucket.records.push(record);
    bucket.archiveQuota += record.kontenjan || 0;
    if (record.tabanPuan !== null && !Number.isNaN(record.tabanPuan)) {
      bucket.scores.push(record.tabanPuan);
    }
  }

  cityArchiveIndexCache.set(records, index);
  return index;
}

/**
 * Resolves city landing page data for a normalized Turkish city slug.
 */
export function getCityLandingData(
  slug: string,
  allAnnouncements: Announcement[] = INITIAL_ANNOUNCEMENTS,
  records?: PlacementRecord[]
): CityLandingData | null {
  const targetSlug = slugifyTurkishCity(slug);
  if (!targetSlug || targetSlug === 'turkiye-geneli' || targetSlug === 'merkez') {
    return null;
  }

  let archiveData: {
    city: string;
    archivePostsCount: number;
    archiveQuota: number;
    avgMinScore: number | null;
    topInstitutions: InstitutionInsight[];
  } | null = null;

  if (records !== undefined) {
    const bucket = getCityArchiveIndex(records).get(targetSlug);
    if (bucket) {
      if (!bucket.topInstitutions) {
        bucket.topInstitutions = buildInstitutionInsights(bucket.records, 10);
      }
      archiveData = {
        city: bucket.city,
        archivePostsCount: bucket.records.length,
        archiveQuota: bucket.archiveQuota,
        avgMinScore: computeAverageScore(bucket.scores),
        topInstitutions: bucket.topInstitutions,
      };
    }
  } else {
    const precomputed = ARCHIVE_CITIES_BY_SLUG.get(targetSlug);
    if (precomputed) {
      archiveData = {
        city: precomputed.city,
        archivePostsCount: precomputed.archivePostsCount,
        archiveQuota: precomputed.archiveQuota,
        avgMinScore: precomputed.avgMinScore,
        topInstitutions: precomputed.topInstitutions,
      };
    }
  }

  const cityAnnouncements: Announcement[] = [];
  const nationalAnnouncements: Announcement[] = [];
  let matchedCityLabel: string | null = archiveData ? archiveData.city : null;

  for (const item of allAnnouncements) {
    const rawCities = [item.city, ...(item.criteria?.cities ?? [])];
    let matchesCity = false;
    let isNational = false;

    for (const rawCity of rawCities) {
      const canonical = canonicalizeCityName(rawCity);
      if (!canonical) continue;
      if (slugifyTurkishCity(canonical) === targetSlug) {
        matchesCity = true;
        if (!matchedCityLabel) {
          matchedCityLabel = canonical;
        }
      } else if (normalizeTrSearch(canonical) === 'turkiye geneli') {
        isNational = true;
      }
    }

    if (matchesCity) {
      cityAnnouncements.push(item);
    } else if (isNational) {
      nationalAnnouncements.push(item);
    }
  }

  if (!matchedCityLabel) {
    return null;
  }

  if (!archiveData) {
    return {
      slug: targetSlug,
      city: matchedCityLabel,
      announcements: sortAnnouncementsForDisplay(cityAnnouncements),
      nationalAnnouncements: sortAnnouncementsForDisplay(nationalAnnouncements),
      archivePostsCount: 0,
      archiveQuota: 0,
      avgMinScore: null,
      topInstitutions: [],
    };
  }

  return {
    slug: targetSlug,
    city: matchedCityLabel,
    announcements: sortAnnouncementsForDisplay(cityAnnouncements),
    nationalAnnouncements: sortAnnouncementsForDisplay(nationalAnnouncements),
    archivePostsCount: archiveData.archivePostsCount,
    archiveQuota: archiveData.archiveQuota,
    avgMinScore: archiveData.avgMinScore,
    topInstitutions: archiveData.topInstitutions,
  };
}

/**
 * Resolves official source landing page data for supported public recruitment portals.
 */
export function getSourceLandingData(
  slug: string,
  allAnnouncements: Announcement[] = INITIAL_ANNOUNCEMENTS
): SourceLandingData | null {
  const rawNormalized = slugifyTurkishCity(slug);
  const normalized = (
    rawNormalized === 'sbb' ? 'kamuilan-sbb' : rawNormalized
  ) as OfficialSourceSlug;
  const config = SOURCE_CONFIG[normalized];
  if (!config) {
    return null;
  }

  const sourceMeta = OFFICIAL_SOURCE_URLS[config.source];
  const filtered = allAnnouncements.filter((item) => item.source === config.source ||
    item.verifiedSources?.some((ref) => ref.source === config.source));

  return {
    slug: normalized,
    source: config.source,
    sourceName: sourceMeta.name,
    sourceUrl: sourceMeta.url,
    description: config.description,
    announcements: sortAnnouncementsForDisplay(filtered),
  };
}

/**
 * Compares open announcement eligibility between a baseline profile and an alternate scenario.
 */
export function compareProfileScenarios(
  baseProfile: MatchingProfileInput,
  altProfile: MatchingProfileInput,
  announcements: Announcement[] = INITIAL_ANNOUNCEMENTS
): ProfileScenarioComparison {
  const openAnnouncements = announcements.filter((item) => item.status === 'acik');
  const gained: Announcement[] = [];
  const lost: Announcement[] = [];
  let baseEligibleCount = 0;
  let altEligibleCount = 0;

  for (const announcement of openAnnouncements) {
    const baseEligible = evaluateAnnouncementMatch(baseProfile, announcement).eligible;
    const altEligible = evaluateAnnouncementMatch(altProfile, announcement).eligible;

    if (baseEligible) baseEligibleCount += 1;
    if (altEligible) altEligibleCount += 1;

    if (!baseEligible && altEligible) {
      gained.push(announcement);
    } else if (baseEligible && !altEligible) {
      lost.push(announcement);
    }
  }

  return {
    baseEligibleCount,
    altEligibleCount,
    deltaCount: altEligibleCount - baseEligibleCount,
    gained,
    lost,
  };
}
