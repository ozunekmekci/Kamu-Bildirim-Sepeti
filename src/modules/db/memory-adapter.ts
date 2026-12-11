import { DETAIL_PARSER_VERSION } from '@/modules/announcements/requirements-review';
import { verifiedCanonicalId } from '@/modules/announcements/verified-aliases';
import { reviewedPositionRequirements } from '@/modules/announcements/position-requirements';
import { resolveOfficialLink } from '@/modules/announcements/official-link';
import { getApplicationStatus, getIstanbulDay, withApplicationStatus } from '@/modules/announcements/application-status';
import { filterAnnouncements } from '@/modules/announcements/filters';
import { INITIAL_ANNOUNCEMENTS } from '@/modules/announcements/seed';
import { classifyAnnouncement } from '@/modules/announcements/taxonomy';
import type {
  Announcement,
  AnnouncementPosition,
  SourceCheckpoint,
} from '@/modules/announcements/types';
import {
  isDemoAnnouncement,
  isLegacySeedId,
  isNoisyNonRecruitmentRow,
  mergeVerifiedSources,
} from './d1-adapter';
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
  ListAnnouncementsFilter,
  NotificationPreferences,
  PruneRowsResult,
  PushSubscriptionRecord,
  AlertDeliveryKey,
  ReminderLog,
  SavedAnnouncementRecord,
  SavedAnnouncementWithItem,
  SavedSearchRecord,
  Session,
  StoredUser,
  Subscription,
  SyncRun,
  UpsertAnnouncementsResult,
  UserProfile,
} from './types';


function hasValidDeadline(item: Announcement): boolean {
  const time = Date.parse(item.deadlineAt);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === item.deadlineAt &&
    item.deadlineAt > item.publishedAt;
}

function criteriaSnapshot(item: Announcement): string {
  const { summaryLines, extractedTextExcerpt, evidence, detailParserVersion, ...criteria } = item.criteria;
  void [summaryLines, extractedTextExcerpt, evidence, detailParserVersion];
  return JSON.stringify(criteria);
}

function clonePosition(pos: AnnouncementPosition): AnnouncementPosition {
  return {
    ...pos,
    criteria: structuredClone(pos.criteria),
    qualificationCodes: [...(pos.qualificationCodes ?? [])],
  };
}

function cloneAnnouncement(item: Announcement): Announcement {
  const cls =
    item.employmentType && item.noticeType && item.examType
      ? null
      : classifyAnnouncement({
          source: item.source,
          institution: item.institution,
          title: item.title,
          description: item.summary,
        });

  return {
    ...item,
    employmentType: item.employmentType ?? cls?.employmentType ?? 'diger',
    noticeType: item.noticeType ?? cls?.noticeType ?? 'ilan',
    examType: item.examType ?? cls?.examType ?? 'unspecified',
    enrichmentStatus: item.enrichmentStatus ?? 'pending',
    isDemo: item.isDemo ?? isLegacySeedId(item.id),
    verifiedSources: mergeVerifiedSources(undefined, item.verifiedSources),
    positions: item.positions ? item.positions.map(clonePosition) : undefined,
    criteria: {
      ...item.criteria,
      educationLevels: [...item.criteria.educationLevels],
      kpssScoreTypes: [...item.criteria.kpssScoreTypes],
      cities: [...item.criteria.cities],
      driverLicenses: [...item.criteria.driverLicenses],
      certificates: [...item.criteria.certificates],
      qualificationCodes: [...item.criteria.qualificationCodes],
      summaryLines: [...item.criteria.summaryLines],
      ...(item.criteria.departments !== undefined
        ? { departments: [...item.criteria.departments] }
        : {}),
    },
  };
}

export class MemoryDbAdapter implements DatabaseAdapter {
  private users = new Map<string, StoredUser>();
  private userIdByEmail = new Map<string, string>();
  private sessions = new Map<string, Session>();
  private authTokens = new Map<string, AuthToken>();
  private detailFailures = new Map<string, { attemptedAt: string; reason: 'unavailable' | 'unverified' }>();
  private detailReviews = new Map<string, string>();
  private namedProfiles = new Map<string, Map<CandidateSlot, NamedCandidateProfile>>();
  private checklist = new Map<string, Set<string>>();
  private updates: AnnouncementUpdate[] = [];
  private linkedNotices = new Set<string>();
  private profiles = new Map<string, UserProfile>();
  private announcements = new Map<string, Announcement>();
  private positionsByAnnouncement = new Map<string, AnnouncementPosition[]>();
  private sourceCheckpoints = new Map<string, SourceCheckpoint>();
  private saved = new Map<string, SavedAnnouncementRecord>();
  private savedSearches = new Map<string, SavedSearchRecord>();
  private notificationPrefs = new Map<string, NotificationPreferences>();
  private alertDeliveries = new Map<string, { token: string | null; due: string; sent: boolean }>();
  private reminderLogs = new Map<string, ReminderLog>();
  private subscriptions = new Map<string, Subscription>();
  private syncRuns = new Map<string, SyncRun>();
  private pushSubscriptions = new Map<string, PushSubscriptionRecord>();

  constructor(seedAnnouncements: Announcement[] = INITIAL_ANNOUNCEMENTS) {
    this.seedInitial(seedAnnouncements);
  }

  private seedInitial(seedAnnouncements: Announcement[]): void {
    for (const item of seedAnnouncements) {
      const cloned = cloneAnnouncement({
        ...item,
        isDemo: item.isDemo ?? isLegacySeedId(item.id),
        enrichmentStatus: item.enrichmentStatus ?? 'enriched',
      });
      this.announcements.set(item.id, cloned);
    }
  }

  reset(seedAnnouncements: Announcement[] = INITIAL_ANNOUNCEMENTS): void {
    this.users.clear();
    this.userIdByEmail.clear();
    this.sessions.clear();
    this.authTokens.clear();
    this.profiles.clear();
    this.announcements.clear();
    this.positionsByAnnouncement.clear();
    this.sourceCheckpoints.clear();
    this.saved.clear();
    this.savedSearches.clear();
    this.alertDeliveries.clear();
    this.notificationPrefs.clear();
    this.reminderLogs.clear();
    this.subscriptions.clear();
    this.syncRuns.clear();
    this.pushSubscriptions.clear();
    this.seedInitial(seedAnnouncements);
  }

  async createUser(input: CreateUserInput): Promise<StoredUser> {
    const normalizedEmail = input.email.trim().toLowerCase();
    if (this.userIdByEmail.has(normalizedEmail)) {
      throw new Error('UNIQUE constraint failed: users.email');
    }
    const user: StoredUser = {
      id: input.id,
      email: normalizedEmail,
      passwordHash: input.passwordHash,
      fullName: input.fullName ?? null,
      phone: input.phone ?? null,
      emailVerifiedAt: null,
      acceptedTermsAt: input.acceptedTermsAt,
      acceptedPrivacyAt: input.acceptedPrivacyAt,
      createdAt: input.now,
      updatedAt: input.now,
    };
    this.users.set(user.id, { ...user });
    this.userIdByEmail.set(normalizedEmail, user.id);
    return { ...user };
  }

  async findUserByEmail(email: string): Promise<StoredUser | null> {
    const id = this.userIdByEmail.get(email.trim().toLowerCase());
    if (!id) return null;
    const found = this.users.get(id);
    return found ? { ...found } : null;
  }

  async findUserById(id: string): Promise<StoredUser | null> {
    const found = this.users.get(id);
    return found ? { ...found } : null;
  }

  async updateUserAccount(
    userId: string,
    patch: { fullName?: string | null; phone?: string | null; now: string },
  ): Promise<StoredUser | null> {
    const existing = this.users.get(userId);
    if (!existing) return null;
    const updated: StoredUser = {
      ...existing,
      fullName: patch.fullName !== undefined ? patch.fullName : existing.fullName,
      phone: patch.phone !== undefined ? patch.phone : existing.phone,
      updatedAt: patch.now,
    };
    this.users.set(userId, updated);
    return { ...updated };
  }

  async markEmailVerified(userId: string, verifiedAt: string): Promise<StoredUser | null> {
    const existing = this.users.get(userId);
    if (!existing) return null;
    const updated: StoredUser = {
      ...existing,
      emailVerifiedAt: verifiedAt,
      updatedAt: verifiedAt,
    };
    this.users.set(userId, updated);
    return { ...updated };
  }

  async updateUserPassword(
    userId: string,
    passwordHash: string,
    now: string,
  ): Promise<StoredUser | null> {
    const existing = this.users.get(userId);
    if (!existing) return null;
    const updated: StoredUser = {
      ...existing,
      passwordHash,
      updatedAt: now,
    };
    this.users.set(userId, updated);
    return { ...updated };
  }

  async deleteUser(userId: string): Promise<boolean> {
    const existing = this.users.get(userId);
    if (!existing) return false;

    this.users.delete(userId);
    this.namedProfiles.delete(userId);
    for (const key of this.checklist.keys()) {
      if (key.startsWith(userId + ':')) this.checklist.delete(key);
    }
    this.userIdByEmail.delete(existing.email);

    for (const [tokenHash, session] of this.sessions.entries()) {
      if (session.userId === userId) {
        this.sessions.delete(tokenHash);
      }
    }

    for (const [tokenId, token] of this.authTokens.entries()) {
      if (token.userId === userId) {
        this.authTokens.delete(tokenId);
      }
    }

    this.profiles.delete(userId);
    for (const key of this.alertDeliveries.keys()) {
      if (key.startsWith(JSON.stringify([userId]).slice(0, -1) + ',')) this.alertDeliveries.delete(key);
    }

    for (const [key, record] of this.saved.entries()) {
      if (record.userId === userId) {
        this.saved.delete(key);
      }
    }

    for (const [searchId, search] of this.savedSearches.entries()) {
      if (search.userId === userId) {
        this.savedSearches.delete(searchId);
      }
    }

    this.notificationPrefs.delete(userId);

    for (const [key, log] of this.reminderLogs.entries()) {
      if (log.userId === userId) {
        this.reminderLogs.delete(key);
      }
    }

    this.subscriptions.delete(userId);

    for (const [endpoint, sub] of this.pushSubscriptions.entries()) {
      if (sub.userId === userId) {
        this.pushSubscriptions.delete(endpoint);
      }
    }

    return true;
  }

  async createSession(session: Session): Promise<Session> {
    const copy = { ...session };
    this.sessions.set(copy.tokenHash, copy);
    return { ...copy };
  }

  async findSessionByTokenHash(tokenHash: string): Promise<Session | null> {
    const found = this.sessions.get(tokenHash);
    return found ? { ...found } : null;
  }

  async deleteSessionByTokenHash(tokenHash: string): Promise<void> {
    this.sessions.delete(tokenHash);
  }

  async deleteSessionsByUserId(userId: string): Promise<void> {
    for (const [tokenHash, session] of this.sessions.entries()) {
      if (session.userId === userId) {
        this.sessions.delete(tokenHash);
      }
    }
  }

  async createAuthToken(token: AuthToken): Promise<AuthToken> {
    const copy = { ...token };
    this.authTokens.set(copy.id, copy);
    return { ...copy };
  }

  async findAuthTokenByHash(
    tokenHash: string,
    purpose: AuthTokenPurpose,
  ): Promise<AuthToken | null> {
    for (const token of this.authTokens.values()) {
      if (token.tokenHash === tokenHash && token.purpose === purpose) {
        return { ...token };
      }
    }
    return null;
  }

  async markAuthTokenUsed(id: string, usedAt: string): Promise<void> {
    const existing = this.authTokens.get(id);
    if (!existing) return;
    this.authTokens.set(id, { ...existing, usedAt });
  }

  async getProfile(userId: string): Promise<UserProfile | null> {
    const found = this.profiles.get(userId);
    if (!found) return null;
    return {
      ...found,
      driverLicenses: [...found.driverLicenses],
      certificates: [...found.certificates],
      qualificationCodes: [...found.qualificationCodes],
      watchPreferences: structuredClone(found.watchPreferences),
    };
  }

  async upsertProfile(profile: UserProfile): Promise<UserProfile> {
    const copy: UserProfile = {
      ...profile,
      driverLicenses: [...profile.driverLicenses],
      certificates: [...profile.certificates],
      qualificationCodes: [...profile.qualificationCodes],
      watchPreferences: structuredClone(profile.watchPreferences),
    };
    this.profiles.set(copy.userId, copy);
    return {
      ...copy,
      driverLicenses: [...copy.driverLicenses],
      certificates: [...copy.certificates],
      qualificationCodes: [...copy.qualificationCodes],
      watchPreferences: structuredClone(copy.watchPreferences),
    };
  }

  async listAnnouncements(filter?: ListAnnouncementsFilter): Promise<Announcement[]> {
    const today = getIstanbulDay();
    const includePositions = filter?.includePositions !== false;
    const related = filter?.relatedListings;
    const all = Array.from(this.announcements.values()).filter((item) => !related ||
      related.deadlines.includes(item.deadlineAt) || related.sourceUrls.includes(item.sourceUrl) ||
      item.verifiedSources?.some((ref) => related.sourceUrls.includes(ref.url))).filter((item) =>
      !filter?.forAlerts || (item.status === 'acik' && !item.isDemo &&
        (item.noticeType ?? 'ilan') === 'ilan' && item.enrichmentStatus === 'enriched' &&
        item.criteria.requirementsReviewed === true)).map((item) => {
      const cloned = withApplicationStatus(cloneAnnouncement(item), today);
      const rawPositions = this.positionsByAnnouncement.get(item.id) ?? [];
      if (!includePositions) {
        return {
          ...cloned,
          positions: undefined,
          positionsCount: rawPositions.length,
        };
      }
      const positions = rawPositions.map(clonePosition);
      return {
        ...cloned,
        positions,
        positionsCount: positions.length,
      };
    });

    const hasLive = all.some((item) => !isDemoAnnouncement(item));
    const shouldExcludeDemo =
      filter?.excludeDemo === true || (filter?.excludeDemo !== false && hasLive);

    const candidates = shouldExcludeDemo
      ? all.filter((item) => !isDemoAnnouncement(item))
      : all;

    return filterAnnouncements(candidates.filter(({ id }) =>
      verifiedCanonicalId(id) === id || !this.announcements.has(verifiedCanonicalId(id))), filter).sort((a, b) =>
      b.publishedAt.localeCompare(a.publishedAt),
    );
  }

  async listEnrichedAnnouncementIds(): Promise<string[]> {
    const today = getIstanbulDay();
    const ids: string[] = [];
    for (const rawItem of this.announcements.values()) {
      if (isDemoAnnouncement(rawItem)) continue;
      const item = withApplicationStatus(cloneAnnouncement(rawItem), today);
      const positions = this.positionsByAnnouncement.get(item.id) ?? [];
      const positionsReviewed =
        item.source !== 'kariyer_kapisi' ||
        positions.every((position) => position.criteria?.requirementsReviewed !== undefined);
      if (
        (item.enrichmentStatus === 'enriched' &&
          (item.criteria.requirementsReviewed === true ||
            (item.criteria.requirementsReviewed === false && (item.criteria.detailParserVersion ?? 0) >= DETAIL_PARSER_VERSION)) &&
          positionsReviewed) ||
        item.status === 'kapali'
      ) {
        ids.push(item.id);
      }
    }
    return ids;
  }

  async listAnnouncementStatuses(ids?: string[]): Promise<AnnouncementStatusRow[]> {
    const today = getIstanbulDay();
    const requested = ids && new Set(ids);
    const all = Array.from(this.announcements.values()).filter(item => !requested || requested.has(item.id));
    const live = all.filter((item) => !isDemoAnnouncement(item));
    return (live.length > 0 ? live : all).map((item) => ({
      id: item.id,
      source: item.source,
      status: getApplicationStatus(item, today),
      sourceListedOn: item.sourceListedOn,
      firstIngestedAt: item.firstIngestedAt,
    }));
  }

  async getAnnouncementById(id: string): Promise<Announcement | null> {
    if (this.announcements.has(verifiedCanonicalId(id))) id = verifiedCanonicalId(id);
    const found = this.announcements.get(id);
    if (!found) return null;
    const cloned = withApplicationStatus(cloneAnnouncement(found));
    const positions = (this.positionsByAnnouncement.get(id) ?? []).map(clonePosition);
    return {
      ...cloned,
      positions,
      positionsCount: positions.length,
    };
  }

  async upsertAnnouncements(
    items: Announcement[],
    options?: { persistPositions?: boolean },
  ): Promise<UpsertAnnouncementsResult> {
    let inserted = 0;
    let updated = 0;
    for (const item of items) {
      const existingById = this.announcements.get(item.id);
      const existingByExt = existingById
        ? existingById
        : Array.from(this.announcements.values()).find(
            (a) => a.externalId === item.externalId,
          );
      if (existingByExt) {
        if (item.lastSeenAt && existingByExt.lastSeenAt && item.lastSeenAt < existingByExt.lastSeenAt) continue;
        const preserveEnriched =
          existingByExt.enrichmentStatus === 'enriched' &&
          (item.enrichmentStatus ?? 'pending') !== 'enriched';
        const cloned = cloneAnnouncement(item);
        cloned.verifiedSources = mergeVerifiedSources(
          existingByExt.verifiedSources,
          cloned.verifiedSources,
        );
        if (existingByExt.city !== 'TÜRKİYE GENELİ' && cloned.city === 'TÜRKİYE GENELİ') {
          cloned.city = existingByExt.city;
        }
        if (preserveEnriched) {
          if (!cloned.publishedAt) cloned.publishedAt = existingByExt.publishedAt;
          cloned.enrichmentStatus = 'enriched';
          if (
            existingByExt.deadlineAt > cloned.deadlineAt ||
            cloned.deadlineAt === cloned.publishedAt
          ) {
            cloned.deadlineAt = existingByExt.deadlineAt;
            const todayIso = getIstanbulDay();
            cloned.status = cloned.deadlineAt >= todayIso ? 'acik' : 'kapali';
          }
          cloned.quota = existingByExt.quota ?? cloned.quota;
          cloned.summary = existingByExt.summary;
          cloned.applyUrl = existingByExt.applyUrl ?? cloned.applyUrl;
          cloned.organizationUnit = existingByExt.organizationUnit ?? cloned.organizationUnit;
          cloned.criteria = existingByExt.criteria;
          if (existingByExt.examType && existingByExt.examType !== 'unspecified') {
            cloned.examType = existingByExt.examType;
          }
        } else {
          cloned.quota = cloned.quota ?? existingByExt.quota;
          cloned.applyUrl = cloned.applyUrl ?? existingByExt.applyUrl;
          cloned.organizationUnit = cloned.organizationUnit ?? existingByExt.organizationUnit;
        }
        this.announcements.set(existingByExt.id, {
          ...cloned,
          status: cloned.status === 'yaklasan' ? 'acik' : cloned.status,
          id: existingByExt.id,
          firstIngestedAt: existingByExt.firstIngestedAt,
          lastSeenAt: cloned.lastSeenAt ?? existingByExt.lastSeenAt,
          sourceListedOn: cloned.sourceListedOn ?? existingByExt.sourceListedOn,
          cancellationUrl: existingByExt.cancellationUrl,
          ...(existingByExt.cancellationUrl ? { status: 'kapali' } : {}),
        });
        const current = this.announcements.get(existingByExt.id)!;
        if (!current.isDemo && current.noticeType === 'ilan' && !current.cancellationUrl && current.source === existingByExt.source) {
          const store = (kind: AnnouncementUpdate['kind'], previousValue: string | null, currentValue: string | null) => {
            this.updates.push({ id: this.updates.length + 1, announcementId: current.id,
              kind, previousValue, currentValue, officialUrl: current.sourceUrl, createdAt: new Date().toISOString() });
          };
          if (['kariyer_kapisi', 'sbb', 'ilan_gov'].includes(current.source) &&
              current.deadlineAt !== existingByExt.deadlineAt &&
              hasValidDeadline(current) && hasValidDeadline(existingByExt)) {
            store('deadline', existingByExt.deadlineAt, current.deadlineAt);
          }
          if (current.sourceUrl === existingByExt.sourceUrl && current.criteria.requirementsReviewed &&
              existingByExt.criteria.requirementsReviewed && criteriaSnapshot(current) !== criteriaSnapshot(existingByExt)) {
            const before = existingByExt.criteria.minKpssScore;
            const after = current.criteria.minKpssScore;
            store('requirements', before == null ? null : String(before), after == null ? null : String(after));
          } else if (current.sourceUrl === existingByExt.sourceUrl && current.criteria.requirementsReviewed &&
                     existingByExt.criteria.requirementsReviewed && options?.persistPositions && item.positions) {
            const before = JSON.parse(reviewedPositionRequirements(this.positionsByAnnouncement.get(current.id) ?? []));
            const after = JSON.parse(reviewedPositionRequirements(item.positions));
            const changed = Object.keys(before).find((id) => after[id]?.title === before[id].title &&
              after[id]?.city === before[id].city && JSON.stringify(before[id]) !== JSON.stringify(after[id]));
            if (changed) {
              store('requirements', before[changed].minKpssScore?.toString() ?? null,
                after[changed].minKpssScore?.toString() ?? null);
            }
          }
        }
        updated += 1;
      } else {
        this.announcements.set(item.id, cloneAnnouncement({
          ...item,
          firstIngestedAt: new Date().toISOString(),
          status: item.status === 'yaklasan' ? 'acik' : item.status,
        }));
        inserted += 1;
      }
      if (options?.persistPositions && item.positions) {
        const announcementId = existingByExt?.id ?? item.id;
        this.positionsByAnnouncement.set(announcementId,
          item.positions.map((pos) => clonePosition({ ...pos, announcementId })));
      }
    }
    return { inserted, updated, total: this.announcements.size };
  }

  async replaceAnnouncementPositions(
    announcementId: string,
    positions: AnnouncementPosition[],
  ): Promise<void> {
    this.positionsByAnnouncement.set(
      announcementId,
      positions.map((pos) => clonePosition({ ...pos, announcementId })),
    );
  }

  async listAnnouncementPositions(announcementId: string): Promise<AnnouncementPosition[]> {
    return (this.positionsByAnnouncement.get(announcementId) ?? []).map(clonePosition);
  }

  async listPositionsForAnnouncements(
    announcementIds: string[],
  ): Promise<Record<string, AnnouncementPosition[]>> {
    const result: Record<string, AnnouncementPosition[]> = {};
    for (const id of announcementIds) {
      const list = this.positionsByAnnouncement.get(id);
      if (list && list.length > 0) {
        result[id] = list.map(clonePosition);
      }
    }
    return result;
  }

  async getSourceCheckpoint(source: string): Promise<SourceCheckpoint | null> {
    const cp = this.sourceCheckpoints.get(source);
    return cp ? { ...cp } : null;
  }

  async upsertSourceCheckpoint(cp: SourceCheckpoint): Promise<SourceCheckpoint> {
    const previous = this.sourceCheckpoints.get(cp.source);
    const latest = previous && previous.lastCheckedAt > cp.lastCheckedAt ? previous : cp;
    const fullSuccess = !cp.lastError && cp.lastSuccessfulFetchAt &&
      cp.lastSuccessfulFetchAt > (previous?.lastSuccessfulFetchAt ?? '');
    const comparable = fullSuccess && cp.lastSuccessfulRunner &&
      cp.lastSuccessfulRunner === previous?.lastSuccessfulRunner &&
      previous.lastSuccessfulFetchAt;
    const copy = {
      ...latest,
      bodyHash: latest.bodyHash ?? previous?.bodyHash ?? null,
      lastChangedAt: latest.bodyHash !== previous?.bodyHash
        ? latest.lastChangedAt ?? previous?.lastChangedAt ?? null : previous?.lastChangedAt ?? null,
      lastSuccessfulRunner: fullSuccess
        ? cp.lastSuccessfulRunner ?? previous?.lastSuccessfulRunner : previous?.lastSuccessfulRunner,
      lastTransferMs: fullSuccess ? cp.lastTransferMs ?? previous?.lastTransferMs : previous?.lastTransferMs,
      lastFullFetchGapMs: comparable
        ? Date.parse(cp.lastSuccessfulFetchAt!) - Date.parse(previous.lastSuccessfulFetchAt!)
        : previous?.lastFullFetchGapMs,
      lastSuccessfulFetchAt: fullSuccess ? cp.lastSuccessfulFetchAt : previous?.lastSuccessfulFetchAt ?? null,
      lastSuccessfulIngestAt: fullSuccess ? cp.lastSuccessfulIngestAt ?? null : previous?.lastSuccessfulIngestAt ?? null,
    };
    this.sourceCheckpoints.set(copy.source, copy);
    return { ...copy };
  }

  async listSourceCheckpoints(): Promise<SourceCheckpoint[]> {
    return Array.from(this.sourceCheckpoints.values())
      .sort((a, b) => a.source.localeCompare(b.source))
      .map((cp) => ({ ...cp }));
  }

  async markExpiredAnnouncements(
    referenceDate = getIstanbulDay(),
  ): Promise<number> {
    let changed = 0;
    for (const [id, item] of this.announcements.entries()) {
      if (item.status === 'acik' && item.deadlineAt && item.deadlineAt < referenceDate) {
        this.announcements.set(id, { ...item, status: 'kapali' });
        changed += 1;
      }
    }
    return changed;
  }

  async pruneNoisyAndDemoProductionRows(): Promise<PruneRowsResult> {
    const items = Array.from(this.announcements.values());
    let hasLive = false;
    const legacyIds: string[] = [];
    const noisyIds: string[] = [];

    for (const item of items) {
      const demo = isDemoAnnouncement(item);
      if (isLegacySeedId(item.id) && item.isDemo !== true) {
        legacyIds.push(item.id);
      }
      if (!isLegacySeedId(item.id) && !demo) {
        if (isNoisyNonRecruitmentRow(item)) {
          noisyIds.push(item.id);
        } else {
          hasLive = true;
        }
      }
    }

    if (!hasLive) {
      return { markedDemo: 0, prunedNoisy: 0 };
    }

    for (const id of legacyIds) {
      const existing = this.announcements.get(id);
      if (existing) {
        this.announcements.set(id, { ...existing, isDemo: true });
      }
    }
    for (const id of noisyIds) {
      this.announcements.delete(id);
      this.positionsByAnnouncement.delete(id);
    }

    return {
      markedDemo: legacyIds.length,
      prunedNoisy: noisyIds.length,
    };
  }

  async listTrackedDetailsDue(before: string): Promise<string[]> {
    const ids = new Set([...this.saved.values()].map((item) => item.announcementId));
    return [...ids].filter((id) => {
      const item = this.announcements.get(id);
      return item && item.status === 'acik' && !item.isDemo && item.noticeType === 'ilan' &&
        ['sbb', 'kariyer_kapisi', 'iskur'].includes(item.source) && (this.detailReviews.get(id) ?? '') < before;
    }).sort((a, b) => (this.detailReviews.get(a) ?? '').localeCompare(this.detailReviews.get(b) ?? '')).slice(0, 12);
  }

  async listDetailCandidates(source: Announcement['source'], now: string, limit: number): Promise<Announcement[]> {
    const today = getIstanbulDay(new Date(now));
    const cutoff = new Date(Date.parse(now) - 15 * 60_000).toISOString();
    const reviewBefore = new Date(Date.parse(now) - 6 * 3_600_000).toISOString();
    const noticeAfter = getIstanbulDay(new Date(Date.parse(now) - 30 * 86_400_000));
    const saved = new Set([...this.saved.values()].map(({ announcementId }) => announcementId));
    return [...this.announcements.values()].filter((item) => {
      if (item.source !== source || item.isDemo || item.cancellationUrl ||
        (this.detailFailures.get(item.id)?.attemptedAt ?? '') >= cutoff) return false;
      if (['iptal', 'duzeltme', 'sonuc'].includes(item.noticeType ?? '')) {
        return item.enrichmentStatus !== 'enriched' && (item.sourceListedOn ?? item.publishedAt) >= noticeAfter;
      }
      return withApplicationStatus(item, today).status !== 'kapali' && item.deadlineAt >= today && (
        item.enrichmentStatus !== 'enriched' || item.criteria.requirementsReviewed === undefined ||
        (item.criteria.detailParserVersion ?? 0) < DETAIL_PARSER_VERSION ||
        (this.positionsByAnnouncement.get(item.id) ?? []).some((pos) => pos.criteria?.requirementsReviewed === undefined) ||
        (saved.has(item.id) && (this.detailReviews.get(item.id) ?? '') < reviewBefore)
      );
    }).sort((a, b) => (this.detailFailures.get(a.id)?.attemptedAt ?? '').localeCompare(this.detailFailures.get(b.id)?.attemptedAt ?? '') ||
      b.publishedAt.localeCompare(a.publishedAt) || a.id.localeCompare(b.id))
      .slice(0, limit).map((item) => withApplicationStatus(cloneAnnouncement(item), today));
  }

  async markDetailFailure(ids: string[], attemptedAt: string, reason: 'unavailable' | 'unverified'): Promise<void> {
    for (const id of ids) {
      if ((this.detailFailures.get(id)?.attemptedAt ?? '') < attemptedAt &&
          (this.detailReviews.get(id) ?? '') < attemptedAt) {
        this.detailFailures.set(id, { attemptedAt, reason });
      }
    }
  }

  async markDetailsReviewed(ids: string[], now: string): Promise<void> {
    for (const id of ids) {
      if ((this.detailReviews.get(id) ?? '') < now &&
          (this.detailFailures.get(id)?.attemptedAt ?? '') <= now) {
        this.detailReviews.set(id, now);
      }
    }
  }

  async listNamedProfiles(userId: string): Promise<NamedCandidateProfile[]> {
    return structuredClone([...(this.namedProfiles.get(userId)?.values() ?? [])]).sort((a, b) => a.slot - b.slot);
  }

  async upsertNamedProfile(userId: string, candidate: NamedCandidateProfile): Promise<void> {
    const profiles = this.namedProfiles.get(userId) ?? new Map();
    profiles.set(candidate.slot, structuredClone(candidate));
    this.namedProfiles.set(userId, profiles);
  }

  async deleteNamedProfile(userId: string, slot: CandidateSlot): Promise<boolean> {
    return this.namedProfiles.get(userId)?.delete(slot) ?? false;
  }

  async setChecklistItem(userId: string, announcementId: string, item: string, checked: boolean): Promise<boolean> {
    const key = `${userId}:${announcementId}`;
    if (!this.saved.has(key)) return false;
    const items = this.checklist.get(key) ?? new Set();
    if (checked && !items.has(item) && items.size >= 30) return false;
    if (checked) items.add(item);
    else items.delete(item);
    this.checklist.set(key, items);
    return true;
  }

  async listAnnouncementUpdates(announcementId: string): Promise<AnnouncementUpdate[]> {
    return this.updates.filter((update) => update.announcementId === announcementId).slice(-20).reverse();
  }

  async recordLinkedNotice(announcementId: string, notice: Announcement, now: string): Promise<void> {
    const parent = this.announcements.get(announcementId);
    const key = JSON.stringify([announcementId, notice.id]);
    if (!parent || parent.isDemo || this.linkedNotices.has(key)) return;
    this.linkedNotices.add(key);
    const kind = notice.noticeType === 'iptal' ? 'cancellation' :
      notice.noticeType === 'duzeltme' ? 'correction' : 'followup';
    this.updates.push({ id: this.updates.length + 1, announcementId, kind, previousValue: null,
      currentValue: notice.title, officialUrl: notice.sourceUrl, createdAt: now });
    if (kind === 'cancellation' && !parent.cancellationUrl) {
      this.announcements.set(announcementId, { ...parent, cancellationUrl: notice.sourceUrl, status: 'kapali' });
    }
  }

  async listPendingUpdatePush(now: string, since: string): Promise<PendingUpdatePush[]> {
    const pending: PendingUpdatePush[] = [];
    for (const update of this.updates) {
      const parent = this.announcements.get(update.announcementId);
      if (!parent || update.createdAt < since) continue;
      for (const subscription of this.pushSubscriptions.values()) {
        const saved = this.saved.get(`${subscription.userId}:${parent.id}`);
        if (!saved || saved.createdAt > update.createdAt || subscription.createdAt > update.createdAt) continue;
        const key = JSON.stringify([subscription.userId, parent.id, 'push', `${subscription.id}:update:${update.id}`]);
        const delivery = this.alertDeliveries.get(key);
        if (delivery && (delivery.sent || delivery.due > now)) continue;
        pending.push({ update, subscription, title: parent.title, officialUrl: resolveOfficialLink({
          source: parent.source, sourceUrl: update.officialUrl, verifiedSources: parent.verifiedSources,
        }).href });
        if (pending.length >= 30) return pending;
      }
    }
    return pending;
  }

  async listSavedAnnouncementIds(userId: string): Promise<string[]> {
    return Array.from(this.saved.values())
      .filter((r) => r.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((r) => r.announcementId);
  }

  async listSavedAnnouncements(userId: string): Promise<SavedAnnouncementWithItem[]> {
    const records = Array.from(this.saved.values())
      .filter((r) => r.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const results: SavedAnnouncementWithItem[] = [];
    for (const record of records) {
      const announcement = this.announcements.get(record.announcementId);
      if (announcement) {
        results.push({
          savedAt: record.createdAt,
          checklist: [...(this.checklist.get(`${record.userId}:${record.announcementId}`) ?? [])].sort(),
          updates: (await this.listAnnouncementUpdates(record.announcementId)).slice(0, 5),
          applicationProgress: record.applicationProgress ?? 'saved',
          announcement: withApplicationStatus(cloneAnnouncement(announcement)),
        });
      }
    }
    return results;
  }

  async saveAnnouncement(
    userId: string,
    announcementId: string,
    now: string,
  ): Promise<SavedAnnouncementRecord> {
    const key = `${userId}:${announcementId}`;
    const existing = this.saved.get(key);
    if (existing) {
      return { ...existing };
    }
    const record: SavedAnnouncementRecord = {
      id: crypto.randomUUID(),
      userId,
      announcementId,
      createdAt: now,
    };
    this.saved.set(key, record);
    return { ...record };
  }

  async removeSavedAnnouncement(userId: string, announcementId: string): Promise<boolean> {
    const key = `${userId}:${announcementId}`;
    this.checklist.delete(key);
    return this.saved.delete(key);
  }

  async updateApplicationProgress(userId: string, announcementId: string, progress: ApplicationProgress): Promise<boolean> {
    const record = this.saved.get(`${userId}:${announcementId}`);
    if (!record) return false;
    record.applicationProgress = progress;
    return true;
  }

  async countSavedAnnouncements(userId: string): Promise<number> {
    let count = 0;
    for (const record of this.saved.values()) {
      if (record.userId === userId) count += 1;
    }
    return count;
  }

  async createSavedSearch(record: SavedSearchRecord): Promise<SavedSearchRecord> {
    const copy: SavedSearchRecord = {
      ...record,
      filters: { ...record.filters },
    };
    this.savedSearches.set(copy.id, copy);
    return {
      ...copy,
      filters: { ...copy.filters },
    };
  }

  async listSavedSearches(userId: string): Promise<SavedSearchRecord[]> {
    return Array.from(this.savedSearches.values())
      .filter((s) => s.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((s) => ({ ...s, filters: { ...s.filters } }));
  }

  async deleteSavedSearch(userId: string, id: string): Promise<boolean> {
    const existing = this.savedSearches.get(id);
    if (!existing || existing.userId !== userId) {
      return false;
    }
    return this.savedSearches.delete(id);
  }

  async getNotificationPrefs(userId: string): Promise<NotificationPreferences | null> {
    const found = this.notificationPrefs.get(userId);
    return found ? { ...found } : null;
  }

  async upsertNotificationPrefs(
    prefs: NotificationPreferences,
  ): Promise<NotificationPreferences> {
    const copy = { ...prefs };
    this.notificationPrefs.set(copy.userId, copy);
    return { ...copy };
  }

  async listUsersWithNotificationPrefs(): Promise<
    Array<{ user: StoredUser; prefs: NotificationPreferences }>
  > {
    const rows: Array<{ user: StoredUser; prefs: NotificationPreferences }> = [];
    for (const prefs of this.notificationPrefs.values()) {
      const user = this.users.get(prefs.userId);
      if (user) {
        rows.push({ user: { ...user }, prefs: { ...prefs } });
      }
    }
    return rows;
  }

  async claimAlertDelivery(
    key: AlertDeliveryKey,
    token: string,
    now: string,
    leaseUntil: string,
  ): Promise<boolean> {
    const id = JSON.stringify([key.userId, key.announcementId, key.channel, key.destinationId]);
    const row = this.alertDeliveries.get(id);
    if (row && (row.sent || row.due > now)) return false;
    this.alertDeliveries.set(id, { token, due: leaseUntil, sent: false });
    return true;
  }

  async finishAlertDelivery(
    key: AlertDeliveryKey,
    token: string,
    outcome: { sentAt: string } | { retryAt: string },
  ): Promise<void> {
    const id = JSON.stringify([key.userId, key.announcementId, key.channel, key.destinationId]);
    const row = this.alertDeliveries.get(id);
    if (row?.token !== token) return;
    this.alertDeliveries.set(id, {
      token: null,
      due: 'retryAt' in outcome ? outcome.retryAt : outcome.sentAt,
      sent: 'sentAt' in outcome,
    });
  }

  async hasReminderLog(
    userId: string,
    announcementId: string,
    reminderType: string,
  ): Promise<boolean> {
    return this.reminderLogs.has(`${userId}:${announcementId}:${reminderType}`);
  }

  async recordReminderLog(log: ReminderLog): Promise<ReminderLog> {
    const key = `${log.userId}:${log.announcementId}:${log.reminderType}`;
    const copy = { ...log };
    this.reminderLogs.set(key, copy);
    return { ...copy };
  }

  async getSubscription(userId: string): Promise<Subscription | null> {
    const found = this.subscriptions.get(userId);
    return found ? { ...found } : null;
  }

  async upsertSubscription(subscription: Subscription): Promise<Subscription> {
    const copy: Subscription = {
      ...subscription,
      externalSubscriptionId: subscription.externalSubscriptionId ?? null,
    };
    this.subscriptions.set(copy.userId, copy);
    return { ...copy };
  }

  async recordSyncRun(run: SyncRun): Promise<SyncRun> {
    const copy = { ...run };
    this.syncRuns.set(copy.id, copy);
    const startedMs = Date.parse(copy.startedAt);
    if (Number.isFinite(startedMs)) {
      const cutoff = new Date(startedMs - 30 * 86_400_000).toISOString();
      for (const [id, existing] of this.syncRuns.entries()) {
        if (existing.startedAt < cutoff) {
          this.syncRuns.delete(id);
        }
      }
    }
    return { ...copy };
  }

  async listSyncRuns(limit = 10): Promise<SyncRun[]> {
    const safeLimit = Math.max(1, Math.min(100, Math.floor(limit)));
    return Array.from(this.syncRuns.values())
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
      .slice(0, safeLimit)
      .map((run) => ({ ...run }));
  }

  async upsertPushSubscription(sub: PushSubscriptionRecord): Promise<PushSubscriptionRecord> {
    const existing = this.pushSubscriptions.get(sub.endpoint);
    const saved: PushSubscriptionRecord = existing
      ? { ...sub, id: existing.id }
      : { ...sub };
    this.pushSubscriptions.set(saved.endpoint, saved);
    return { ...saved };
  }

  async listPushSubscriptionsByUser(userId: string): Promise<PushSubscriptionRecord[]> {
    return Array.from(this.pushSubscriptions.values())
      .filter((sub) => sub.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((sub) => ({ ...sub }));
  }

  async deletePushSubscriptionByEndpoint(userId: string, endpoint: string): Promise<boolean> {
    const existing = this.pushSubscriptions.get(endpoint);
    if (!existing || existing.userId !== userId) {
      return false;
    }
    return this.pushSubscriptions.delete(endpoint);
  }

  async listAllPushSubscriptions(): Promise<PushSubscriptionRecord[]> {
    return Array.from(this.pushSubscriptions.values())
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((sub) => ({ ...sub }));
  }
}
