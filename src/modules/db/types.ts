import type { WatchPreferences } from '@/data/locations';
import type {
  Announcement,
  AnnouncementFilter,
  AnnouncementPosition,
  MilitaryStatus,
  SourceCheckpoint,
} from '@/modules/announcements/types';

export type PlanTier = 'free' | 'premium';
export type SubscriptionStatus = 'active' | 'canceled' | 'trialing';
export type EducationLevel = 'lisans' | 'onlisans' | 'ortaogretim';
export type KpssScoreType = 'P3' | 'P93' | 'P94';

export type AuthTokenPurpose = 'email_verify' | 'password_reset';

export interface User {
  id: string;
  email: string;
  fullName: string | null;
  phone: string | null;
  emailVerifiedAt: string | null;
  acceptedTermsAt: string;
  acceptedPrivacyAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuthToken {
  id: string;
  userId: string;
  purpose: AuthTokenPurpose;
  tokenHash: string;
  expiresAt: string;
  usedAt: string | null;
  createdAt: string;
}

export interface SyncRun {
  id: string;
  triggeredBy: string;
  startedAt: string;
  finishedAt: string;
  status: string;
  syncedCount: number;
  remindersSent: number;
  newAlertsSent: number;
  errorsJson: string;
}

export interface StoredUser extends User {
  passwordHash: string;
}

export interface Session {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: string;
  createdAt: string;
}

export interface UserProfile {
  userId: string;
  educationLevel: EducationLevel | null;
  departmentId: string | null;
  kpssScoreType: KpssScoreType | null;
  kpssScore: number | null;
  residenceCity: string | null;
  militaryStatus: MilitaryStatus | null;
  driverLicenses: string[];
  certificates: string[];
  qualificationCodes: string[];
  watchPreferences?: WatchPreferences;
  updatedAt: string;
}

export type CandidateSlot = 2 | 3;

export interface NamedCandidateProfile {
  slot: CandidateSlot;
  name: string;
  alertsEnabled: boolean;
  profile: UserProfile;
}

export type AnnouncementUpdateKind = 'deadline' | 'requirements' | 'correction' | 'cancellation' | 'followup';

export interface AnnouncementUpdate {
  id: number;
  announcementId: string;
  kind: AnnouncementUpdateKind;
  previousValue: string | null;
  currentValue: string | null;
  officialUrl: string;
  createdAt: string;
}

export interface PendingUpdatePush {
  update: AnnouncementUpdate;
  subscription: PushSubscriptionRecord;
  title: string;
  officialUrl: string;
}

export interface NotificationPreferences {
  userId: string;
  emailEnabled: boolean;
  instantNewAnnouncements: boolean;
  deadlineRemindersEnabled: boolean;
  reminderDaysBefore: number;
  onlyMatchingProfile: boolean;
  updatedAt: string;
}

export interface Subscription {
  id: string;
  userId: string;
  plan: PlanTier;
  status: SubscriptionStatus;
  provider: string;
  externalSubscriptionId?: string | null;
  currentPeriodEnd: string | null;
  updatedAt: string;
}

export interface Entitlements {
  plan: PlanTier;
  maxVisibleAnnouncements: number | null;
  maxSaved: number | null;
  canUseProfileMatch: boolean;
  canInstantAlert: boolean;
}

export interface MatchedPositionResult {
  id: string;
  title: string;
  city: string;
  quota: number | null;
  scoreMargin: number | null;
  eligible: boolean;
  missingReasons: string[];
  matchedReasons?: string[];
  unknownReasons?: string[];
}

export interface MatchEvaluation {
  announcementId: string;
  eligible: boolean;
  matchScore: number;
  matchedReasons: string[];
  missingReasons: string[];
  unknownReasons: string[];
  matchedPositionCount?: number;
  totalPositionCount?: number;
  matchedPositions?: MatchedPositionResult[];
  scoreMargin?: number | null;
}

export type ApplicationProgress = 'saved' | 'preparing' | 'applied';

export interface SavedAnnouncementRecord {
  id: string;
  userId: string;
  announcementId: string;
  createdAt: string;
  applicationProgress?: ApplicationProgress;
}

export interface SavedAnnouncementWithItem {
  savedAt: string;
  applicationProgress?: ApplicationProgress;
  announcement: Announcement;
  checklist?: string[];
  updates?: AnnouncementUpdate[];
}

export interface SavedSearchFilters {
  q?: string;
  city?: string;
  category?: string;
  source?: string;
  status?: string;
  employmentType?: string;
  examType?: string;
  noticeType?: string;
  educationLevel?: string;
  kpssScoreType?: string;
  maxKpssScore?: string;
  driverLicense?: string;
  department?: string;
}

export interface SavedSearchRecord {
  id: string;
  userId: string;
  name: string;
  filters: SavedSearchFilters;
  notifyPush: boolean;
  notifyEmail: boolean;
  createdAt: string;
}

export interface AlertDeliveryKey {
  userId: string;
  announcementId: string;
  channel: 'email' | 'push';
  destinationId: string;
}

export interface ReminderLog {
  id: string;
  userId: string;
  announcementId: string;
  reminderType: string;
  sentAt: string;
}

export interface PushSubscriptionRecord {
  id: string;
  userId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent: string | null;
  createdAt: string;
}

export interface CreateUserInput {
  id: string;
  email: string;
  passwordHash: string;
  fullName?: string | null;
  phone?: string | null;
  acceptedTermsAt: string;
  acceptedPrivacyAt: string;
  now: string;
}

export interface UpsertAnnouncementsResult {
  inserted: number;
  updated: number;
  total: number;
}

export type AnnouncementStatusRow = Pick<Announcement, 'id' | 'source' | 'status' | 'sourceListedOn' | 'firstIngestedAt'>;

export interface ListAnnouncementsFilter extends AnnouncementFilter {
  relatedListings?: { deadlines: string[]; sourceUrls: string[] };
  forAlerts?: boolean;
  excludeDemo?: boolean;
  includePositions?: boolean;
}

export interface PruneRowsResult {
  markedDemo: number;
  prunedNoisy: number;
}

export interface DatabaseAdapter {
  createUser(input: CreateUserInput): Promise<StoredUser>;
  findUserByEmail(email: string): Promise<StoredUser | null>;
  findUserById(id: string): Promise<StoredUser | null>;
  updateUserAccount(
    userId: string,
    patch: { fullName?: string | null; phone?: string | null; now: string },
  ): Promise<StoredUser | null>;
  markEmailVerified(userId: string, verifiedAt: string): Promise<StoredUser | null>;
  updateUserPassword(userId: string, passwordHash: string, now: string): Promise<StoredUser | null>;
  deleteUser(userId: string): Promise<boolean>;

  createSession(session: Session): Promise<Session>;
  findSessionByTokenHash(tokenHash: string): Promise<Session | null>;
  deleteSessionByTokenHash(tokenHash: string): Promise<void>;
  deleteSessionsByUserId(userId: string): Promise<void>;

  createAuthToken(token: AuthToken): Promise<AuthToken>;
  findAuthTokenByHash(tokenHash: string, purpose: AuthTokenPurpose): Promise<AuthToken | null>;
  markAuthTokenUsed(id: string, usedAt: string): Promise<void>;

  getProfile(userId: string): Promise<UserProfile | null>;
  upsertProfile(profile: UserProfile): Promise<UserProfile>;
  listNamedProfiles(userId: string): Promise<NamedCandidateProfile[]>;
  upsertNamedProfile(userId: string, candidate: NamedCandidateProfile): Promise<void>;
  deleteNamedProfile(userId: string, slot: CandidateSlot): Promise<boolean>;

  listAnnouncements(filter?: ListAnnouncementsFilter): Promise<Announcement[]>;
  listEnrichedAnnouncementIds(): Promise<string[]>;
  listTrackedDetailsDue(before: string): Promise<string[]>;
  listDetailCandidates(source: Announcement['source'], now: string, limit: number): Promise<Announcement[]>;
  markDetailFailure(ids: string[], attemptedAt: string, reason: 'unavailable' | 'unverified'): Promise<void>;
  markDetailsReviewed(ids: string[], now: string): Promise<void>;
  listAnnouncementStatuses(ids?: string[]): Promise<AnnouncementStatusRow[]>;
  getAnnouncementById(id: string): Promise<Announcement | null>;
  upsertAnnouncements(
    items: Announcement[],
    options?: { persistPositions?: boolean },
  ): Promise<UpsertAnnouncementsResult>;

  replaceAnnouncementPositions(
    announcementId: string,
    positions: AnnouncementPosition[],
  ): Promise<void>;
  listAnnouncementPositions(announcementId: string): Promise<AnnouncementPosition[]>;
  listPositionsForAnnouncements(
    announcementIds: string[],
  ): Promise<Record<string, AnnouncementPosition[]>>;

  getSourceCheckpoint(source: string): Promise<SourceCheckpoint | null>;
  upsertSourceCheckpoint(cp: SourceCheckpoint): Promise<SourceCheckpoint>;
  listSourceCheckpoints(): Promise<SourceCheckpoint[]>;

  markExpiredAnnouncements(referenceDate?: string): Promise<number>;
  pruneNoisyAndDemoProductionRows(): Promise<PruneRowsResult>;

  listSavedAnnouncementIds(userId: string): Promise<string[]>;
  listSavedAnnouncements(userId: string): Promise<SavedAnnouncementWithItem[]>;
  saveAnnouncement(
    userId: string,
    announcementId: string,
    now: string,
  ): Promise<SavedAnnouncementRecord>;
  removeSavedAnnouncement(userId: string, announcementId: string): Promise<boolean>;
  updateApplicationProgress(userId: string, announcementId: string, progress: ApplicationProgress): Promise<boolean>;
  countSavedAnnouncements(userId: string): Promise<number>;
  setChecklistItem(userId: string, announcementId: string, item: string, checked: boolean): Promise<boolean>;
  listAnnouncementUpdates(announcementId: string): Promise<AnnouncementUpdate[]>;
  recordLinkedNotice(announcementId: string, notice: Announcement, now: string): Promise<void>;
  listPendingUpdatePush(now: string, since: string): Promise<PendingUpdatePush[]>;

  createSavedSearch(record: SavedSearchRecord): Promise<SavedSearchRecord>;
  listSavedSearches(userId: string): Promise<SavedSearchRecord[]>;
  deleteSavedSearch(userId: string, id: string): Promise<boolean>;

  getNotificationPrefs(userId: string): Promise<NotificationPreferences | null>;
  upsertNotificationPrefs(prefs: NotificationPreferences): Promise<NotificationPreferences>;
  listUsersWithNotificationPrefs(): Promise<
    Array<{ user: StoredUser; prefs: NotificationPreferences }>
  >;
  claimAlertDelivery(
    key: AlertDeliveryKey,
    token: string,
    now: string,
    leaseUntil: string,
  ): Promise<boolean>;
  finishAlertDelivery(
    key: AlertDeliveryKey,
    token: string,
    outcome: { sentAt: string } | { retryAt: string },
  ): Promise<void>;
  hasReminderLog(
    userId: string,
    announcementId: string,
    reminderType: string,
  ): Promise<boolean>;
  recordReminderLog(log: ReminderLog): Promise<ReminderLog>;

  getSubscription(userId: string): Promise<Subscription | null>;
  upsertSubscription(subscription: Subscription): Promise<Subscription>;

  recordSyncRun(run: SyncRun): Promise<SyncRun>;
  listSyncRuns(limit?: number): Promise<SyncRun[]>;

  upsertPushSubscription(sub: PushSubscriptionRecord): Promise<PushSubscriptionRecord>;
  listPushSubscriptionsByUser(userId: string): Promise<PushSubscriptionRecord[]>;
  deletePushSubscriptionByEndpoint(userId: string, endpoint: string): Promise<boolean>;
  listAllPushSubscriptions(): Promise<PushSubscriptionRecord[]>;
}
