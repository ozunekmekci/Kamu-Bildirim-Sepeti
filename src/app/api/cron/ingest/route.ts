import { recordOfficialFollowups } from '@/modules/announcements/followup';
import { NextResponse } from 'next/server';
import { listAlertCandidates } from '@/modules/tracking/announcement-alerts';
import { linkSupplementalListings, missingListingIds, saveIngestedSourceCheckpoints } from '@/modules/announcements/filters';
import type {
  Announcement,
  AnnouncementPosition,
  SourceCheckpoint,
} from '@/modules/announcements/types';
import { getDb } from '@/modules/db';
import { generateId } from '@/modules/identity/crypto';
import { createWebPushAdapter, dispatchPushForNewAnnouncements } from '@/modules/push';
import {
  createEmailAdapter,
  dispatchNewAnnouncementAlerts,
  dispatchPendingReminders,
} from '@/modules/tracking';

export const dynamic = 'force-dynamic';

interface IngestRequestPayload {
  items?: unknown;
  positionsByAnnouncementId?: unknown;
  checkpoints?: unknown;
  sourceErrors?: unknown;
  triggeredBy?: unknown;
  stage?: unknown;
  detailFailures?: unknown;
}

function authorizeCronRequest(request: Request): NextResponse | null {
  const secrets = [process.env.SOURCE_INGEST_SECRET, process.env.CRON_SECRET]
    .map((value) => value?.trim()).filter(Boolean);
  if (secrets.length === 0 && process.env.NODE_ENV === 'production') {
    return NextResponse.json(
      {
        error: 'Senkronizasyon gizli anahtarı (CRON_SECRET) yapılandırılmamış.',
        code: 'CRON_SECRET_MISSING',
      },
      { status: 503 },
    );
  }
  if (secrets.length > 0) {
    const authHeader = request.headers.get('authorization') ?? '';
    const cronHeader = request.headers.get('x-cron-secret') ?? '';
    if (!secrets.some((secret) => authHeader === `Bearer ${secret}` || cronHeader === secret)) {
      return NextResponse.json(
        { error: 'Yetkisiz veri aktarım isteği.', code: 'UNAUTHORIZED' },
        { status: 401 },
      );
    }
  }
  return null;
}

export async function GET(request: Request) {
  const authError = authorizeCronRequest(request);
  if (authError) {
    return authError;
  }

  const db = await getDb();
  const now = new Date();
  if (new URL(request.url).searchParams.get('details') === '1') {
    const timestamp = now.toISOString();
    const [kariyer, sbb, iskur] = await Promise.all([
      db.listDetailCandidates('kariyer_kapisi', timestamp, 30),
      db.listDetailCandidates('sbb', timestamp, 35),
      db.listDetailCandidates('iskur', timestamp, 35),
    ]);
    return NextResponse.json({ detailCandidates: [...kariyer, ...sbb, ...iskur] });
  }
  const [previouslyEnriched, reviewIds] = await Promise.all([
    db.listEnrichedAnnouncementIds(),
    db.listTrackedDetailsDue(new Date(now.getTime() - 6 * 3_600_000).toISOString()),
  ]);
  const due = new Set(reviewIds);
  const enrichedIds = previouslyEnriched.filter((id) => !due.has(id));

  return NextResponse.json(
    {
      enrichedIds,
      total: enrichedIds.length,
    },
    { status: 200 },
  );
}

export async function POST(request: Request) {
  const authError = authorizeCronRequest(request);
  if (authError) {
    return authError;
  }

  let body: IngestRequestPayload;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return NextResponse.json(
        { error: 'Geçersiz istek gövdesi.', code: 'INVALID_JSON' },
        { status: 400 },
      );
    }
    body = parsed as IngestRequestPayload;
  } catch {
    return NextResponse.json(
      { error: 'Geçersiz istek gövdesi.', code: 'INVALID_JSON' },
      { status: 400 },
    );
  }

  if (!Array.isArray(body.items)) {
    return NextResponse.json(
      { error: 'items alanı bir dizi olmalıdır.', code: 'INVALID_ITEMS' },
      { status: 400 },
    );
  }

  const startedAt = new Date().toISOString();
  const triggeredBy =
    typeof body.triggeredBy === 'string' && body.triggeredBy.trim()
      ? body.triggeredBy.trim().slice(0, 64)
      : 'remote_ingest';

  const db = await getDb();
  const positionMap = body.positionsByAnnouncementId && typeof body.positionsByAnnouncementId === 'object'
    ? body.positionsByAnnouncementId as Record<string, AnnouncementPosition[]>
    : {};
  let positionsSaved = 0;
  const rawIncomingItems = body.items
    .filter((item): item is Announcement => Boolean(item) && typeof item === 'object')
    .map((item) => {
      const positions = positionMap[item.id];
      const persist = item.enrichmentStatus === 'enriched' && Array.isArray(positions);
      if (persist) positionsSaved += positions.length;
      return { ...item, isDemo: false, positions: persist ? positions : undefined };
    });
  const incomingItems = body.stage === 'listings'
    ? await linkSupplementalListings(db, rawIncomingItems)
    : rawIncomingItems;
  const upsertRes = await db.upsertAnnouncements(incomingItems, { persistPositions: true });

  await recordOfficialFollowups(db, incomingItems);
  if (body.stage === 'details') {
    const succeeded = new Set(incomingItems.filter((item) => item.enrichmentStatus === 'enriched').map((item) => item.id));
    await db.markDetailsReviewed([...succeeded], startedAt);
    if (Array.isArray(body.detailFailures)) {
      for (const reason of ['unavailable', 'unverified'] as const) {
        const ids = body.detailFailures.slice(0, 80).flatMap((entry) =>
          entry?.reason === reason && typeof entry.id === 'string' && entry.id.length <= 180 && !succeeded.has(entry.id)
            ? [entry.id] : []);
        await db.markDetailFailure(ids, startedAt, reason);
      }
    }
  }

  const checkpoints = (Array.isArray(body.checkpoints) ? body.checkpoints : []).filter(
    (cp): cp is SourceCheckpoint => Boolean(cp) && typeof cp.source === 'string' &&
      typeof cp.lastCheckedAt === 'string' && Number.isFinite(Date.parse(cp.lastCheckedAt)),
  );
  const sourceErrors: { source: string; message: string }[] = (
    Array.isArray(body.sourceErrors) ? body.sourceErrors : []
  ).filter((error) => Boolean(error) && typeof error.source === 'string' && typeof error.message === 'string')
    .map(({ source, message }) => ({ source, message }));
  for (const cp of checkpoints) {
    if (cp.lastError && !sourceErrors.some((error) => error.source === cp.source)) {
      sourceErrors.push({ source: cp.source, message: cp.lastError });
    }
  }
  const pruneRes = await db.pruneNoisyAndDemoProductionRows();
  const expiredCount = await db.markExpiredAnnouncements();
  if (body.stage === 'listings') {
    const missing = await missingListingIds(db, incomingItems);
    if (missing.length) {
      console.error(JSON.stringify({ event: 'missing_ingested_listings', count: missing.length }));
      return NextResponse.json({ code: 'MISSING_LISTINGS', missing: missing.slice(0, 10) }, { status: 503 });
    }
  }
  await saveIngestedSourceCheckpoints(db, checkpoints, triggeredBy);

  const listingsOnly = body.stage === 'listings';
  const emailAdapter = createEmailAdapter();
  const pushAdapter = createWebPushAdapter();
  const alertCandidates = listingsOnly ? [] : await listAlertCandidates(db);
  const reminders = listingsOnly ? { processedUsers: 0, sentCount: 0 }
    : await dispatchPendingReminders(db, emailAdapter);
  const newAlerts = listingsOnly ? { processedUsers: 0, sentCount: 0 }
    : await dispatchNewAnnouncementAlerts(db, alertCandidates, emailAdapter);
  const pushAlerts = listingsOnly ? { processedUsers: 0, sentCount: 0, prunedCount: 0 }
    : await dispatchPushForNewAnnouncements(db, alertCandidates, pushAdapter);

  const finishedAt = new Date().toISOString();
  const syncedCount = upsertRes.inserted + upsertRes.updated;
  const hasSuccessfulSource = checkpoints.some((cp) => cp.lastSuccessfulFetchAt || !cp.lastError);
  const status = sourceErrors.length === 0
    ? 'success'
    : incomingItems.length > 0 || hasSuccessfulSource
      ? 'partial'
      : 'error';
  const syncRun = await db.recordSyncRun({
    id: generateId(),
    triggeredBy,
    startedAt,
    finishedAt,
    status,
    syncedCount,
    remindersSent: reminders.sentCount,
    newAlertsSent: newAlerts.sentCount,
    errorsJson: JSON.stringify(sourceErrors),
  });

  return NextResponse.json(
    {
      syncedCount,
      inserted: upsertRes.inserted,
      updated: upsertRes.updated,
      positionsSaved,
      prunedNoisyCount: pruneRes.prunedNoisy,
      expiredCount,
      reminders,
      newAlerts,
      pushAlerts,
      syncRun,
    },
    { status: 200 },
  );
}
