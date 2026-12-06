import { evaluateAnnouncementMatch } from '@/modules/matching';
import { updateDescription, updateTitle } from '@/modules/announcements/followup';
import type { Announcement } from '@/modules/announcements/types';
import { getUserBillingState } from '@/modules/billing';
import type { DatabaseAdapter, PushSubscriptionRecord } from '@/modules/db/types';
import { generateId } from '@/modules/identity/crypto';
import { alertDeliveryId, attemptAlertDelivery, getAlertReason, getAlertText,
  ingestedAfter, isAlertCandidate } from '@/modules/tracking/announcement-alerts';
import {
  createVapidAuthHeader,
  DEFAULT_VAPID_TTL_SECONDS,
  encryptPushPayload,
} from './vapid';

const DEFAULT_VAPID_SUBJECT = 'mailto:iletisim@kamubildirimsepeti.example';

export class PushError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'PushError';
  }
}

export interface PushSubscriptionKeys {
  p256dh: string;
  auth: string;
}

export interface SubscribePushInput {
  endpoint: string;
  keys: PushSubscriptionKeys;
  userAgent?: string | null;
}

export interface PushNotificationPayload {
  title: string;
  body: string;
  url?: string;
  officialUrl?: string;
  tag?: string;
}

export interface PushSendResult {
  delivered: boolean;
  provider: string;
  statusCode?: number;
  gone?: boolean;
}

export interface WebPushAdapter {
  readonly providerName: string;
  sendNotification(
    subscription: PushSubscriptionRecord,
    payload: PushNotificationPayload,
  ): Promise<PushSendResult>;
}

export interface VapidWebPushAdapterOptions {
  publicKey: string;
  privateKey: string;
  subject?: string;
  ttlSeconds?: number;
  fetchFn?: typeof fetch;
}

export class NoopWebPushAdapter implements WebPushAdapter {
  readonly providerName = 'noop';

  async sendNotification(
    _subscription: PushSubscriptionRecord,
    _payload: PushNotificationPayload,
  ): Promise<PushSendResult> {
    void _subscription;
    void _payload;
    return { delivered: false, provider: this.providerName };
  }
}

export class InMemoryWebPushAdapter implements WebPushAdapter {
  readonly providerName = 'memory';
  readonly sent: Array<{
    subscription: PushSubscriptionRecord;
    payload: PushNotificationPayload;
  }> = [];

  async sendNotification(
    subscription: PushSubscriptionRecord,
    payload: PushNotificationPayload,
  ): Promise<PushSendResult> {
    this.sent.push({ subscription, payload });
    return { delivered: true, provider: this.providerName, statusCode: 201 };
  }
}

function normalizeVapidSubject(rawSubject?: string): string {
  const trimmed = rawSubject?.trim() || '';
  if (trimmed.startsWith('mailto:') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  return DEFAULT_VAPID_SUBJECT;
}

/**
 * Sends RFC 8291 encrypted Web Push notifications signed with RFC 8292 VAPID JWTs.
 */
export class VapidWebPushAdapter implements WebPushAdapter {
  readonly providerName = 'vapid';
  private readonly publicKey: string;
  private readonly privateKey: string;
  private readonly subject: string;
  private readonly ttlSeconds: number;
  private readonly fetchFn: typeof fetch;

  constructor(options: VapidWebPushAdapterOptions) {
    this.publicKey = options.publicKey.trim();
    this.privateKey = options.privateKey.trim();
    this.subject = normalizeVapidSubject(options.subject);
    this.ttlSeconds = options.ttlSeconds ?? DEFAULT_VAPID_TTL_SECONDS;
    this.fetchFn = options.fetchFn ?? globalThis.fetch.bind(globalThis);
  }

  async sendNotification(
    subscription: PushSubscriptionRecord,
    payload: PushNotificationPayload,
  ): Promise<PushSendResult> {
    if (!this.publicKey || !this.privateKey) {
      return { delivered: false, provider: this.providerName };
    }

    try {
      const encryptedBody = await encryptPushPayload({
        payload: JSON.stringify(payload),
        p256dh: subscription.p256dh,
        auth: subscription.auth,
      });

      const vapidHeaders = await createVapidAuthHeader({
        endpoint: subscription.endpoint,
        subject: this.subject,
        publicKey: this.publicKey,
        privateKey: this.privateKey,
        ttlSeconds: this.ttlSeconds,
      });

      const response = await this.fetchFn(subscription.endpoint, {
        method: 'POST',
        headers: {
          Authorization: vapidHeaders.Authorization,
          TTL: vapidHeaders.TTL,
          'Content-Encoding': 'aes128gcm',
          'Content-Type': 'application/octet-stream',
          Urgency: 'normal',
          ...(payload.tag ? { Topic: payload.tag } : {}),
        },
        body: encryptedBody,
        signal: AbortSignal.timeout(15_000),
      });

      const gone = response.status === 404 || response.status === 410;
      return {
        delivered: response.ok,
        provider: this.providerName,
        statusCode: response.status,
        gone,
      };
    } catch {
      return { delivered: false, provider: this.providerName };
    }
  }
}

export function getPublicVapidKey(
  env: Record<string, string | undefined> = process.env,
): { configured: boolean; publicKey: string | null } {
  const publicKey =
    env.VAPID_PUBLIC_KEY?.trim() || env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() || '';
  if (!publicKey) {
    return { configured: false, publicKey: null };
  }
  return { configured: true, publicKey };
}

/**
 * Creates a VapidWebPushAdapter when both public and private VAPID keys are configured.
 */
export function createWebPushAdapter(
  env: Record<string, string | undefined> = process.env,
  fetchFn?: typeof fetch,
): WebPushAdapter {
  const { configured, publicKey } = getPublicVapidKey(env);
  const privateKey = env.VAPID_PRIVATE_KEY?.trim() || '';

  if (configured && publicKey && privateKey) {
    return new VapidWebPushAdapter({
      publicKey,
      privateKey,
      subject: normalizeVapidSubject(env.VAPID_SUBJECT),
      fetchFn,
    });
  }

  return new NoopWebPushAdapter();
}

function validateHttpsEndpoint(rawEndpoint: unknown): string {
  if (typeof rawEndpoint !== 'string') {
    throw new PushError(
      'INVALID_ENDPOINT',
      400,
      'Geçerli bir HTTPS push uç noktası (endpoint) gereklidir.',
    );
  }
  const trimmed = rawEndpoint.trim();
  if (!trimmed || trimmed.length > 2048) {
    throw new PushError(
      'INVALID_ENDPOINT',
      400,
      'Geçerli bir HTTPS push uç noktası (endpoint) gereklidir.',
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new PushError(
      'INVALID_ENDPOINT',
      400,
      'Geçerli bir HTTPS push uç noktası (endpoint) gereklidir.',
    );
  }

  if (parsed.protocol !== 'https:' || !parsed.hostname) {
    throw new PushError(
      'INVALID_ENDPOINT',
      400,
      'Push uç noktası (endpoint) HTTPS protokolünü kullanmalıdır.',
    );
  }

  return parsed.toString();
}

function validatePushKeys(rawKeys: unknown): PushSubscriptionKeys {
  if (!rawKeys || typeof rawKeys !== 'object' || Array.isArray(rawKeys)) {
    throw new PushError(
      'INVALID_KEYS',
      400,
      'Geçerli push şifreleme anahtarları (p256dh ve auth) gereklidir.',
    );
  }

  const candidate = rawKeys as Record<string, unknown>;
  const p256dh = typeof candidate.p256dh === 'string' ? candidate.p256dh.trim() : '';
  const auth = typeof candidate.auth === 'string' ? candidate.auth.trim() : '';

  if (!p256dh || !auth) {
    throw new PushError(
      'INVALID_KEYS',
      400,
      'Push anahtarları (p256dh ve auth) boş bırakılamaz.',
    );
  }

  return { p256dh, auth };
}

export async function subscribeUserPush(
  db: DatabaseAdapter,
  userId: string,
  input: SubscribePushInput,
): Promise<PushSubscriptionRecord> {
  const endpoint = validateHttpsEndpoint(input?.endpoint);
  const keys = validatePushKeys(input?.keys);
  const rawAgent = typeof input?.userAgent === 'string' ? input.userAgent.trim() : '';
  const userAgent = rawAgent ? rawAgent.slice(0, 512) : null;

  const record: PushSubscriptionRecord = {
    id: generateId(),
    userId,
    endpoint,
    p256dh: keys.p256dh,
    auth: keys.auth,
    userAgent,
    createdAt: new Date().toISOString(),
  };

  return db.upsertPushSubscription(record);
}

export async function unsubscribeUserPush(
  db: DatabaseAdapter,
  userId: string,
  endpoint: string,
): Promise<boolean> {
  const trimmed = typeof endpoint === 'string' ? endpoint.trim() : '';
  if (!trimmed) {
    throw new PushError(
      'INVALID_ENDPOINT',
      400,
      'Silinecek push uç noktası (endpoint) gereklidir.',
    );
  }
  return db.deletePushSubscriptionByEndpoint(userId, trimmed);
}

export async function listUserPushSubscriptions(
  db: DatabaseAdapter,
  userId: string,
): Promise<PushSubscriptionRecord[]> {
  return db.listPushSubscriptionsByUser(userId);
}

export async function dispatchPushNotification(
  db: DatabaseAdapter,
  userId: string,
  payload: PushNotificationPayload,
  adapter: WebPushAdapter = new NoopWebPushAdapter(),
): Promise<{ total: number; delivered: number; pruned?: number }> {
  const subscriptions = await db.listPushSubscriptionsByUser(userId);
  let delivered = 0;
  let pruned = 0;

  for (const sub of subscriptions) {
    const res = await adapter.sendNotification(sub, payload);
    if (res.delivered) {
      delivered += 1;
    }
    if (res.gone || res.statusCode === 404 || res.statusCode === 410) {
      const removed = await db.deletePushSubscriptionByEndpoint(userId, sub.endpoint);
      if (removed) {
        pruned += 1;
      }
    }
  }

  return pruned > 0
    ? { total: subscriptions.length, delivered, pruned }
    : { total: subscriptions.length, delivered };
}

/**
 * Dispatches instant Web Push notifications to eligible Premium subscribers for new open announcements.
 */
export async function dispatchPushForNewAnnouncements(
  db: DatabaseAdapter,
  newAnnouncements: Announcement[],
  adapter: WebPushAdapter = new NoopWebPushAdapter(),
  referenceDate = new Date(),
): Promise<{ processedUsers: number; sentCount: number; prunedCount: number }> {
  const usersWithPrefs = await db.listUsersWithNotificationPrefs();
  const candidates = newAnnouncements.filter((item) => isAlertCandidate(item, referenceDate));
  let sentCount = 0;
  let prunedCount = 0;
  if (adapter.providerName === 'noop' || candidates.length === 0) {
    return { processedUsers: usersWithPrefs.length, sentCount, prunedCount };
  }

  for (const { user, prefs } of usersWithPrefs) {
    const { entitlements } = await getUserBillingState(db, user.id);
    if (!entitlements.canInstantAlert) continue;
    const subscriptions = await db.listPushSubscriptionsByUser(user.id);
    if (subscriptions.length === 0) continue;
    const profile = prefs.instantNewAnnouncements ? await db.getProfile(user.id) : null;
    const namedProfiles = prefs.instantNewAnnouncements
      ? (await db.listNamedProfiles(user.id)).filter(({ alertsEnabled }) => alertsEnabled) : [];
    const searches = (await db.listSavedSearches(user.id)).filter((search) => search.notifyPush);
    for (const item of candidates) {
      const match = getAlertReason(item, prefs, profile, searches);
      const activeProfiles = ingestedAfter(item, prefs.updatedAt) ? namedProfiles : [];
      const namedMatches = activeProfiles.flatMap((candidate) => {
        const evaluation = evaluateAnnouncementMatch(candidate.profile, item);
        return evaluation.eligible ? [candidate.name] : [];
      });
      if (!match && namedMatches.length === 0) continue;
      const reason = [match?.reason, namedMatches.length && ('Uygun profiller: ' + namedMatches.join(', '))]
        .filter(Boolean).join('\n');
      const { body, officialUrl } = getAlertText(item, reason);
      const title = match?.searchName ? 'Kamu Bildirim Sepeti: ' + match.searchName : 'Kamu Bildirim Sepeti: Yeni İlan';
      for (const sub of subscriptions) {
        if (!ingestedAfter(item, sub.createdAt)) continue;
        const key = { userId: user.id, announcementId: item.id, channel: 'push' as const, destinationId: sub.id };
        let gone = false;
        const delivered = await attemptAlertDelivery(db, key, referenceDate, async () => {
          const response = await adapter.sendNotification(sub, {
            title, body, url: '/ilan/' + encodeURIComponent(item.id), officialUrl,
            tag: await alertDeliveryId(key),
          });
          gone = Boolean(response.gone || response.statusCode === 404 || response.statusCode === 410);
          return response.delivered;
        });
        if (gone && await db.deletePushSubscriptionByEndpoint(user.id, sub.endpoint)) {
          prunedCount += 1;
        }
        if (!delivered) continue;
        sentCount += 1;
        await db.recordReminderLog({
          id: generateId(), userId: user.id, announcementId: item.id,
          reminderType: match?.searchId ? 'push_saved_search:' + match.searchId : 'push_new_announcement',
          sentAt: referenceDate.toISOString(),
        });
      }
    }
  }
  return { processedUsers: usersWithPrefs.length, sentCount, prunedCount };
}

export async function dispatchSavedAnnouncementUpdates(
  db: DatabaseAdapter,
  adapter: WebPushAdapter,
  now = new Date(),
): Promise<number> {
  if (adapter.providerName === 'noop') return 0;
  const pending = await db.listPendingUpdatePush(now.toISOString(), new Date(now.getTime() - 7 * 86_400_000).toISOString());
  let sent = 0;
  for (const { update, subscription, title, officialUrl } of pending) {
    const key = {
      userId: subscription.userId, announcementId: update.announcementId, channel: 'push' as const,
      destinationId: subscription.id + ':update:' + update.id,
    };
    let gone = false;
    const delivered = await attemptAlertDelivery(db, key, now, async () => {
      const response = await adapter.sendNotification(subscription, {
        title: updateTitle(update),
        body: [title, updateDescription(update)].filter(Boolean).join('\n'),
        url: '/ilan/' + encodeURIComponent(update.announcementId) + '#ilan-degisiklikleri',
        officialUrl, tag: await alertDeliveryId(key),
      });
      gone = Boolean(response.gone || response.statusCode === 404 || response.statusCode === 410);
      return response.delivered;
    });
    if (gone) await db.deletePushSubscriptionByEndpoint(subscription.userId, subscription.endpoint);
    if (delivered) sent += 1;
  }
  return sent;
}
