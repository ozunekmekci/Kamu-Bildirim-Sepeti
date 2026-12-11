import { canLinkSupplementalListing } from './taxonomy';
import { verifiedCanonicalId } from './verified-aliases';
import { sourceHealth } from './source-health';
import { getIstanbulDay } from './application-status';
import { normalizeTrSearch } from '@/lib/turkish';
import type { DatabaseAdapter, SavedSearchFilters } from '@/modules/db/types';
import type {
  Announcement,
  AnnouncementCategory,
  AnnouncementFacets,
  AnnouncementFilter,
  AnnouncementSource,
  AnnouncementStatus,
  EmploymentType,
  ExamType,
  NoticeType,
  SourceCheckpoint,
} from './types';

function parseUtcDayMs(dateInput: string | Date): number | null {
  if (dateInput instanceof Date) {
    if (Number.isNaN(dateInput.getTime())) return null;
    return Date.parse(getIstanbulDay(dateInput));
  }
  const match = String(dateInput).trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    const [, y, m, d] = match;
    return Date.UTC(Number(y), Number(m) - 1, Number(d));
  }
  const parsed = new Date(dateInput);
  if (Number.isNaN(parsed.getTime())) return null;
  return Date.parse(getIstanbulDay(parsed));
}

export function getDeadlineDaysLeft(
  deadlineAt: string,
  referenceDate: string | Date = new Date(),
): number {
  const targetMs = parseUtcDayMs(deadlineAt);
  const refMs = parseUtcDayMs(referenceDate);
  if (targetMs === null || refMs === null) return 0;
  return Math.round((targetMs - refMs) / 86_400_000);
}

// Application start dates can predate the first appearance in our feed.
export function newestOpenFirst(a: Announcement, b: Announcement): number {
  return Number(b.status === 'acik') - Number(a.status === 'acik') ||
    (b.firstIngestedAt ?? b.publishedAt).localeCompare(a.firstIngestedAt ?? a.publishedAt) ||
    b.publishedAt.localeCompare(a.publishedAt);
}

export function filterAnnouncements(
  items: Announcement[],
  filter: AnnouncementFilter = {},
): Announcement[] {
  const {
    status,
    category,
    source,
    employmentType,
    examType,
    noticeType,
    city,
    q,
    educationLevel,
    kpssScoreType,
    maxKpssScore,
    driverLicense,
    department,
  } = filter;
  const normCity = city ? normalizeTrSearch(city) : '';
  const normQuery = q ? normalizeTrSearch(q) : '';
  const normLicenseRaw = driverLicense ? driverLicense.trim() : '';
  const normLicenseSearch = normLicenseRaw ? normalizeTrSearch(normLicenseRaw) : '';
  const targetLicense =
    normLicenseRaw && normLicenseSearch !== 'hepsi' && normLicenseSearch !== 'tumu'
      ? normLicenseRaw.toUpperCase()
      : '';
  const normDepartment = department ? normalizeTrSearch(department) : '';
  const hasMaxKpssScore =
    typeof maxKpssScore === 'number' && Number.isFinite(maxKpssScore);

  return items.filter((item) => {
    if (status && status !== 'hepsi' && item.status !== status) {
      return false;
    }
    if (category && category !== 'hepsi' && item.category !== category) {
      return false;
    }
    if (source && source !== 'hepsi' && item.source !== source &&
        !item.verifiedSources?.some((ref) => ref.source === source)) {
      return false;
    }
    if (employmentType && employmentType !== 'hepsi') {
      const emp = item.employmentType ?? 'diger';
      if (employmentType === 'memur_ab') {
        if (emp !== 'memur_a' && emp !== 'memur_b') {
          return false;
        }
      } else if (emp !== employmentType) {
        return false;
      }
    }
    if (
      examType &&
      examType !== 'hepsi' &&
      (item.examType ?? 'unspecified') !== examType
    ) {
      return false;
    }
    if (
      noticeType &&
      noticeType !== 'hepsi' &&
      (item.noticeType ?? 'ilan') !== noticeType
    ) {
      return false;
    }
    if (normCity && normCity !== 'hepsi' && normCity !== 'tumu') {
      const itemCityMatch = normalizeTrSearch(item.city) === normCity;
      const criteriaCityMatch = item.criteria.cities.some(
        (c) => normalizeTrSearch(c) === normCity,
      );
      const positionCityMatch = (item.positions ?? []).some(
        (pos) => normalizeTrSearch(pos.city) === normCity,
      );
      if (!itemCityMatch && !criteriaCityMatch && !positionCityMatch) {
        return false;
      }
    }
    if (educationLevel && educationLevel !== 'hepsi') {
      const criteriaEduMatch = item.criteria.educationLevels.includes(educationLevel);
      const positionEduMatch = (item.positions ?? []).some(
        (pos) => pos.educationLevel === educationLevel,
      );
      if (!criteriaEduMatch && !positionEduMatch) {
        return false;
      }
    }
    if (kpssScoreType && kpssScoreType !== 'hepsi') {
      const criteriaTypeMatch = item.criteria.kpssScoreTypes.includes(kpssScoreType);
      const positionTypeMatch = (item.positions ?? []).some(
        (pos) => pos.kpssScoreType === kpssScoreType,
      );
      if (!criteriaTypeMatch && !positionTypeMatch) {
        return false;
      }
    }
    if (hasMaxKpssScore) {
      const criteriaScoreOk =
        item.criteria.minKpssScore === null || item.criteria.minKpssScore <= maxKpssScore;
      const positionScoreOk =
        (item.positions?.length ?? 0) > 0 &&
        (item.positions ?? []).some(
          (pos) => pos.minKpssScore === null || pos.minKpssScore <= maxKpssScore,
        );
      if (!criteriaScoreOk && !positionScoreOk) {
        return false;
      }
    }
    if (targetLicense) {
      const licenseMatch = item.criteria.driverLicenses.some(
        (lic) => lic.trim().toUpperCase() === targetLicense,
      );
      if (!licenseMatch) {
        return false;
      }
    }
    if (normDepartment && normDepartment !== 'hepsi' && normDepartment !== 'tumu') {
      const departmentHaystack = normalizeTrSearch(
        [
          ...(item.criteria.departments ?? []),
          ...item.criteria.qualificationCodes,
          item.title,
          item.summary,
          ...item.criteria.summaryLines,
          item.criteria.extractedTextExcerpt ?? '',
          ...(item.positions ?? []).map((pos) => pos.requirementsSummary),
        ].join(' '),
      );
      if (!departmentHaystack.includes(normDepartment)) {
        return false;
      }
    }
    if (normQuery) {
      const searchable = normalizeTrSearch(
        [
          item.institution,
          item.title,
          item.summary,
          item.city,
          item.sourceName,
          item.organizationUnit ?? '',
          ...item.criteria.cities,
          ...item.criteria.summaryLines,
          ...item.criteria.qualificationCodes,
          ...item.criteria.certificates,
          ...(item.criteria.departments ?? []),
          ...item.criteria.driverLicenses,
          item.criteria.extractedTextExcerpt ?? '',
          ...(item.positions ?? []).flatMap((pos) => [
            pos.title,
            pos.unvan ?? '',
            pos.city,
            pos.district ?? '',
            pos.requirementsSummary,
          ]),
        ].join(' '),
      );
      const tokens = normQuery.split(' ').filter(Boolean);
      for (const token of tokens) {
        if (!searchable.includes(token)) {
          return false;
        }
      }
    }
    return true;
  });
}

const SAVED_VALID_STATUSES = new Set(['acik', 'yaklasan', 'kapali', 'hepsi']);
const SAVED_VALID_CATEGORIES = new Set(['atama', 'personel_alimi', 'gorevlendirme', 'hepsi']);
const SAVED_VALID_SOURCES = new Set([
  'kariyer_kapisi',
  'sbb',
  'iskur',
  'resmi_gazete',
  'ilan_gov',
  'yerel_yonetimler',
  'osym_kpss',
  'hepsi',
]);
const SAVED_VALID_EMPLOYMENT_TYPES = new Set([
  'memur_a',
  'memur_b',
  'sozlesmeli_4b',
  'akademik',
  'isci',
  'askeri_guvenlik',
  'gorevde_yukselme',
  'diger',
  'hepsi',
]);
const SAVED_VALID_EXAM_TYPES = new Set([
  'kpss_only',
  'oral_exam',
  'written_and_oral',
  'practice_exam',
  'unspecified',
  'hepsi',
]);
const SAVED_VALID_NOTICE_TYPES = new Set(['ilan', 'duzeltme', 'iptal', 'sonuc', 'hepsi']);
const SAVED_VALID_EDUCATION_LEVELS = new Set(['lisans', 'onlisans', 'ortaogretim', 'hepsi']);
const SAVED_VALID_KPSS_TYPES = new Set(['P3', 'P93', 'P94', 'hepsi']);

export function savedSearchFiltersToAnnouncementFilter(
  filters: SavedSearchFilters,
): AnnouncementFilter {
  const result: AnnouncementFilter = {};

  if (filters.status && SAVED_VALID_STATUSES.has(filters.status)) {
    result.status = filters.status as AnnouncementStatus | 'hepsi';
  }
  if (filters.category && SAVED_VALID_CATEGORIES.has(filters.category)) {
    result.category = filters.category as AnnouncementCategory | 'hepsi';
  }
  if (filters.source && SAVED_VALID_SOURCES.has(filters.source)) {
    result.source = filters.source as AnnouncementSource | 'hepsi';
  }
  if (
    filters.employmentType &&
    filters.employmentType !== 'memur_ab' &&
    SAVED_VALID_EMPLOYMENT_TYPES.has(filters.employmentType)
  ) {
    result.employmentType = filters.employmentType as EmploymentType | 'hepsi';
  }
  if (filters.examType && SAVED_VALID_EXAM_TYPES.has(filters.examType)) {
    result.examType = filters.examType as ExamType | 'hepsi';
  }
  if (filters.noticeType && SAVED_VALID_NOTICE_TYPES.has(filters.noticeType)) {
    result.noticeType = filters.noticeType as NoticeType | 'hepsi';
  }
  if (filters.city?.trim()) {
    result.city = filters.city.trim();
  }
  if (filters.q?.trim()) {
    result.q = filters.q.trim();
  }
  if (filters.educationLevel && SAVED_VALID_EDUCATION_LEVELS.has(filters.educationLevel)) {
    result.educationLevel = filters.educationLevel as
      | 'lisans'
      | 'onlisans'
      | 'ortaogretim'
      | 'hepsi';
  }
  if (filters.kpssScoreType) {
    const normalizedKpss =
      filters.kpssScoreType.trim().toLowerCase() === 'hepsi'
        ? 'hepsi'
        : filters.kpssScoreType.trim().toUpperCase();
    if (SAVED_VALID_KPSS_TYPES.has(normalizedKpss)) {
      result.kpssScoreType = normalizedKpss as 'P3' | 'P93' | 'P94' | 'hepsi';
    }
  }
  if (filters.maxKpssScore !== undefined && filters.maxKpssScore.trim() !== '') {
    const parsedScore = Number(filters.maxKpssScore.trim().replace(',', '.'));
    if (Number.isFinite(parsedScore) && parsedScore >= 0 && parsedScore <= 100) {
      result.maxKpssScore = parsedScore;
    }
  }
  if (filters.driverLicense?.trim()) {
    result.driverLicense = filters.driverLicense.trim();
  }
  if (filters.department?.trim()) {
    result.department = filters.department.trim();
  }

  return result;
}

export function matchesSavedSearchFilters(
  announcement: Announcement,
  filters: SavedSearchFilters,
): boolean {
  if (filters.employmentType === 'memur_ab') {
    if (announcement.employmentType !== 'memur_a' && announcement.employmentType !== 'memur_b') {
      return false;
    }
  }
  const announcementFilter = savedSearchFiltersToAnnouncementFilter(filters);
  return filterAnnouncements([announcement], announcementFilter).length === 1;
}

export function getAnnouncementFacets(items: Announcement[]): AnnouncementFacets {
  const categories: Record<AnnouncementCategory, number> = {
    atama: 0,
    personel_alimi: 0,
    gorevlendirme: 0,
  };
  const sources: Record<AnnouncementSource, number> = {
    kariyer_kapisi: 0,
    sbb: 0,
    iskur: 0,
    resmi_gazete: 0,
    ilan_gov: 0,
    yerel_yonetimler: 0,
    osym_kpss: 0,
  };
  const statuses: Record<AnnouncementStatus, number> = {
    acik: 0,
    yaklasan: 0,
    kapali: 0,
  };
  const citySet = new Set<string>();

  for (const item of items) {
    categories[item.category] = (categories[item.category] ?? 0) + 1;
    for (const source of new Set([item.source, ...(item.verifiedSources ?? []).map((ref) => ref.source)])) {
      sources[source] = (sources[source] ?? 0) + 1;
    }
    statuses[item.status] = (statuses[item.status] ?? 0) + 1;
    if (item.city) {
      citySet.add(item.city);
    }
  }

  const cities = Array.from(citySet).sort((a, b) => a.localeCompare(b, 'tr-TR'));

  return {
    categories,
    sources,
    statuses,
    cities,
  };
}

export async function saveIngestedSourceCheckpoints(
  db: DatabaseAdapter,
  checkpoints: SourceCheckpoint[],
  runner = 'cloudflare_worker',
): Promise<SourceCheckpoint[]> {
  const ingestedAt = new Date().toISOString();
  if (checkpoints.length === 0) return [];
  const previous = new Map((await db.listSourceCheckpoints()).map((cp) => [cp.source, cp]));
  const saved: SourceCheckpoint[] = [];
  for (const checkpoint of checkpoints) {
    const fetchedAt = !checkpoint.lastError && Number.isFinite(Date.parse(checkpoint.lastSuccessfulFetchAt ?? ''))
      ? checkpoint.lastSuccessfulFetchAt! : null;
    const result = await db.upsertSourceCheckpoint({
      ...checkpoint,
      lastSuccessfulFetchAt: fetchedAt,
      lastSuccessfulIngestAt: fetchedAt ? ingestedAt : null,
      lastSuccessfulRunner: fetchedAt ? runner : null,
      lastTransferMs: fetchedAt ? Math.max(0, Date.parse(ingestedAt) - Date.parse(fetchedAt)) : null,
    });
    saved.push(result);
    const prior = previous.get(result.source);
    if (prior && sourceHealth(result.source, prior).status !== 'current' &&
        sourceHealth(result.source, result).status === 'current') {
      console.info(JSON.stringify({ event: 'official_source_recovered', source: result.source, runner }));
    }
    previous.set(result.source, result);
  }
  return saved;
}


export async function linkSupplementalListings(
  db: DatabaseAdapter,
  items: Announcement[],
): Promise<Announcement[]> {
  const supplementals = items.filter(({ source }) => source === 'ilan_gov' || source === 'yerel_yonetimler');
  if (supplementals.length === 0) return items;
  const related = await db.listAnnouncements({
    includePositions: false,
    excludeDemo: true,
    relatedListings: {
      deadlines: [...new Set(supplementals.map((item) => item.deadlineAt).filter(Boolean))],
      sourceUrls: supplementals.map((item) => item.sourceUrl),
    },
  });
  const listings = new Map(items.map((item) => [item.id, item]));
  for (const item of supplementals) {
    const matches = related.filter((other) => canLinkSupplementalListing(other, item));
    if (matches.length !== 1) continue;
    const canonical = listings.get(matches[0].id) ?? matches[0];
    const refs = canonical.verifiedSources?.length ? canonical.verifiedSources : [{
      source: canonical.source, sourceName: canonical.sourceName, url: canonical.sourceUrl,
    }];
    if (!refs.some((ref) => ref.source === item.source && ref.url === item.sourceUrl)) {
      listings.set(canonical.id, {
        ...canonical,
        verifiedSources: [...refs, {
          source: item.source, sourceName: item.sourceName, url: item.sourceUrl,
        }],
      });
    }
    listings.delete(item.id);
  }
  return [...listings.values()];
}

// Check the same non-demo, canonical records used by the feed before advancing
// source timestamps. A successful upsert count alone does not prove visibility.
export async function missingListingIds(db: DatabaseAdapter, items: Pick<Announcement, 'id'>[]) {
  if (!items.length) return [];
  const ids = [...new Set(items.flatMap(({ id }) => [id, verifiedCanonicalId(id)]))];
  const visible = new Set((await db.listAnnouncementStatuses(ids)).map(item => item.id));
  return items.filter(({ id }) => !visible.has(id) && !visible.has(verifiedCanonicalId(id))).map(item => item.id);
}
