import { verifiedCanonicalId } from '@/modules/announcements/verified-aliases';
import { DETAIL_PARSER_VERSION } from '@/modules/announcements/requirements-review';
import { reviewedPositionRequirements } from '@/modules/announcements/position-requirements';
import type { WatchPreferences } from '@/data/locations';
import { normalizeTrSearch } from '@/lib/turkish';
import { getApplicationStatus, getIstanbulDay, withApplicationStatus } from '@/modules/announcements/application-status';
import { isSbbRefererProtectedUrl, resolveOfficialLink } from '@/modules/announcements/official-link';
import { filterAnnouncements } from '@/modules/announcements/filters';
import { classifyAnnouncement, isPublicRecruitmentResmiGazeteItem } from '@/modules/announcements/taxonomy';
import type {
  Announcement,
  AnnouncementCriteria,
  AnnouncementPosition,
  EmploymentType,
  EnrichmentStatus,
  ExamType,
  MilitaryStatus,
  NoticeType,
  SourceCheckpoint,
  VerifiedSourceRef,
} from '@/modules/announcements/types';
import type {
  AnnouncementStatusRow,
  AnnouncementUpdate,
  CandidateSlot,
  NamedCandidateProfile,
  PendingUpdatePush,
  ApplicationProgress,
  AuthToken,
  AuthTokenPurpose,
  CreateUserInput,
  DatabaseAdapter,
  EducationLevel,
  KpssScoreType,
  ListAnnouncementsFilter,
  NotificationPreferences,
  PlanTier,
  PruneRowsResult,
  PushSubscriptionRecord,
  AlertDeliveryKey,
  ReminderLog,
  SavedAnnouncementRecord,
  SavedAnnouncementWithItem,
  SavedSearchFilters,
  SavedSearchRecord,
  Session,
  StoredUser,
  Subscription,
  SubscriptionStatus,
  SyncRun,
  UpsertAnnouncementsResult,
  UserProfile,
} from './types';

export interface D1PreparedStatementLike {
  bind(...values: unknown[]): D1PreparedStatementLike;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results?: T[] }>;
  run(): Promise<{ success?: boolean; meta?: { changes?: number } }>;
}

export interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatementLike;
  batch(statements: D1PreparedStatementLike[]): Promise<unknown[]>;
}

const LEGACY_SEED_ID_PATTERN = /^(kk|isk|rg)-2026-\d+$/i;
const D1_BATCH_CHUNK_SIZE = 30;

export function isLegacySeedId(id: string): boolean {
  return LEGACY_SEED_ID_PATTERN.test(id);
}

export function isDemoAnnouncement(item: Pick<Announcement, 'id' | 'isDemo'>): boolean {
  return item.isDemo === true || isLegacySeedId(item.id);
}

export function mergeVerifiedSources(
  existing: VerifiedSourceRef[] | undefined,
  incoming: VerifiedSourceRef[] | undefined,
): VerifiedSourceRef[] {
  const merged = new Map<string, VerifiedSourceRef>();
  for (const ref of [...(existing ?? []), ...(incoming ?? [])]) {
    if (!ref || !ref.source || !ref.url) continue;
    // SBB issues a different token for the same listing on each scan.
    const volatileSbb = ref.source === 'sbb' && isSbbRefererProtectedUrl(ref.url);
    const key = volatileSbb ? 'sbb:detail' : `${ref.source}:${ref.url}`;
    if (volatileSbb || !merged.has(key)) merged.set(key, { ...ref });
  }
  return [...merged.values()];
}

export function isNoisyNonRecruitmentRow(
  item: Pick<Announcement, 'id' | 'source' | 'title' | 'summary' | 'isDemo'> & {
    sourceUrl?: string;
  },
): boolean {
  if (isDemoAnnouncement(item)) return false;
  if (item.source === 'resmi_gazete') {
    return !isPublicRecruitmentResmiGazeteItem(item.title, item.summary);
  }
  if (item.source === 'iskur') {
    const norm = normalizeTrSearch(`${item.title} ${item.summary}`);
    const hasStrongHiring =
      norm.includes('memur') ||
      norm.includes('personel alim') ||
      norm.includes('personel istihdam') ||
      norm.includes('sozlesmeli') ||
      norm.includes('isci alim') ||
      norm.includes('kadro') ||
      norm.includes('uzman yardimci') ||
      norm.includes('mufettis yardimci') ||
      norm.includes('kpss') ||
      norm.includes('zabita') ||
      norm.includes('itfaiye');

    if (item.sourceUrl && item.sourceUrl.includes('/duyurular/') && !hasStrongHiring) {
      return true;
    }

    const hasExplicitJunk =
      norm.includes('ihale') ||
      norm.includes('mal alimi') ||
      norm.includes('hizmet alimi') ||
      norm.includes('yapim isi') ||
      norm.includes('kiralama isi') ||
      norm.includes('satinalma') ||
      /\bdns\b/.test(norm) ||
      /\bsiem\b/.test(norm) ||
      norm.includes('televizyon') ||
      norm.includes('stratejik plan') ||
      norm.includes('tadilat') ||
      norm.includes('onarim') ||
      norm.includes('ekipman') ||
      norm.includes('zeyilname') ||
      norm.includes('proje basvur') ||
      (/\blisans\b/.test(norm) && !norm.includes('mezun') && !norm.includes('onlisans'));

    if (hasExplicitJunk && !hasStrongHiring) {
      return true;
    }
  }
  return false;
}

function safeParseArray(raw: unknown): string[] {
  if (typeof raw !== 'string' || !raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function safeParseVerifiedSources(raw: unknown): VerifiedSourceRef[] {
  if (typeof raw !== 'string' || !raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return mergeVerifiedSources(undefined, parsed.filter(
      (item): item is VerifiedSourceRef =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as VerifiedSourceRef).source === 'string' &&
        typeof (item as VerifiedSourceRef).sourceName === 'string' &&
        typeof (item as VerifiedSourceRef).url === 'string',
    ));
  } catch {
    return [];
  }
}

function serializePositionForCompare(pos: AnnouncementPosition): string {
  return JSON.stringify([
    pos.id,
    pos.title,
    pos.unvan ?? null,
    pos.city,
    pos.district ?? null,
    pos.quota ?? null,
    pos.educationLevel ?? null,
    pos.kpssScoreType ?? null,
    pos.minKpssScore ?? null,
    pos.maxAge ?? null,
    Boolean(pos.militaryRequired),
    pos.qualificationCodes ?? [],
    pos.evaluationMethod ?? null,
    Boolean(pos.isInterviewFree),
    pos.requirementsSummary ?? '',
    pos.criteria ? JSON.stringify(pos.criteria) : null,
  ]);
}

function positionsEqual(existing: AnnouncementPosition[], incoming: AnnouncementPosition[]): boolean {
  if (existing.length !== incoming.length) return false;
  const a = existing.map(serializePositionForCompare).sort();
  const b = incoming.map(serializePositionForCompare).sort();
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function hasEffectiveAnnouncementChange(
  row: Record<string, unknown>,
  incoming: {
    externalId: string;
    source: string;
    sourceName: string;
    sourceUrl: string;
    institution: string;
    title: string;
    category: string;
    city: string;
    status: string;
    publishedAt: string;
    deadlineAt: string;
    quota: number | null;
    summary: string;
    criteriaJson: string;
    employmentType: string;
    noticeType: string;
    examType: string;
    organizationUnit: string | null;
    applyUrl: string | null;
    verifiedSourcesJson: string;
    enrichmentStatus: EnrichmentStatus;
    contentHash: string | null;
    sourceListedOn: string | null;
    isDemoInt: number;
    todayDate: string;
  },
): boolean {
  // Partial mock rows in unit tests lack full columns; write conservatively.
  if (row.source === undefined || row.deadline_at === undefined || row.criteria_json === undefined) {
    return true;
  }

  const prevEnriched = row.enrichment_status === 'enriched';
  const preserveEnriched = prevEnriched && incoming.enrichmentStatus !== 'enriched';
  const prevDeadline = String(row.deadline_at ?? '');
  const preserveDeadline =
    preserveEnriched && (prevDeadline > incoming.deadlineAt || incoming.deadlineAt === incoming.publishedAt);

  const prevCity = String(row.city ?? '');
  const nextCity =
    prevCity !== 'TÜRKİYE GENELİ' && incoming.city === 'TÜRKİYE GENELİ' ? prevCity : incoming.city;
  const nextDeadline = preserveDeadline ? prevDeadline : incoming.deadlineAt;
  const nextStatus = row.cancellation_url ? 'kapali' : preserveDeadline
    ? nextDeadline >= incoming.todayDate
      ? 'acik'
      : 'kapali'
    : incoming.status;
  const prevQuota = row.quota != null ? Number(row.quota) : null;
  const nextQuota = preserveEnriched ? (prevQuota ?? incoming.quota) : (incoming.quota ?? prevQuota);
  const nextSummary = preserveEnriched ? String(row.summary ?? '') : incoming.summary;
  const nextCriteriaJson = preserveEnriched ? String(row.criteria_json ?? '') : incoming.criteriaJson;
  const prevExamType = String(row.exam_type ?? '');
  const nextExamType =
    preserveEnriched && prevExamType !== 'unspecified' ? prevExamType : incoming.examType;
  const prevOrgUnit = row.organization_unit != null ? String(row.organization_unit) : null;
  const nextOrgUnit = preserveEnriched
    ? (prevOrgUnit ?? incoming.organizationUnit)
    : (incoming.organizationUnit ?? prevOrgUnit);
  const prevApplyUrl = row.apply_url != null ? String(row.apply_url) : null;
  const nextApplyUrl = preserveEnriched
    ? (prevApplyUrl ?? incoming.applyUrl)
    : (incoming.applyUrl ?? prevApplyUrl);
  const nextEnrichment = preserveEnriched ? 'enriched' : incoming.enrichmentStatus;
  const prevListedOn = row.source_listed_on != null ? String(row.source_listed_on) : null;
  const nextListedOn = incoming.sourceListedOn ?? prevListedOn;
  const prevContentHash = row.content_hash != null ? String(row.content_hash) : null;
  const prevVerifiedJson =
    row.verified_sources_json != null ? String(row.verified_sources_json) : '[]';
  const prevIsDemoInt = row.is_demo != null ? (Boolean(Number(row.is_demo)) ? 1 : 0) : 0;

  return !(
    String(row.external_id ?? '') === incoming.externalId &&
    String(row.source ?? '') === incoming.source &&
    String(row.source_name ?? '') === incoming.sourceName &&
    String(row.source_url ?? '') === incoming.sourceUrl &&
    String(row.institution ?? '') === incoming.institution &&
    String(row.title ?? '') === incoming.title &&
    String(row.category ?? '') === incoming.category &&
    prevCity === nextCity &&
    String(row.status ?? '') === nextStatus &&
    String(row.published_at ?? '') === (incoming.publishedAt || String(row.published_at ?? '')) &&
    prevDeadline === nextDeadline &&
    prevQuota === nextQuota &&
    String(row.summary ?? '') === nextSummary &&
    String(row.criteria_json ?? '') === nextCriteriaJson &&
    String(row.employment_type ?? '') === incoming.employmentType &&
    String(row.notice_type ?? '') === incoming.noticeType &&
    prevExamType === nextExamType &&
    prevOrgUnit === nextOrgUnit &&
    prevApplyUrl === nextApplyUrl &&
    prevVerifiedJson === incoming.verifiedSourcesJson &&
    String(row.enrichment_status ?? 'pending') === nextEnrichment &&
    prevContentHash === incoming.contentHash &&
    prevListedOn === nextListedOn &&
    prevIsDemoInt === incoming.isDemoInt
  );
}

function safeParseSavedSearchFilters(raw: unknown): SavedSearchFilters {
  if (typeof raw !== 'string' || !raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const record = parsed as Record<string, unknown>;
    const filters: SavedSearchFilters = {};
    for (const key of [
      'q',
      'city',
      'category',
      'source',
      'status',
      'employmentType',
      'examType',
      'noticeType',
      'educationLevel',
      'kpssScoreType',
      'maxKpssScore',
      'driverLicense',
      'department',
    ] as const) {
      if (typeof record[key] === 'string' && record[key]) {
        filters[key] = record[key];
      }
    }
    return filters;
  } catch {
    return {};
  }
}

function safeParseCriteria(raw: unknown): AnnouncementCriteria {
  const fallback: AnnouncementCriteria = {
    educationLevels: [],
    kpssScoreTypes: [],
    minKpssScore: null,
    cities: [],
    militaryRequired: false,
    driverLicenses: [],
    certificates: [],
    qualificationCodes: [],
    summaryLines: [],
  };
  if (typeof raw !== 'string' || !raw) return fallback;
  try {
    const parsed = JSON.parse(raw) as Partial<AnnouncementCriteria>;
    const criteria: AnnouncementCriteria = {
      educationLevels: Array.isArray(parsed.educationLevels) ? parsed.educationLevels : [],
      kpssScoreTypes: Array.isArray(parsed.kpssScoreTypes) ? parsed.kpssScoreTypes : [],
      minKpssScore: typeof parsed.minKpssScore === 'number' ? parsed.minKpssScore : null,
      cities: Array.isArray(parsed.cities) ? parsed.cities : [],
      militaryRequired: Boolean(parsed.militaryRequired),
      driverLicenses: Array.isArray(parsed.driverLicenses) ? parsed.driverLicenses : [],
      certificates: Array.isArray(parsed.certificates) ? parsed.certificates : [],
      qualificationCodes: Array.isArray(parsed.qualificationCodes)
        ? parsed.qualificationCodes
        : [],
      summaryLines: Array.isArray(parsed.summaryLines) ? parsed.summaryLines : [],
    };
    if (parsed.militaryDefermentAccepted === true) criteria.militaryDefermentAccepted = true;
    if (parsed.computerCourseAccepted === true) criteria.computerCourseAccepted = true;
    if (Number.isInteger(parsed.detailParserVersion)) criteria.detailParserVersion = parsed.detailParserVersion;
    if (Array.isArray(parsed.evidence)) {
      criteria.evidence = parsed.evidence.filter((entry) => entry && typeof entry.excerpt === 'string')
        .slice(0, 5).map(({ excerpt, url, page }) => ({
          excerpt: excerpt.slice(0, 320),
          ...(typeof url === 'string' && /^https:\/\//i.test(url) ? { url } : {}),
          ...(Number.isInteger(page) && Number(page) > 0 ? { page } : {}),
        }));
    }
    if (typeof parsed.requirementsReviewed === 'boolean') {
      criteria.requirementsReviewed = parsed.requirementsReviewed;
    }
    if (Array.isArray(parsed.departments)) {
      criteria.departments = parsed.departments.filter(
        (item): item is string => typeof item === 'string' && item.trim().length > 0,
      );
    }
    if (typeof parsed.maxAge === 'number' && Number.isFinite(parsed.maxAge)) {
      criteria.maxAge = parsed.maxAge;
    } else if (parsed.maxAge === null) {
      criteria.maxAge = null;
    }
    if (parsed.gender === 'kadin' || parsed.gender === 'erkek' || parsed.gender === 'hepsi') {
      criteria.gender = parsed.gender;
    } else if (parsed.gender === null) {
      criteria.gender = null;
    }
    if (typeof parsed.extractedTextExcerpt === 'string') {
      criteria.extractedTextExcerpt = parsed.extractedTextExcerpt;
    } else if (parsed.extractedTextExcerpt === null) {
      criteria.extractedTextExcerpt = null;
    }
    return criteria;
  } catch {
    return fallback;
  }
}

function mapUserRow(row: Record<string, unknown>): StoredUser {
  return {
    id: String(row.id),
    email: String(row.email),
    passwordHash: String(row.password_hash),
    fullName: row.full_name != null ? String(row.full_name) : null,
    phone: row.phone != null ? String(row.phone) : null,
    emailVerifiedAt: row.email_verified_at != null ? String(row.email_verified_at) : null,
    acceptedTermsAt: String(row.accepted_terms_at),
    acceptedPrivacyAt: String(row.accepted_privacy_at),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapUpdate(row: Record<string, unknown>): AnnouncementUpdate {
  return {
    id: Number(row.id),
    announcementId: String(row.announcement_id),
    kind: row.kind as AnnouncementUpdate['kind'],
    previousValue: row.previous_value == null ? null : String(row.previous_value),
    currentValue: row.current_value == null ? null : String(row.current_value),
    officialUrl: String(row.official_url),
    createdAt: String(row.created_at),
  };
}

function mapAnnouncementRow(row: Record<string, unknown>, today?: string): Announcement {
  const id = String(row.id);
  const source = String(row.source) as Announcement['source'];
  const institution = String(row.institution);
  const title = String(row.title);
  const summary = String(row.summary);

  const hasEmploymentType = typeof row.employment_type === 'string' && row.employment_type.length > 0;
  const hasNoticeType = typeof row.notice_type === 'string' && row.notice_type.length > 0;
  const hasExamType = typeof row.exam_type === 'string' && row.exam_type.length > 0;
  const fallbackClassification =
    hasEmploymentType && hasNoticeType && hasExamType
      ? null
      : classifyAnnouncement({ source, institution, title, description: summary });

  const item: Announcement = {
    id,
    externalId: String(row.external_id),
    source,
    sourceName: String(row.source_name),
    sourceUrl: String(row.source_url),
    institution,
    title,
    category: String(row.category) as Announcement['category'],
    city: String(row.city),
    status: String(row.status) as Announcement['status'],
    publishedAt: String(row.published_at),
    deadlineAt: String(row.deadline_at),
    quota:
      typeof row.quota === 'number'
        ? row.quota
        : row.quota != null
          ? Number(row.quota)
          : null,
    summary,
    criteria: safeParseCriteria(row.criteria_json),
    employmentType: hasEmploymentType
      ? (String(row.employment_type) as EmploymentType)
      : fallbackClassification?.employmentType ?? 'diger',
    noticeType: hasNoticeType
      ? (String(row.notice_type) as NoticeType)
      : fallbackClassification?.noticeType ?? 'ilan',
    examType: hasExamType
      ? (String(row.exam_type) as ExamType)
      : fallbackClassification?.examType ?? 'unspecified',
    organizationUnit: row.organization_unit != null ? String(row.organization_unit) : null,
    cancellationUrl: typeof row.cancellation_url === 'string' ? row.cancellation_url : undefined,
    applyUrl: row.apply_url != null ? String(row.apply_url) : null,
    verifiedSources: safeParseVerifiedSources(row.verified_sources_json),
    enrichmentStatus:
      typeof row.enrichment_status === 'string' && row.enrichment_status
        ? (String(row.enrichment_status) as EnrichmentStatus)
        : 'pending',
    contentHash: row.content_hash != null ? String(row.content_hash) : null,
    sourceListedOn: row.source_listed_on != null ? String(row.source_listed_on) : null,
    firstIngestedAt: row.created_at != null ? String(row.created_at) : null,
    lastSeenAt: row.last_seen_at != null ? String(row.last_seen_at) : null,
    isDemo: row.is_demo != null ? Boolean(Number(row.is_demo)) : isLegacySeedId(id),
  };
  return withApplicationStatus(item, today);
}

function mapPositionRow(row: Record<string, unknown>): AnnouncementPosition {
  return {
    id: String(row.id),
    announcementId: String(row.announcement_id),
    title: String(row.title),
    unvan: row.unvan != null ? String(row.unvan) : null,
    city: String(row.city),
    district: row.district != null ? String(row.district) : null,
    quota:
      typeof row.quota === 'number'
        ? row.quota
        : row.quota != null
          ? Number(row.quota)
          : null,
    educationLevel:
      row.education_level != null
        ? (String(row.education_level) as AnnouncementPosition['educationLevel'])
        : null,
    kpssScoreType:
      row.kpss_score_type != null
        ? (String(row.kpss_score_type) as AnnouncementPosition['kpssScoreType'])
        : null,
    minKpssScore:
      typeof row.min_kpss_score === 'number'
        ? row.min_kpss_score
        : row.min_kpss_score != null
          ? Number(row.min_kpss_score)
          : null,
    maxAge:
      typeof row.max_age === 'number'
        ? row.max_age
        : row.max_age != null
          ? Number(row.max_age)
          : null,
    militaryRequired: Boolean(Number(row.military_required ?? 0)),
    qualificationCodes: safeParseArray(row.qualification_codes_json),
    evaluationMethod: row.evaluation_method != null ? String(row.evaluation_method) : null,
    isInterviewFree: Boolean(Number(row.is_interview_free ?? 0)),
    requirementsSummary: String(row.requirements_summary ?? ''),
    ...(row.criteria_json ? { criteria: safeParseCriteria(row.criteria_json) } : {}),
  };
}

function mapCheckpointRow(row: Record<string, unknown>): SourceCheckpoint {
  return {
    source: String(row.source),
    etag: row.etag != null ? String(row.etag) : null,
    lastModified: row.last_modified != null ? String(row.last_modified) : null,
    bodyHash: row.body_hash != null ? String(row.body_hash) : null,
    lastCheckedAt: String(row.last_checked_at),
    lastChangedAt: row.last_changed_at != null ? String(row.last_changed_at) : null,
    lastSuccessfulFetchAt: row.last_successful_fetch_at != null ? String(row.last_successful_fetch_at) : null,
    lastSuccessfulRunner: row.last_successful_runner != null ? String(row.last_successful_runner) : null,
    lastTransferMs: typeof row.last_transfer_ms === 'number' ? row.last_transfer_ms : null,
    lastFullFetchGapMs: typeof row.last_full_fetch_gap_ms === 'number' ? row.last_full_fetch_gap_ms : null,
    lastSuccessfulIngestAt: row.last_successful_ingest_at != null ? String(row.last_successful_ingest_at) : null,
    activeCount: Number(row.active_count ?? 0),
    lastError: row.last_error != null ? String(row.last_error) : null,
  };
}

function mapSavedSearchRow(row: Record<string, unknown>): SavedSearchRecord {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    name: String(row.name),
    filters: safeParseSavedSearchFilters(row.filters_json),
    notifyPush: Boolean(Number(row.notify_push ?? 1)),
    notifyEmail: Boolean(Number(row.notify_email ?? 1)),
    createdAt: String(row.created_at),
  };
}

function mapPrefsRow(row: Record<string, unknown>): NotificationPreferences {
  return {
    userId: String(row.user_id),
    emailEnabled: Boolean(Number(row.email_enabled)),
    instantNewAnnouncements: Boolean(Number(row.instant_new_announcements)),
    deadlineRemindersEnabled: Boolean(Number(row.deadline_reminders_enabled)),
    reminderDaysBefore: Number(row.reminder_days_before ?? 3),
    onlyMatchingProfile: Boolean(Number(row.only_matching_profile)),
    updatedAt: String(row.updated_at),
  };
}

function mapPushSubscriptionRow(row: Record<string, unknown>): PushSubscriptionRecord {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    endpoint: String(row.endpoint),
    p256dh: String(row.p256dh),
    auth: String(row.auth),
    userAgent: row.user_agent != null ? String(row.user_agent) : null,
    createdAt: String(row.created_at),
  };
}

export class D1Adapter implements DatabaseAdapter {
  private seededPromise: Promise<void> | null = null;

  constructor(private readonly db: D1DatabaseLike) {}

  private async runBatched(stmts: D1PreparedStatementLike[]): Promise<void> {
    for (let i = 0; i < stmts.length; i += D1_BATCH_CHUNK_SIZE) {
      await this.db.batch(stmts.slice(i, i + D1_BATCH_CHUNK_SIZE));
    }
  }

  private async ensureSeeded(): Promise<void> {
    if (!this.seededPromise) {
      this.seededPromise = (async () => {
        const existing = await this.db.prepare('SELECT 1 FROM announcements LIMIT 1').first();
        if (existing) return;
        const { INITIAL_ANNOUNCEMENTS } = await import('@/modules/announcements/seed');
        const now = new Date().toISOString();
        const stmts = INITIAL_ANNOUNCEMENTS.map((item) => {
          const cls = classifyAnnouncement({
            source: item.source,
            institution: item.institution,
            title: item.title,
            description: item.summary,
          });
          return this.db
            .prepare(
              `INSERT OR IGNORE INTO announcements (
                id, external_id, source, source_name, source_url, institution,
                title, category, city, status, published_at, deadline_at,
                quota, summary, criteria_json, created_at, updated_at,
                employment_type, notice_type, exam_type, enrichment_status, is_demo
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            )
            .bind(
              item.id,
              item.externalId,
              item.source,
              item.sourceName,
              item.sourceUrl,
              item.institution,
              item.title,
              item.category,
              item.city,
              item.status,
              item.publishedAt,
              item.deadlineAt,
              item.quota,
              item.summary,
              JSON.stringify(item.criteria),
              now,
              now,
              item.employmentType ?? cls.employmentType,
              item.noticeType ?? cls.noticeType,
              item.examType ?? cls.examType,
              item.enrichmentStatus ?? 'enriched',
              1,
            );
        });
        if (stmts.length > 0) {
          await this.runBatched(stmts);
        }
      })().catch((err) => {
        this.seededPromise = null;
        throw err;
      });
    }
    await this.seededPromise;
  }

  async createUser(input: CreateUserInput): Promise<StoredUser> {
    const email = input.email.trim().toLowerCase();
    await this.db
      .prepare(
        `INSERT INTO users (
          id, email, password_hash, full_name, phone,
          accepted_terms_at, accepted_privacy_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        input.id,
        email,
        input.passwordHash,
        input.fullName ?? null,
        input.phone ?? null,
        input.acceptedTermsAt,
        input.acceptedPrivacyAt,
        input.now,
        input.now,
      )
      .run();

    return {
      id: input.id,
      email,
      passwordHash: input.passwordHash,
      fullName: input.fullName ?? null,
      phone: input.phone ?? null,
      emailVerifiedAt: null,
      acceptedTermsAt: input.acceptedTermsAt,
      acceptedPrivacyAt: input.acceptedPrivacyAt,
      createdAt: input.now,
      updatedAt: input.now,
    };
  }

  async findUserByEmail(email: string): Promise<StoredUser | null> {
    const row = await this.db
      .prepare('SELECT * FROM users WHERE email = ? LIMIT 1')
      .bind(email.trim().toLowerCase())
      .first<Record<string, unknown>>();
    return row ? mapUserRow(row) : null;
  }

  async findUserById(id: string): Promise<StoredUser | null> {
    const row = await this.db
      .prepare('SELECT * FROM users WHERE id = ? LIMIT 1')
      .bind(id)
      .first<Record<string, unknown>>();
    return row ? mapUserRow(row) : null;
  }

  async updateUserAccount(
    userId: string,
    patch: { fullName?: string | null; phone?: string | null; now: string },
  ): Promise<StoredUser | null> {
    const existing = await this.findUserById(userId);
    if (!existing) return null;

    const fullName = patch.fullName !== undefined ? patch.fullName : existing.fullName;
    const phone = patch.phone !== undefined ? patch.phone : existing.phone;

    await this.db
      .prepare('UPDATE users SET full_name = ?, phone = ?, updated_at = ? WHERE id = ?')
      .bind(fullName, phone, patch.now, userId)
      .run();

    return {
      ...existing,
      fullName,
      phone,
      updatedAt: patch.now,
    };
  }

  async markEmailVerified(userId: string, verifiedAt: string): Promise<StoredUser | null> {
    const existing = await this.findUserById(userId);
    if (!existing) return null;

    await this.db
      .prepare('UPDATE users SET email_verified_at = ?, updated_at = ? WHERE id = ?')
      .bind(verifiedAt, verifiedAt, userId)
      .run();

    return {
      ...existing,
      emailVerifiedAt: verifiedAt,
      updatedAt: verifiedAt,
    };
  }

  async updateUserPassword(
    userId: string,
    passwordHash: string,
    now: string,
  ): Promise<StoredUser | null> {
    const existing = await this.findUserById(userId);
    if (!existing) return null;

    await this.db
      .prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?')
      .bind(passwordHash, now, userId)
      .run();

    return {
      ...existing,
      passwordHash,
      updatedAt: now,
    };
  }

  async deleteUser(userId: string): Promise<boolean> {
    const existing = await this.findUserById(userId);
    if (!existing) return false;

    await this.db.batch([
      this.db.prepare('DELETE FROM saved_searches WHERE user_id = ?').bind(userId),
      this.db.prepare('DELETE FROM push_subscriptions WHERE user_id = ?').bind(userId),
      this.db.prepare('DELETE FROM saved_announcements WHERE user_id = ?').bind(userId),
      this.db.prepare('DELETE FROM reminder_logs WHERE user_id = ?').bind(userId),
      this.db.prepare('DELETE FROM notification_prefs WHERE user_id = ?').bind(userId),
      this.db.prepare('DELETE FROM user_profiles WHERE user_id = ?').bind(userId),
      this.db.prepare('DELETE FROM subscriptions WHERE user_id = ?').bind(userId),
      this.db.prepare('DELETE FROM auth_tokens WHERE user_id = ?').bind(userId),
      this.db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(userId),
      this.db.prepare('DELETE FROM users WHERE id = ?').bind(userId),
    ]);
    return true;
  }

  async createSession(session: Session): Promise<Session> {
    await this.db
      .prepare(
        `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .bind(session.id, session.userId, session.tokenHash, session.expiresAt, session.createdAt)
      .run();
    return { ...session };
  }

  async findSessionByTokenHash(tokenHash: string): Promise<Session | null> {
    const row = await this.db
      .prepare('SELECT * FROM sessions WHERE token_hash = ? LIMIT 1')
      .bind(tokenHash)
      .first<Record<string, unknown>>();
    if (!row) return null;
    return {
      id: String(row.id),
      userId: String(row.user_id),
      tokenHash: String(row.token_hash),
      expiresAt: String(row.expires_at),
      createdAt: String(row.created_at),
    };
  }

  async deleteSessionByTokenHash(tokenHash: string): Promise<void> {
    await this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
  }

  async deleteSessionsByUserId(userId: string): Promise<void> {
    await this.db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(userId).run();
  }

  async createAuthToken(token: AuthToken): Promise<AuthToken> {
    await this.db
      .prepare(
        `INSERT INTO auth_tokens (id, user_id, purpose, token_hash, expires_at, used_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        token.id,
        token.userId,
        token.purpose,
        token.tokenHash,
        token.expiresAt,
        token.usedAt,
        token.createdAt,
      )
      .run();
    return { ...token };
  }

  async findAuthTokenByHash(
    tokenHash: string,
    purpose: AuthTokenPurpose,
  ): Promise<AuthToken | null> {
    const row = await this.db
      .prepare('SELECT * FROM auth_tokens WHERE token_hash = ? AND purpose = ? LIMIT 1')
      .bind(tokenHash, purpose)
      .first<Record<string, unknown>>();
    if (!row) return null;
    return {
      id: String(row.id),
      userId: String(row.user_id),
      purpose: String(row.purpose) as AuthTokenPurpose,
      tokenHash: String(row.token_hash),
      expiresAt: String(row.expires_at),
      usedAt: row.used_at != null ? String(row.used_at) : null,
      createdAt: String(row.created_at),
    };
  }

  async markAuthTokenUsed(id: string, usedAt: string): Promise<void> {
    await this.db
      .prepare('UPDATE auth_tokens SET used_at = ? WHERE id = ?')
      .bind(usedAt, id)
      .run();
  }

  async getProfile(userId: string): Promise<UserProfile | null> {
    const row = await this.db
      .prepare('SELECT * FROM user_profiles WHERE user_id = ? LIMIT 1')
      .bind(userId)
      .first<Record<string, unknown>>();
    if (!row) return null;
    const watchPreferences = JSON.parse(String(row.watch_preferences_json ?? '{}')) as
      Partial<WatchPreferences>;
    return {
      userId: String(row.user_id),
      educationLevel: (row.education_level as EducationLevel | null) ?? null,
      departmentId: row.department_id != null ? String(row.department_id) : null,
      kpssScoreType: (row.kpss_score_type as KpssScoreType | null) ?? null,
      kpssScore:
        typeof row.kpss_score === 'number'
          ? row.kpss_score
          : row.kpss_score != null
            ? Number(row.kpss_score)
            : null,
      residenceCity: row.residence_city != null ? String(row.residence_city) : null,
      militaryStatus: (row.military_status as MilitaryStatus | null) ?? null,
      driverLicenses: safeParseArray(row.driver_licenses_json),
      certificates: safeParseArray(row.certificates_json),
      qualificationCodes: safeParseArray(row.qualification_codes_json),
      ...(watchPreferences?.titles && watchPreferences.cities &&
        watchPreferences.regions && watchPreferences.institutions
        ? { watchPreferences: watchPreferences as WatchPreferences }
        : {}),
      updatedAt: String(row.updated_at),
    };
  }

  async upsertProfile(profile: UserProfile): Promise<UserProfile> {
    await this.db
      .prepare(
        `INSERT INTO user_profiles (
          user_id, education_level, department_id, kpss_score_type, kpss_score,
          residence_city, military_status, driver_licenses_json, certificates_json,
          qualification_codes_json, updated_at, watch_preferences_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET
          education_level = excluded.education_level,
          department_id = excluded.department_id,
          kpss_score_type = excluded.kpss_score_type,
          kpss_score = excluded.kpss_score,
          residence_city = excluded.residence_city,
          military_status = excluded.military_status,
          driver_licenses_json = excluded.driver_licenses_json,
          certificates_json = excluded.certificates_json,
          qualification_codes_json = excluded.qualification_codes_json,
          watch_preferences_json = excluded.watch_preferences_json,
          updated_at = excluded.updated_at`,
      )
      .bind(
        profile.userId,
        profile.educationLevel,
        profile.departmentId,
        profile.kpssScoreType,
        profile.kpssScore,
        profile.residenceCity,
        profile.militaryStatus,
        JSON.stringify(profile.driverLicenses),
        JSON.stringify(profile.certificates),
        JSON.stringify(profile.qualificationCodes),
        profile.updatedAt,
        JSON.stringify(profile.watchPreferences ?? {}),
      )
      .run();
    return { ...profile };
  }

  async listAnnouncements(filter?: ListAnnouncementsFilter): Promise<Announcement[]> {
    await this.ensureSeeded();
    const conditions: string[] = [];
    const bindings: string[] = [];
    if (filter?.forAlerts) {
      conditions.push(
        `status = 'acik' AND is_demo = 0 AND notice_type = 'ilan'
         AND enrichment_status = 'enriched' AND json_extract(criteria_json, '$.requirementsReviewed') = 1`,
      );
    } else if (filter?.status === 'acik' || filter?.status === 'yaklasan') {
      conditions.push(`status = 'acik'`);
    }
    if (filter?.relatedListings) {
      const { deadlines, sourceUrls } = filter.relatedListings;
      const placeholders = (values: string[]) => values.map(() => '?').join(',');
      conditions.push(`(deadline_at IN (${placeholders(deadlines)}) OR source_url IN (${placeholders(sourceUrls)}) OR EXISTS (
        SELECT 1 FROM json_each(verified_sources_json) WHERE json_extract(value, '$.url') IN (${placeholders(sourceUrls)})
      ))`);
      bindings.push(...deadlines, ...sourceUrls, ...sourceUrls);
    }
    conditions.push(`NOT EXISTS (
      SELECT 1 FROM verified_announcement_aliases alias
      JOIN announcements canonical ON canonical.id = alias.canonical_id
      WHERE alias.alias_id = announcements.id
    )`);
    const filteredSql = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const statement = this.db.prepare(`SELECT * FROM announcements ${filteredSql} ORDER BY published_at DESC`);
    const res = await (bindings.length ? statement.bind(...bindings) : statement).all<Record<string, unknown>>();
    const today = getIstanbulDay();
    const all = (res.results ?? []).map((row) => mapAnnouncementRow(row, today));
    const hasLive = all.some((item) => !isDemoAnnouncement(item));
    const shouldExcludeDemo =
      filter?.excludeDemo === true || (filter?.excludeDemo !== false && hasLive);

    const candidates = shouldExcludeDemo
      ? all.filter((item) => !isDemoAnnouncement(item))
      : all;

    const filtered = filterAnnouncements(candidates, filter);
    if (filtered.length === 0) return [];

    if (filter?.includePositions === false) {
      const countsRes = await this.db
        .prepare(
          'SELECT announcement_id, COUNT(*) AS cnt FROM announcement_positions GROUP BY announcement_id',
        )
        .all<{ announcement_id: unknown; cnt: unknown }>();
      const counts = new Map<string, number>();
      for (const row of countsRes.results ?? []) {
        counts.set(String(row.announcement_id), Number(row.cnt ?? 0));
      }
      return filtered.map((item) => ({
        ...item,
        positions: undefined,
        positionsCount: counts.get(item.id) ?? 0,
      }));
    }

    const positionsMap = await this.listPositionsForAnnouncements(
      filtered.map((item) => item.id),
    );
    return filtered.map((item) => {
      const positions = positionsMap[item.id] ?? [];
      return {
        ...item,
        positions,
        positionsCount: positions.length,
      };
    });
  }

  async listEnrichedAnnouncementIds(): Promise<string[]> {
    await this.ensureSeeded();
    const [annRes, unreviewedRes] = await Promise.all([
      this.db
        .prepare(
          `SELECT id, source, status, notice_type, published_at, deadline_at,
             enrichment_status, is_demo,
             json_extract(criteria_json, '$.requirementsReviewed') AS req_reviewed,
             json_extract(criteria_json, '$.detailParserVersion') AS parser_version
           FROM announcements`,
        )
        .all<Record<string, unknown>>(),
      this.db
        .prepare(
          `SELECT DISTINCT announcement_id FROM announcement_positions
           WHERE json_extract(criteria_json, '$.requirementsReviewed') IS NULL`,
        )
        .all<{ announcement_id: unknown }>(),
    ]);

    const unreviewedKkPositions = new Set<string>();
    for (const row of unreviewedRes.results ?? []) {
      if (row.announcement_id != null) {
        unreviewedKkPositions.add(String(row.announcement_id));
      }
    }

    const today = getIstanbulDay();
    const ids: string[] = [];
    for (const row of annRes.results ?? []) {
      const id = String(row.id);
      const isDemo = row.is_demo != null ? Boolean(Number(row.is_demo)) : isLegacySeedId(id);
      if (isDemoAnnouncement({ id, isDemo })) continue;

      const source = String(row.source) as Announcement['source'];
      const effectiveStatus = getApplicationStatus(
        {
          id,
          source,
          noticeType: (row.notice_type ? String(row.notice_type) : 'ilan') as NoticeType,
          status: String(row.status) as Announcement['status'],
          publishedAt: String(row.published_at),
          deadlineAt: String(row.deadline_at),
        },
        today,
      );

      const isEnriched = String(row.enrichment_status ?? '') === 'enriched';
      const hasReviewed = row.req_reviewed === 1 ||
        (row.req_reviewed === 0 && Number(row.parser_version) >= DETAIL_PARSER_VERSION);
      const positionsReviewed =
        source !== 'kariyer_kapisi' || !unreviewedKkPositions.has(id);

      if (effectiveStatus === 'kapali' || (isEnriched && hasReviewed && positionsReviewed)) {
        ids.push(id);
      }
    }
    return ids;
  }

  async listAnnouncementStatuses(ids?: string[]): Promise<AnnouncementStatusRow[]> {
    await this.ensureSeeded();
    const statement = this.db.prepare(`SELECT
      id, source, status, notice_type, published_at, deadline_at, source_listed_on, created_at, is_demo,
      CASE WHEN NULLIF(notice_type, '') IS NULL THEN institution END AS institution,
      CASE WHEN NULLIF(notice_type, '') IS NULL THEN title END AS title,
      CASE WHEN NULLIF(notice_type, '') IS NULL THEN summary END AS summary
      FROM announcements
      WHERE ${ids ? 'id IN (SELECT value FROM json_each(?)) AND is_demo = 0 AND' : ''} NOT EXISTS (
        SELECT 1 FROM verified_announcement_aliases alias JOIN announcements canonical ON canonical.id = alias.canonical_id
        WHERE alias.alias_id = announcements.id
      )`);
    const { results: rows = [] } = await (ids ? statement.bind(JSON.stringify(ids)) : statement)
      .all<Record<string, unknown>>();
    const live = rows.filter((row) => !isDemoAnnouncement({ id: String(row.id), isDemo: Boolean(Number(row.is_demo)) }));
    const today = getIstanbulDay();
    return (live.length > 0 ? live : rows).map((row) => {
      const id = String(row.id);
      const source = String(row.source) as Announcement['source'];
      const noticeType = row.notice_type ? String(row.notice_type) as NoticeType : classifyAnnouncement({
        source, institution: String(row.institution), title: String(row.title), description: String(row.summary),
      }).noticeType;
      return {
        id,
        source,
        status: getApplicationStatus({
          id, source, noticeType,
          status: String(row.status) as Announcement['status'],
          publishedAt: String(row.published_at), deadlineAt: String(row.deadline_at),
        }, today),
        sourceListedOn: row.source_listed_on == null ? null : String(row.source_listed_on),
        firstIngestedAt: row.created_at == null ? null : String(row.created_at),
      };
    });
  }

  async getAnnouncementById(id: string): Promise<Announcement | null> {
    await this.ensureSeeded();
    const canonicalId = verifiedCanonicalId(id);
    if (canonicalId !== id) {
      const canonical = await this.getAnnouncementById(canonicalId);
      if (canonical) return canonical;
    }
    const row = await this.db
      .prepare('SELECT * FROM announcements WHERE id = ? LIMIT 1')
      .bind(id)
      .first<Record<string, unknown>>();
    if (!row) return null;
    const item = mapAnnouncementRow(row);
    const positions = await this.listAnnouncementPositions(item.id);
    return {
      ...item,
      positions,
      positionsCount: positions.length,
    };
  }

  async upsertAnnouncements(
    items: Announcement[],
    options?: { persistPositions?: boolean },
  ): Promise<UpsertAnnouncementsResult> {
    await this.ensureSeeded();
    if (items.length === 0) {
      const countRow = await this.db
        .prepare('SELECT COUNT(*) as total FROM announcements')
        .first<{ total: number }>();
      return { inserted: 0, updated: 0, total: countRow ? Number(countRow.total) : 0 };
    }

    const byId = new Map<string, { id: string; row: Record<string, unknown> }>();
    const byExt = new Map<string, { id: string; row: Record<string, unknown> }>();
    const UPSERT_LOOKUP_CHUNK = 40;
    for (let i = 0; i < items.length; i += UPSERT_LOOKUP_CHUNK) {
      const slice = items.slice(i, i + UPSERT_LOOKUP_CHUNK);
      const ids = Array.from(new Set(slice.map((item) => item.id).filter(Boolean)));
      const extIds = Array.from(new Set(slice.map((item) => item.externalId).filter(Boolean)));
      if (ids.length === 0 && extIds.length === 0) continue;

      const clauses: string[] = [];
      const params: string[] = [];
      if (ids.length > 0) {
        clauses.push(`id IN (${ids.map(() => '?').join(', ')})`);
        params.push(...ids);
      }
      if (extIds.length > 0) {
        clauses.push(`external_id IN (${extIds.map(() => '?').join(', ')})`);
        params.push(...extIds);
      }

      const existingRowsRes = await this.db
        .prepare(
          `SELECT id, external_id, source, source_name, source_url, institution,
            title, category, city, status, published_at, deadline_at,
            quota, summary, criteria_json, employment_type, notice_type, exam_type,
            organization_unit, apply_url, verified_sources_json, enrichment_status,
            content_hash, source_listed_on, is_demo, cancellation_url, last_seen_at, position_requirements_snapshot
          FROM announcements WHERE ${clauses.join(' OR ')}`,
        )
        .bind(...params)
        .all<Record<string, unknown>>();
      for (const row of existingRowsRes.results ?? []) {
        const entry = {
          id: String(row.id),
          row,
        };
        byId.set(entry.id, entry);
        if (row.external_id != null) {
          byExt.set(String(row.external_id), entry);
        }
      }
    }

    const existingPositionsMap = options?.persistPositions
      ? await this.listPositionsForAnnouncements(
          items
            .filter((item) => item.positions)
            .map((item) => (byId.get(item.id) ?? byExt.get(item.externalId))?.id ?? item.id),
        )
      : {};

    let inserted = 0;
    let updated = 0;
    const now = new Date().toISOString();
    const todayDate = getIstanbulDay(new Date(now));
    const stmts: D1PreparedStatementLike[] = [];

    for (const item of items) {
      const existing = byId.get(item.id) ?? byExt.get(item.externalId);
      const targetId = existing ? existing.id : item.id;
      const incomingSeenAt = item.lastSeenAt ?? null;
      const existingSeenAt = existing?.row.last_seen_at;
      if (incomingSeenAt && typeof existingSeenAt === 'string' && incomingSeenAt < existingSeenAt) continue;
      if (existing) {
        updated += 1;
      } else {
        inserted += 1;
      }

      let { employmentType, noticeType, examType } = item;
      if (employmentType == null || noticeType == null || examType == null) {
        const classification = classifyAnnouncement({
          source: item.source, institution: item.institution, title: item.title, description: item.summary,
        });
        employmentType ??= classification.employmentType;
        noticeType ??= classification.noticeType;
        examType ??= classification.examType;
      }

      const incomingEnrichment: EnrichmentStatus = item.enrichmentStatus ?? 'pending';
      const existingVerifiedSources = existing
        ? safeParseVerifiedSources(existing.row.verified_sources_json)
        : undefined;
      const mergedSources = mergeVerifiedSources(existingVerifiedSources, item.verifiedSources);
      const verifiedSourcesJson = JSON.stringify(mergedSources);
      const isDemoInt = isDemoAnnouncement(item) ? 1 : 0;
      const incomingStatus = item.status === 'yaklasan' ? 'acik' : item.status;
      const criteriaJson = JSON.stringify(item.criteria);
      const organizationUnit = item.organizationUnit ?? null;
      const applyUrl = item.applyUrl ?? null;
      const contentHash = item.contentHash ?? null;
      const sourceListedOn = item.sourceListedOn ?? null;

      const needsAnnouncementWrite =
        !existing ||
        hasEffectiveAnnouncementChange(existing.row, {
          externalId: item.externalId,
          source: item.source,
          sourceName: item.sourceName,
          sourceUrl: item.sourceUrl,
          institution: item.institution,
          title: item.title,
          category: item.category,
          city: item.city,
          status: incomingStatus,
          publishedAt: item.publishedAt,
          deadlineAt: item.deadlineAt,
          quota: item.quota,
          summary: item.summary,
          criteriaJson,
          employmentType,
          noticeType,
          examType,
          organizationUnit,
          applyUrl,
          verifiedSourcesJson,
          enrichmentStatus: incomingEnrichment,
          contentHash,
          sourceListedOn,
          isDemoInt,
          todayDate,
        });

      const needsPositionsWrite = Boolean(
        options?.persistPositions &&
          item.positions &&
          (!existing || !positionsEqual(existingPositionsMap[targetId] ?? [], item.positions)),
      );

      if (!needsAnnouncementWrite && !needsPositionsWrite) {
        if (incomingSeenAt && incomingSeenAt > String(existingSeenAt ?? '')) {
          stmts.push(this.db.prepare(
            "UPDATE announcements SET last_seen_at = ? WHERE id = ? AND COALESCE(last_seen_at, '') < ?",
          ).bind(incomingSeenAt, targetId, incomingSeenAt));
        }
        continue;
      }
      const positionSnapshot = needsPositionsWrite && item.positions
        ? reviewedPositionRequirements(item.positions) : null;

      const parentStmt = needsAnnouncementWrite || needsPositionsWrite
        ? this.db
            .prepare(
              `INSERT INTO announcements (
                id, external_id, source, source_name, source_url, institution,
                title, category, city, status, published_at, deadline_at,
                quota, summary, criteria_json, created_at, updated_at,
                employment_type, notice_type, exam_type, organization_unit,
                apply_url, verified_sources_json, enrichment_status,
                content_hash, last_seen_at, is_demo, source_listed_on, position_requirements_snapshot
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET
                source = excluded.source,
                source_name = excluded.source_name,
                source_url = excluded.source_url,
                institution = excluded.institution,
                title = excluded.title,
                category = excluded.category,
                city = CASE
                  WHEN announcements.city != 'TÜRKİYE GENELİ' AND excluded.city = 'TÜRKİYE GENELİ'
                  THEN announcements.city
                  ELSE excluded.city
                END,
                status = CASE
                  WHEN announcements.cancellation_url IS NOT NULL THEN 'kapali'
                  WHEN announcements.enrichment_status = 'enriched'
                    AND excluded.enrichment_status != 'enriched'
                    AND (announcements.deadline_at > excluded.deadline_at OR excluded.deadline_at = excluded.published_at)
                  THEN CASE
                    WHEN announcements.deadline_at >= ? THEN 'acik'
                    ELSE 'kapali'
                  END
                  ELSE excluded.status
                END,
                published_at = COALESCE(NULLIF(excluded.published_at, ''), announcements.published_at),
                deadline_at = CASE
                  WHEN announcements.enrichment_status = 'enriched'
                    AND excluded.enrichment_status != 'enriched'
                    AND (announcements.deadline_at > excluded.deadline_at OR excluded.deadline_at = excluded.published_at)
                  THEN announcements.deadline_at
                  ELSE excluded.deadline_at
                END,
                quota = CASE
                  WHEN announcements.enrichment_status = 'enriched' AND excluded.enrichment_status != 'enriched'
                  THEN COALESCE(announcements.quota, excluded.quota)
                  ELSE COALESCE(excluded.quota, announcements.quota)
                END,
                summary = CASE
                  WHEN announcements.enrichment_status = 'enriched' AND excluded.enrichment_status != 'enriched'
                  THEN announcements.summary
                  ELSE excluded.summary
                END,
                criteria_json = CASE
                  WHEN announcements.enrichment_status = 'enriched' AND excluded.enrichment_status != 'enriched'
                  THEN announcements.criteria_json
                  ELSE excluded.criteria_json
                END,
                updated_at = excluded.updated_at,
                employment_type = excluded.employment_type,
                notice_type = excluded.notice_type,
                exam_type = CASE
                  WHEN announcements.enrichment_status = 'enriched'
                    AND excluded.enrichment_status != 'enriched'
                    AND announcements.exam_type != 'unspecified'
                  THEN announcements.exam_type
                  ELSE excluded.exam_type
                END,
                organization_unit = CASE
                  WHEN announcements.enrichment_status = 'enriched' AND excluded.enrichment_status != 'enriched'
                  THEN COALESCE(announcements.organization_unit, excluded.organization_unit)
                  ELSE COALESCE(excluded.organization_unit, announcements.organization_unit)
                END,
                apply_url = CASE
                  WHEN announcements.enrichment_status = 'enriched' AND excluded.enrichment_status != 'enriched'
                  THEN COALESCE(announcements.apply_url, excluded.apply_url)
                  ELSE COALESCE(excluded.apply_url, announcements.apply_url)
                END,
                verified_sources_json = excluded.verified_sources_json,
                enrichment_status = CASE
                  WHEN announcements.enrichment_status = 'enriched' AND excluded.enrichment_status != 'enriched'
                  THEN 'enriched'
                  ELSE excluded.enrichment_status
                END,
                content_hash = excluded.content_hash,
                last_seen_at = COALESCE(excluded.last_seen_at, announcements.last_seen_at),
                source_listed_on = COALESCE(excluded.source_listed_on, announcements.source_listed_on),
                is_demo = excluded.is_demo,
                position_requirements_snapshot = COALESCE(excluded.position_requirements_snapshot, announcements.position_requirements_snapshot)
              WHERE excluded.last_seen_at IS NULL OR announcements.last_seen_at IS NULL
                OR excluded.last_seen_at >= announcements.last_seen_at`,
            )
            .bind(
              targetId,
              item.externalId,
              item.source,
              item.sourceName,
              item.sourceUrl,
              item.institution,
              item.title,
              item.category,
              item.city,
              incomingStatus,
              item.publishedAt,
              item.deadlineAt,
              item.quota,
              item.summary,
              criteriaJson,
              now,
              now,
              employmentType,
              noticeType,
              examType,
              organizationUnit,
              applyUrl,
              verifiedSourcesJson,
              incomingEnrichment,
              contentHash,
              incomingSeenAt,
              isDemoInt,
              sourceListedOn,
              positionSnapshot,
              todayDate,
            )
        : null;

      if (needsPositionsWrite && item.positions) {
        await this.runBatched(stmts.splice(0));
        const posStmts = this.positionStatements(targetId, item.positions, incomingSeenAt);
        const initialize = existing && existing.row.position_requirements_snapshot == null
          ? [this.db.prepare(
            'UPDATE announcements SET position_requirements_snapshot = ? WHERE id = ? AND position_requirements_snapshot IS NULL',
          ).bind(reviewedPositionRequirements(existingPositionsMap[targetId] ?? []), targetId)] : [];
        await this.db.batch([...initialize, ...(parentStmt ? [parentStmt] : []), ...posStmts]);
      } else if (parentStmt) {
        stmts.push(parentStmt);
      }
    }

    await this.runBatched(stmts);

    const countRow = await this.db
      .prepare('SELECT COUNT(*) as total FROM announcements')
      .first<{ total: number }>();

    return {
      inserted,
      updated,
      total: countRow ? Number(countRow.total) : 0,
    };
  }

  private positionStatements(
    announcementId: string,
    positions: AnnouncementPosition[],
    observedAt: string | null = null,
  ): D1PreparedStatementLike[] {
    const current = 'EXISTS (SELECT 1 FROM announcements WHERE id = ? AND last_seen_at = ?)';
    const guard = observedAt ? [announcementId, observedAt] : [];
    const deleteStmt = this.db
      .prepare('DELETE FROM announcement_positions WHERE announcement_id = ?' + (observedAt ? ' AND ' + current : ''))
      .bind(announcementId, ...guard);

    const insertStmts = positions.map((pos) =>
      this.db
        .prepare(
          `INSERT INTO announcement_positions (
            id, announcement_id, title, unvan, city, district, quota,
            education_level, kpss_score_type, min_kpss_score, max_age,
            military_required, qualification_codes_json, evaluation_method,
            is_interview_free, requirements_summary, criteria_json
          ) SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?${observedAt ? ' WHERE ' + current : ''}`,
        )
        .bind(
          pos.id,
          announcementId,
          pos.title,
          pos.unvan,
          pos.city,
          pos.district,
          pos.quota,
          pos.educationLevel,
          pos.kpssScoreType,
          pos.minKpssScore,
          pos.maxAge,
          pos.militaryRequired ? 1 : 0,
          JSON.stringify(pos.qualificationCodes ?? []),
          pos.evaluationMethod,
          pos.isInterviewFree ? 1 : 0,
          pos.requirementsSummary ?? '',
          pos.criteria ? JSON.stringify(pos.criteria) : null,
          ...guard,
        ),
    );

    return [deleteStmt, ...insertStmts];
  }

  async replaceAnnouncementPositions(
    announcementId: string,
    positions: AnnouncementPosition[],
  ): Promise<void> {
    await this.db.batch(this.positionStatements(announcementId, positions));
  }

  async listAnnouncementPositions(announcementId: string): Promise<AnnouncementPosition[]> {
    const res = await this.db
      .prepare('SELECT * FROM announcement_positions WHERE announcement_id = ? ORDER BY id ASC')
      .bind(announcementId)
      .all<Record<string, unknown>>();
    return (res.results ?? []).map(mapPositionRow);
  }

  async listPositionsForAnnouncements(
    announcementIds: string[],
  ): Promise<Record<string, AnnouncementPosition[]>> {
    const uniqueIds = Array.from(new Set(announcementIds.filter(Boolean)));
    const result: Record<string, AnnouncementPosition[]> = {};
    if (uniqueIds.length === 0) return result;

    const CHUNK_SIZE = 50;
    const chunks: string[][] = [];
    for (let i = 0; i < uniqueIds.length; i += CHUNK_SIZE) {
      chunks.push(uniqueIds.slice(i, i + CHUNK_SIZE));
    }

    const responses = await Promise.all(
      chunks.map((chunk) => {
        const placeholders = chunk.map(() => '?').join(', ');
        return this.db
          .prepare(
            `SELECT * FROM announcement_positions WHERE announcement_id IN (${placeholders}) ORDER BY id ASC`,
          )
          .bind(...chunk)
          .all<Record<string, unknown>>();
      }),
    );

    for (const res of responses) {
      for (const row of res.results ?? []) {
        const mapped = mapPositionRow(row);
        if (!result[mapped.announcementId]) {
          result[mapped.announcementId] = [];
        }
        result[mapped.announcementId].push(mapped);
      }
    }

    return result;
  }

  async getSourceCheckpoint(source: string): Promise<SourceCheckpoint | null> {
    const row = await this.db
      .prepare('SELECT * FROM source_checkpoints WHERE source = ? LIMIT 1')
      .bind(source)
      .first<Record<string, unknown>>();
    return row ? mapCheckpointRow(row) : null;
  }

  async upsertSourceCheckpoint(cp: SourceCheckpoint): Promise<SourceCheckpoint> {
    const row = await this.db
      .prepare(
        `INSERT INTO source_checkpoints (
          source, etag, last_modified, body_hash,
          last_checked_at, last_changed_at, active_count, last_error,
          last_successful_fetch_at, last_successful_ingest_at, last_successful_runner, last_transfer_ms
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(source) DO UPDATE SET
          etag = CASE WHEN excluded.last_checked_at >= last_checked_at THEN excluded.etag ELSE etag END,
          last_modified = CASE WHEN excluded.last_checked_at >= last_checked_at THEN excluded.last_modified ELSE last_modified END,
          body_hash = CASE WHEN excluded.last_checked_at >= last_checked_at THEN COALESCE(excluded.body_hash, body_hash) ELSE body_hash END,
          last_changed_at = CASE WHEN excluded.last_checked_at >= last_checked_at AND excluded.body_hash IS NOT body_hash THEN COALESCE(excluded.last_changed_at, last_changed_at) ELSE last_changed_at END,
          active_count = CASE WHEN excluded.last_checked_at >= last_checked_at THEN excluded.active_count ELSE active_count END,
          last_error = CASE WHEN excluded.last_checked_at >= last_checked_at THEN excluded.last_error ELSE last_error END,
          last_checked_at = MAX(last_checked_at, excluded.last_checked_at),
          last_full_fetch_gap_ms = CASE
            WHEN excluded.last_successful_runner = last_successful_runner
              AND excluded.last_error IS NULL
              AND excluded.last_successful_fetch_at > last_successful_fetch_at
            THEN CAST(ROUND((julianday(excluded.last_successful_fetch_at) - julianday(last_successful_fetch_at)) * 86400000) AS INTEGER)
            ELSE last_full_fetch_gap_ms END,
          last_successful_runner = CASE
            WHEN excluded.last_error IS NULL AND excluded.last_successful_fetch_at > COALESCE(last_successful_fetch_at, '')
            THEN COALESCE(excluded.last_successful_runner, last_successful_runner) ELSE last_successful_runner END,
          last_transfer_ms = CASE
            WHEN excluded.last_successful_fetch_at > COALESCE(last_successful_fetch_at, '')
            THEN COALESCE(excluded.last_transfer_ms, last_transfer_ms) ELSE last_transfer_ms END,
          last_successful_fetch_at = NULLIF(MAX(COALESCE(last_successful_fetch_at, ''), COALESCE(excluded.last_successful_fetch_at, '')), ''),
          last_successful_ingest_at = CASE
            WHEN excluded.last_successful_fetch_at > COALESCE(last_successful_fetch_at, '')
            THEN excluded.last_successful_ingest_at ELSE last_successful_ingest_at END
        RETURNING *`,
      )
      .bind(
        cp.source,
        cp.etag ?? null,
        cp.lastModified ?? null,
        cp.bodyHash ?? null,
        cp.lastCheckedAt,
        cp.lastChangedAt ?? null,
        cp.activeCount ?? 0,
        cp.lastError ?? null,
        cp.lastError ? null : cp.lastSuccessfulFetchAt ?? null,
        cp.lastError ? null : cp.lastSuccessfulIngestAt ?? null,
        cp.lastError ? null : cp.lastSuccessfulRunner ?? null,
        cp.lastError ? null : cp.lastTransferMs ?? null,
      )
      .first<Record<string, unknown>>();
    if (!row) throw new Error('Kaynak kontrol kaydı yazılamadı.');
    return mapCheckpointRow(row);
  }

  async listSourceCheckpoints(): Promise<SourceCheckpoint[]> {
    const res = await this.db
      .prepare('SELECT * FROM source_checkpoints ORDER BY source ASC')
      .all<Record<string, unknown>>();
    return (res.results ?? []).map(mapCheckpointRow);
  }

  async markExpiredAnnouncements(
    referenceDate = getIstanbulDay(),
  ): Promise<number> {
    const now = new Date().toISOString();
    const res = await this.db
      .prepare(
        `UPDATE announcements SET status = 'kapali', updated_at = ?
         WHERE status = 'acik' AND deadline_at != '' AND deadline_at < ?`,
      )
      .bind(now, referenceDate)
      .run();
    return res.meta?.changes ?? 0;
  }

  async pruneNoisyAndDemoProductionRows(): Promise<PruneRowsResult> {
    const res = await this.db
      .prepare(
        `SELECT id, source, source_url,
          CASE WHEN source IN ('resmi_gazete', 'iskur') THEN title ELSE '' END AS title,
          CASE WHEN source IN ('resmi_gazete', 'iskur') THEN summary ELSE '' END AS summary,
          is_demo
        FROM announcements`,
      )
      .all<Record<string, unknown>>();
    const rows = res.results ?? [];

    let hasLive = false;
    const legacyIds: string[] = [];
    const noisyIds: string[] = [];

    for (const row of rows) {
      const id = String(row.id);
      const isDemo = row.is_demo != null ? Boolean(Number(row.is_demo)) : isLegacySeedId(id);
      if (isLegacySeedId(id) && !isDemo) {
        legacyIds.push(id);
      }
      if (!isLegacySeedId(id) && !isDemo) {
        const candidate = {
          id,
          source: String(row.source) as Announcement['source'],
          sourceUrl: row.source_url != null ? String(row.source_url) : undefined,
          title: String(row.title),
          summary: String(row.summary ?? ''),
          isDemo,
        };
        if (isNoisyNonRecruitmentRow(candidate)) {
          noisyIds.push(id);
        } else {
          hasLive = true;
        }
      }
    }

    if (!hasLive) {
      return { markedDemo: 0, prunedNoisy: 0 };
    }

    const stmts: D1PreparedStatementLike[] = [];
    for (const id of legacyIds) {
      stmts.push(this.db.prepare('UPDATE announcements SET is_demo = 1 WHERE id = ?').bind(id));
    }
    for (const id of noisyIds) {
      stmts.push(this.db.prepare('DELETE FROM announcements WHERE id = ?').bind(id));
    }

    if (stmts.length > 0) {
      await this.runBatched(stmts);
    }

    return {
      markedDemo: legacyIds.length,
      prunedNoisy: noisyIds.length,
    };
  }

  async listTrackedDetailsDue(before: string): Promise<string[]> {
    const result = await this.db.prepare(
      `SELECT a.id FROM announcements a
       WHERE a.status = 'acik' AND a.is_demo = 0 AND a.notice_type = 'ilan'
       AND a.source IN ('sbb', 'kariyer_kapisi', 'iskur')
       AND COALESCE(a.last_detail_review_at, '') < ?
       AND EXISTS (SELECT 1 FROM saved_announcements s WHERE s.announcement_id = a.id)
       ORDER BY a.last_detail_review_at, a.id LIMIT 12`,
    ).bind(before).all<{ id: string }>();
    return (result.results ?? []).map(({ id }) => id);
  }

  async listDetailCandidates(source: Announcement['source'], now: string, limit: number): Promise<Announcement[]> {
    const today = getIstanbulDay(new Date(now));
    const cutoff = new Date(Date.parse(now) - 15 * 60_000).toISOString();
    const reviewBefore = new Date(Date.parse(now) - 6 * 3_600_000).toISOString();
    const noticeAfter = getIstanbulDay(new Date(Date.parse(now) - 30 * 86_400_000));
    const { results = [] } = await this.db.prepare(
      `SELECT a.* FROM announcements a WHERE a.source = ? AND a.is_demo = 0
       AND a.cancellation_url IS NULL AND COALESCE(a.last_detail_attempt_at, '') < ?
       AND ((COALESCE(a.notice_type, 'ilan') = 'ilan' AND a.status IN ('acik', 'yaklasan') AND a.deadline_at >= ?
         AND (a.enrichment_status != 'enriched'
           OR json_extract(a.criteria_json, '$.requirementsReviewed') IS NULL
           OR COALESCE(json_extract(a.criteria_json, '$.detailParserVersion'), 0) < ?
           OR EXISTS (SELECT 1 FROM announcement_positions p WHERE p.announcement_id = a.id
             AND json_extract(p.criteria_json, '$.requirementsReviewed') IS NULL)
           OR (COALESCE(a.last_detail_review_at, '') < ? AND EXISTS
             (SELECT 1 FROM saved_announcements s WHERE s.announcement_id = a.id))))
         OR (a.notice_type IN ('iptal', 'duzeltme', 'sonuc') AND a.enrichment_status != 'enriched'
           AND COALESCE(a.source_listed_on, a.published_at) >= ?))
       ORDER BY a.last_detail_attempt_at, a.published_at DESC, a.id LIMIT ?`,
    ).bind(source, cutoff, today, DETAIL_PARSER_VERSION, reviewBefore, noticeAfter, limit).all<Record<string, unknown>>();
    return results.map((row) => mapAnnouncementRow(row, today));
  }

  async markDetailFailure(ids: string[], attemptedAt: string, reason: 'unavailable' | 'unverified'): Promise<void> {
    const unique = [...new Set(ids)];
    for (let i = 0; i < unique.length; i += 80) {
      const batch = unique.slice(i, i + 80);
      await this.db.prepare(
        `UPDATE announcements SET last_detail_attempt_at = ?, last_detail_error = ?
         WHERE id IN (${batch.map(() => '?').join(',')}) AND COALESCE(last_detail_attempt_at, '') < ?
         AND COALESCE(last_detail_review_at, '') < ?`,
      ).bind(attemptedAt, reason, ...batch, attemptedAt, attemptedAt).run();
    }
  }

  async markDetailsReviewed(ids: string[], now: string): Promise<void> {
    const unique = [...new Set(ids)];
    for (let i = 0; i < unique.length; i += 80) {
      const batch = unique.slice(i, i + 80);
      await this.db.prepare(
        `UPDATE announcements SET last_detail_review_at = ?, last_detail_error = NULL
         WHERE id IN (${batch.map(() => '?').join(',')}) AND COALESCE(last_detail_review_at, '') < ?
         AND COALESCE(last_detail_attempt_at, '') <= ?`,
      ).bind(now, ...batch, now, now).run();
    }
  }

  async listNamedProfiles(userId: string): Promise<NamedCandidateProfile[]> {
    const result = await this.db.prepare(
      'SELECT slot, name, profile_json, alerts_enabled FROM named_candidate_profiles WHERE user_id = ? ORDER BY slot',
    ).bind(userId).all<{ slot: CandidateSlot; name: string; profile_json: string; alerts_enabled: number }>();
    return (result.results ?? []).map((row) => ({
      slot: row.slot, name: row.name, alertsEnabled: row.alerts_enabled === 1,
      profile: JSON.parse(row.profile_json) as UserProfile,
    }));
  }

  async upsertNamedProfile(userId: string, candidate: NamedCandidateProfile): Promise<void> {
    await this.db.prepare(
      `INSERT INTO named_candidate_profiles (user_id, slot, name, profile_json, alerts_enabled)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (user_id, slot) DO UPDATE SET name = excluded.name,
         profile_json = excluded.profile_json, alerts_enabled = excluded.alerts_enabled`,
    ).bind(userId, candidate.slot, candidate.name, JSON.stringify(candidate.profile), Number(candidate.alertsEnabled)).run();
  }

  async deleteNamedProfile(userId: string, slot: CandidateSlot): Promise<boolean> {
    const result = await this.db.prepare(
      'DELETE FROM named_candidate_profiles WHERE user_id = ? AND slot = ?',
    ).bind(userId, slot).run();
    return Boolean(result.meta?.changes);
  }

  async setChecklistItem(userId: string, announcementId: string, item: string, checked: boolean): Promise<boolean> {
    const write = checked
      ? this.db.prepare(
        `INSERT OR IGNORE INTO application_checklist (user_id, announcement_id, item)
         SELECT user_id, announcement_id, ? FROM saved_announcements WHERE user_id = ? AND announcement_id = ?
         AND (SELECT COUNT(*) FROM application_checklist WHERE user_id = ? AND announcement_id = ?) < 30`,
      ).bind(item, userId, announcementId, userId, announcementId)
      : this.db.prepare(
        'DELETE FROM application_checklist WHERE user_id = ? AND announcement_id = ? AND item = ?',
      ).bind(userId, announcementId, item);
    const result = await this.db.batch([write, this.db.prepare(checked
      ? 'SELECT 1 FROM application_checklist WHERE user_id = ? AND announcement_id = ? AND item = ?'
      : 'SELECT 1 FROM saved_announcements WHERE user_id = ? AND announcement_id = ? AND ? IS NOT NULL',
    ).bind(userId, announcementId, item)]);
    return Boolean((result[1] as { results?: unknown[] }).results?.length);
  }

  async listAnnouncementUpdates(announcementId: string): Promise<AnnouncementUpdate[]> {
    const result = await this.db.prepare(
      'SELECT * FROM announcement_updates WHERE announcement_id = ? ORDER BY id DESC LIMIT 20',
    ).bind(announcementId).all<Record<string, unknown>>();
    return (result.results ?? []).map(mapUpdate);
  }

  async recordLinkedNotice(announcementId: string, notice: Announcement, now: string): Promise<void> {
    const kind = notice.noticeType === 'iptal' ? 'cancellation' :
      notice.noticeType === 'duzeltme' ? 'correction' : 'followup';
    const statements = [this.db.prepare(
      `INSERT OR IGNORE INTO announcement_updates (announcement_id, kind, current_value, official_url, notice_id, created_at)
       SELECT id, ?, ?, ?, ?, ? FROM announcements WHERE id = ? AND is_demo = 0 AND notice_type = 'ilan'`,
    ).bind(kind, notice.title, notice.sourceUrl, notice.id, now, announcementId)];
    if (kind === 'cancellation') {
      statements.push(this.db.prepare(
        `UPDATE announcements SET cancellation_url = ?, status = 'kapali'
         WHERE id = ? AND cancellation_url IS NULL
         AND EXISTS (SELECT 1 FROM announcement_updates WHERE announcement_id = ? AND notice_id = ?)`,
      ).bind(notice.sourceUrl, announcementId, announcementId, notice.id));
    }
    await this.db.batch(statements);
  }

  async listPendingUpdatePush(now: string, since: string): Promise<PendingUpdatePush[]> {
    const result = await this.db.prepare(
      `SELECT e.*, a.title, a.source, a.source_url, a.verified_sources_json,
              p.id AS sub_id, p.user_id, p.endpoint, p.p256dh, p.auth, p.user_agent, p.created_at AS sub_created_at
       FROM announcement_updates e
       JOIN announcements a ON a.id = e.announcement_id
       JOIN saved_announcements s ON s.announcement_id = e.announcement_id AND s.created_at <= e.created_at
       JOIN push_subscriptions p ON p.user_id = s.user_id AND p.created_at <= e.created_at
       LEFT JOIN announcement_alert_deliveries d ON d.user_id = s.user_id
         AND d.announcement_id = e.announcement_id AND d.channel = 'push'
         AND d.destination_id = p.id || ':update:' || e.id
       WHERE e.created_at >= ? AND (d.next_attempt_at IS NULL OR (d.sent_at IS NULL AND d.next_attempt_at <= ?))
       ORDER BY e.id LIMIT 30`,
    ).bind(since, now).all<Record<string, unknown>>();
    return (result.results ?? []).map((row) => {
      const update = mapUpdate(row);
      return {
        update, title: String(row.title), officialUrl: resolveOfficialLink({
          source: row.source as Announcement['source'],
          sourceUrl: update.officialUrl,
          verifiedSources: safeParseVerifiedSources(row.verified_sources_json),
        }).href,
        subscription: {
          id: String(row.sub_id), userId: String(row.user_id), endpoint: String(row.endpoint),
          p256dh: String(row.p256dh), auth: String(row.auth),
          userAgent: row.user_agent == null ? null : String(row.user_agent), createdAt: String(row.sub_created_at),
        },
      };
    });
  }

  async listSavedAnnouncementIds(userId: string): Promise<string[]> {
    const res = await this.db
      .prepare(
        'SELECT announcement_id FROM saved_announcements WHERE user_id = ? ORDER BY created_at DESC',
      )
      .bind(userId)
      .all<{ announcement_id: string }>();
    return (res.results ?? []).map((r) => String(r.announcement_id));
  }

  async listSavedAnnouncements(userId: string): Promise<SavedAnnouncementWithItem[]> {
    await this.ensureSeeded();
    const [saved, updates, checklist] = await Promise.all([
      this.db.prepare(
        `SELECT s.created_at as saved_at, s.application_progress, a.*
         FROM saved_announcements s JOIN announcements a ON a.id = s.announcement_id
         WHERE s.user_id = ? ORDER BY s.created_at DESC`,
      ).bind(userId).all<Record<string, unknown>>(),
      this.db.prepare(
        `SELECT * FROM (
           SELECT e.*, ROW_NUMBER() OVER (PARTITION BY e.announcement_id ORDER BY e.id DESC) AS rank
           FROM saved_announcements s JOIN announcement_updates e ON e.announcement_id = s.announcement_id
           WHERE s.user_id = ?
         ) WHERE rank <= 5 ORDER BY id DESC`,
      ).bind(userId).all<Record<string, unknown>>(),
      this.db.prepare(
        'SELECT announcement_id, item FROM application_checklist WHERE user_id = ? ORDER BY item',
      ).bind(userId).all<{ announcement_id: string; item: string }>(),
    ]);
    const savedUpdates = Map.groupBy((updates.results ?? []).map(mapUpdate), (row) => row.announcementId);
    const checkedItems = Map.groupBy(checklist.results ?? [], (row) => row.announcement_id);
    const today = getIstanbulDay();
    return (saved.results ?? []).map((row) => ({
      savedAt: String(row.saved_at),
      applicationProgress: row.application_progress as ApplicationProgress,
      announcement: mapAnnouncementRow(row, today),
      updates: savedUpdates.get(String(row.id)) ?? [],
      checklist: (checkedItems.get(String(row.id)) ?? []).map(({ item }) => item),
    }));
  }

  async saveAnnouncement(
    userId: string,
    announcementId: string,
    now: string,
  ): Promise<SavedAnnouncementRecord> {
    const existing = await this.db
      .prepare(
        'SELECT * FROM saved_announcements WHERE user_id = ? AND announcement_id = ? LIMIT 1',
      )
      .bind(userId, announcementId)
      .first<Record<string, unknown>>();
    if (existing) {
      return {
        id: String(existing.id),
        userId: String(existing.user_id),
        announcementId: String(existing.announcement_id),
        createdAt: String(existing.created_at),
      };
    }
    const id = crypto.randomUUID();
    await this.db
      .prepare(
        'INSERT INTO saved_announcements (id, user_id, announcement_id, created_at) VALUES (?, ?, ?, ?)',
      )
      .bind(id, userId, announcementId, now)
      .run();
    return { id, userId, announcementId, createdAt: now };
  }

  async removeSavedAnnouncement(userId: string, announcementId: string): Promise<boolean> {
    const res = await this.db
      .prepare('DELETE FROM saved_announcements WHERE user_id = ? AND announcement_id = ?')
      .bind(userId, announcementId)
      .run();
    return (res.meta?.changes ?? 0) > 0;
  }

  async updateApplicationProgress(userId: string, announcementId: string, progress: ApplicationProgress): Promise<boolean> {
    const result = await this.db.prepare(
      'UPDATE saved_announcements SET application_progress = ? WHERE user_id = ? AND announcement_id = ?',
    ).bind(progress, userId, announcementId).run();
    return (result.meta?.changes ?? 0) > 0;
  }

  async countSavedAnnouncements(userId: string): Promise<number> {
    const row = await this.db
      .prepare('SELECT COUNT(*) as total FROM saved_announcements WHERE user_id = ?')
      .bind(userId)
      .first<{ total: number }>();
    return row ? Number(row.total) : 0;
  }

  async createSavedSearch(record: SavedSearchRecord): Promise<SavedSearchRecord> {
    await this.db
      .prepare(
        `INSERT INTO saved_searches (
          id, user_id, name, filters_json, notify_push, notify_email, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        record.id,
        record.userId,
        record.name,
        JSON.stringify(record.filters ?? {}),
        record.notifyPush ? 1 : 0,
        record.notifyEmail ? 1 : 0,
        record.createdAt,
      )
      .run();
    return {
      ...record,
      filters: { ...record.filters },
    };
  }

  async listSavedSearches(userId: string): Promise<SavedSearchRecord[]> {
    const res = await this.db
      .prepare('SELECT * FROM saved_searches WHERE user_id = ? ORDER BY created_at DESC')
      .bind(userId)
      .all<Record<string, unknown>>();
    return (res.results ?? []).map(mapSavedSearchRow);
  }

  async deleteSavedSearch(userId: string, id: string): Promise<boolean> {
    const res = await this.db
      .prepare('DELETE FROM saved_searches WHERE user_id = ? AND id = ?')
      .bind(userId, id)
      .run();
    return (res.meta?.changes ?? 0) > 0;
  }

  async getNotificationPrefs(userId: string): Promise<NotificationPreferences | null> {
    const row = await this.db
      .prepare('SELECT * FROM notification_prefs WHERE user_id = ? LIMIT 1')
      .bind(userId)
      .first<Record<string, unknown>>();
    return row ? mapPrefsRow(row) : null;
  }

  async upsertNotificationPrefs(
    prefs: NotificationPreferences,
  ): Promise<NotificationPreferences> {
    await this.db
      .prepare(
        `INSERT INTO notification_prefs (
          user_id, email_enabled, instant_new_announcements,
          deadline_reminders_enabled, reminder_days_before, only_matching_profile, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET
          email_enabled = excluded.email_enabled,
          instant_new_announcements = excluded.instant_new_announcements,
          deadline_reminders_enabled = excluded.deadline_reminders_enabled,
          reminder_days_before = excluded.reminder_days_before,
          only_matching_profile = excluded.only_matching_profile,
          updated_at = excluded.updated_at`,
      )
      .bind(
        prefs.userId,
        prefs.emailEnabled ? 1 : 0,
        prefs.instantNewAnnouncements ? 1 : 0,
        prefs.deadlineRemindersEnabled ? 1 : 0,
        prefs.reminderDaysBefore,
        prefs.onlyMatchingProfile ? 1 : 0,
        prefs.updatedAt,
      )
      .run();
    return { ...prefs };
  }

  async listUsersWithNotificationPrefs(): Promise<
    Array<{ user: StoredUser; prefs: NotificationPreferences }>
  > {
    const res = await this.db
      .prepare(
        `SELECT u.*, np.email_enabled, np.instant_new_announcements,
                np.deadline_reminders_enabled, np.reminder_days_before,
                np.only_matching_profile, np.updated_at as prefs_updated_at
         FROM notification_prefs np
         INNER JOIN users u ON u.id = np.user_id`,
      )
      .all<Record<string, unknown>>();
    return (res.results ?? []).map((row) => ({
      user: mapUserRow(row),
      prefs: mapPrefsRow({ ...row, user_id: row.id, updated_at: row.prefs_updated_at }),
    }));
  }

  async claimAlertDelivery(
    key: AlertDeliveryKey,
    token: string,
    now: string,
    leaseUntil: string,
  ): Promise<boolean> {
    const result = await this.db.prepare(
      `INSERT INTO announcement_alert_deliveries
        (user_id, announcement_id, channel, destination_id, lease_token, next_attempt_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, announcement_id, channel, destination_id) DO UPDATE SET
         lease_token = excluded.lease_token, next_attempt_at = excluded.next_attempt_at
       WHERE announcement_alert_deliveries.sent_at IS NULL
         AND announcement_alert_deliveries.next_attempt_at <= ?`,
    ).bind(key.userId, key.announcementId, key.channel, key.destinationId, token, leaseUntil, now).run();
    return (result.meta?.changes ?? 0) > 0;
  }

  async finishAlertDelivery(
    key: AlertDeliveryKey,
    token: string,
    outcome: { sentAt: string } | { retryAt: string },
  ): Promise<void> {
    await this.db.prepare(
      `UPDATE announcement_alert_deliveries
       SET sent_at = ?, next_attempt_at = ?, lease_token = NULL
       WHERE user_id = ? AND announcement_id = ? AND channel = ? AND destination_id = ?
         AND lease_token = ?`,
    ).bind(
      'sentAt' in outcome ? outcome.sentAt : null,
      'retryAt' in outcome ? outcome.retryAt : outcome.sentAt,
      key.userId, key.announcementId, key.channel, key.destinationId, token,
    ).run();
  }

  async hasReminderLog(
    userId: string,
    announcementId: string,
    reminderType: string,
  ): Promise<boolean> {
    const row = await this.db
      .prepare(
        'SELECT id FROM reminder_logs WHERE user_id = ? AND announcement_id = ? AND reminder_type = ? LIMIT 1',
      )
      .bind(userId, announcementId, reminderType)
      .first<{ id: string }>();
    return Boolean(row);
  }

  async recordReminderLog(log: ReminderLog): Promise<ReminderLog> {
    await this.db
      .prepare(
        `INSERT OR IGNORE INTO reminder_logs (id, user_id, announcement_id, reminder_type, sent_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .bind(log.id, log.userId, log.announcementId, log.reminderType, log.sentAt)
      .run();
    return { ...log };
  }

  async getSubscription(userId: string): Promise<Subscription | null> {
    const row = await this.db
      .prepare('SELECT * FROM subscriptions WHERE user_id = ? LIMIT 1')
      .bind(userId)
      .first<Record<string, unknown>>();
    if (!row) return null;
    return {
      id: String(row.id),
      userId: String(row.user_id),
      plan: String(row.plan) as PlanTier,
      status: String(row.status) as SubscriptionStatus,
      provider: String(row.provider),
      externalSubscriptionId:
        row.external_subscription_id != null ? String(row.external_subscription_id) : null,
      currentPeriodEnd: row.current_period_end != null ? String(row.current_period_end) : null,
      updatedAt: String(row.updated_at),
    };
  }

  async upsertSubscription(subscription: Subscription): Promise<Subscription> {
    const externalId = subscription.externalSubscriptionId ?? null;
    await this.db
      .prepare(
        `INSERT INTO subscriptions (id, user_id, plan, status, provider, external_subscription_id, current_period_end, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET
           plan = excluded.plan,
           status = excluded.status,
           provider = excluded.provider,
           external_subscription_id = excluded.external_subscription_id,
           current_period_end = excluded.current_period_end,
           updated_at = excluded.updated_at`,
      )
      .bind(
        subscription.id,
        subscription.userId,
        subscription.plan,
        subscription.status,
        subscription.provider,
        externalId,
        subscription.currentPeriodEnd,
        subscription.updatedAt,
      )
      .run();
    return { ...subscription, externalSubscriptionId: externalId };
  }

  async recordSyncRun(run: SyncRun): Promise<SyncRun> {
    const insertStmt = this.db
      .prepare(
        `INSERT OR REPLACE INTO sync_runs (
          id, triggered_by, started_at, finished_at, status,
          synced_count, reminders_sent, new_alerts_sent, errors_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        run.id,
        run.triggeredBy,
        run.startedAt,
        run.finishedAt,
        run.status,
        run.syncedCount,
        run.remindersSent,
        run.newAlertsSent,
        run.errorsJson,
      );
    const startedMs = Date.parse(run.startedAt);
    if (Number.isFinite(startedMs)) {
      const cutoff = new Date(startedMs - 30 * 86_400_000).toISOString();
      const pruneStmt = this.db
        .prepare('DELETE FROM sync_runs WHERE started_at < ?')
        .bind(cutoff);
      await this.db.batch([insertStmt, pruneStmt]);
    } else {
      await insertStmt.run();
    }
    return { ...run };
  }

  async listSyncRuns(limit = 10): Promise<SyncRun[]> {
    const safeLimit = Math.max(1, Math.min(100, Math.floor(limit)));
    const res = await this.db
      .prepare('SELECT * FROM sync_runs ORDER BY started_at DESC LIMIT ?')
      .bind(safeLimit)
      .all<Record<string, unknown>>();
    return (res.results ?? []).map((row) => ({
      id: String(row.id),
      triggeredBy: String(row.triggered_by),
      startedAt: String(row.started_at),
      finishedAt: String(row.finished_at),
      status: String(row.status),
      syncedCount: Number(row.synced_count ?? 0),
      remindersSent: Number(row.reminders_sent ?? 0),
      newAlertsSent: Number(row.new_alerts_sent ?? 0),
      errorsJson: String(row.errors_json ?? '[]'),
    }));
  }

  async upsertPushSubscription(sub: PushSubscriptionRecord): Promise<PushSubscriptionRecord> {
    await this.db
      .prepare(
        `INSERT INTO push_subscriptions (
          id, user_id, endpoint, p256dh, auth, user_agent, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(endpoint) DO UPDATE SET
          user_id = excluded.user_id,
          p256dh = excluded.p256dh,
          auth = excluded.auth,
          user_agent = excluded.user_agent,
          created_at = excluded.created_at`,
      )
      .bind(sub.id, sub.userId, sub.endpoint, sub.p256dh, sub.auth, sub.userAgent, sub.createdAt)
      .run();

    const row = await this.db
      .prepare('SELECT * FROM push_subscriptions WHERE endpoint = ? LIMIT 1')
      .bind(sub.endpoint)
      .first<Record<string, unknown>>();
    return row ? mapPushSubscriptionRow(row) : { ...sub };
  }

  async listPushSubscriptionsByUser(userId: string): Promise<PushSubscriptionRecord[]> {
    const res = await this.db
      .prepare('SELECT * FROM push_subscriptions WHERE user_id = ? ORDER BY created_at DESC')
      .bind(userId)
      .all<Record<string, unknown>>();
    return (res.results ?? []).map(mapPushSubscriptionRow);
  }

  async deletePushSubscriptionByEndpoint(userId: string, endpoint: string): Promise<boolean> {
    const res = await this.db
      .prepare('DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?')
      .bind(userId, endpoint)
      .run();
    return (res.meta?.changes ?? 0) > 0;
  }

  async listAllPushSubscriptions(): Promise<PushSubscriptionRecord[]> {
    const res = await this.db
      .prepare('SELECT * FROM push_subscriptions ORDER BY created_at DESC')
      .all<Record<string, unknown>>();
    return (res.results ?? []).map(mapPushSubscriptionRow);
  }
}
