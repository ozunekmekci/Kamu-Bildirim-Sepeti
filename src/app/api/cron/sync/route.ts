import { monitoredSources, sourceHealth } from '@/modules/announcements/source-health';
import { NextResponse } from 'next/server';
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { listAlertCandidates } from '@/modules/tracking/announcement-alerts';
import { syncOfficialSourcesV2 } from '@/modules/announcements/service';
import type { RenderedIlanPage } from '@/modules/announcements/supplemental-sources';
import { getDb } from '@/modules/db';
import { generateId } from '@/modules/identity/crypto';
import { createWebPushAdapter, dispatchPushForNewAnnouncements, dispatchSavedAnnouncementUpdates } from '@/modules/push';
import {
  createEmailAdapter,
  dispatchNewAnnouncementAlerts,
  dispatchPendingReminders,
} from '@/modules/tracking';

export const dynamic = 'force-dynamic';

type BrowserRun = {
  script(code: string, options: { library: 'playwright'; timeout: number }): Promise<Response>;
};

async function supplementalSources() {
  const context = await getCloudflareContext({ async: true }).catch(() => null);
  const binding = (context?.env as { BROWSER?: BrowserRun } | undefined)?.BROWSER;
  if (!binding) return {};
  return {
    includeYerelYonetimler: true,
    renderIlanPage: async (url: string, firstRead: boolean) => {
      const now = new Date();
      const page = firstRead || now.getUTCMinutes() < 30 ? 1 : 2 + (Math.floor(now.getTime() / 3_600_000) % 11);
      const listing = new URL(url);
      listing.searchParams.set('currentPage', String(page));
      const rotation = Math.floor(now.getTime() / 3_600_000) % 11;
      const response = await binding.script(`async ({ page, context }) => {
        const url = ${JSON.stringify(listing.href)};
        const link = 'a[href*="/ilan/"][href*="kamu-akademik-personel-"]';
        await page.goto(url, {waitUntil: 'domcontentloaded', timeout: 8000});
        await page.locator(link).filter({has: page.locator('.search-results-row')}).first().waitFor({timeout: 8000});
        const rows = await page.locator(link).evaluateAll(links => links
          .filter(a => a.querySelector('.search-results-row'))
          .map(a => ({url: a.href, html: a.outerHTML})));
        const unique = [...new Map(rows.map(row => [row.url, row])).values()];
        const selected = [unique[0], unique[1 + ${rotation}], unique[1 + (${rotation} + 1) % 11]].filter(Boolean);
        const details = await Promise.allSettled(selected.map(async ({url: detailUrl}) => {
          if (new URL(detailUrl).origin !== new URL(url).origin) return null;
          const detail = await context.newPage();
          try {
            await detail.goto(detailUrl, {waitUntil: 'domcontentloaded', timeout: 5000});
            await detail.locator('h1').first().waitFor({timeout: 5000});
            const text = await detail.locator('body').innerText({timeout: 2500});
            return [detailUrl, text.slice(0, 32_000)];
          } finally {
            await detail.close();
          }
        }));
        return {html: unique.map(row => row.html).join(''), details: Object.fromEntries(details
          .flatMap(result => result.status === 'fulfilled' && result.value ? [result.value] : []))};
      }`, { library: 'playwright', timeout: 18_000 });
      if (!response.ok) throw new Error(`İlan.gov.tr tarayıcı isteği HTTP ${response.status}.`);
      const data = await response.json() as { success?: boolean; result?: RenderedIlanPage };
      if (!data.success || typeof data.result?.html !== 'string') throw new Error('İlan.gov.tr tarayıcı çıktısı alınamadı.');
      return data.result;
    },
  };
}

export async function POST(request: Request) {
  const expectedSecret = process.env.CRON_SECRET?.trim();
  if (!expectedSecret && process.env.NODE_ENV === 'production') {
    return NextResponse.json(
      {
        error: 'Senkronizasyon gizli anahtarı (CRON_SECRET) yapılandırılmamış.',
        code: 'CRON_SECRET_MISSING',
      },
      { status: 503 },
    );
  }
  if (expectedSecret) {
    const authHeader = request.headers.get('authorization') ?? '';
    const cronHeader = request.headers.get('x-cron-secret') ?? '';
    if (authHeader !== `Bearer ${expectedSecret}` && cronHeader !== expectedSecret) {
      return NextResponse.json(
        { error: 'Yetkisiz senkronizasyon isteği.', code: 'UNAUTHORIZED' },
        { status: 401 },
      );
    }
  }

  const startedAt = new Date().toISOString();
  const triggeredBy =
    request.headers.get('x-cron-trigger') ??
    (request.headers.get('cf-cron') ? 'cloudflare_cron' : 'api');

  const db = await getDb();
  const supplemental = await supplementalSources();
  const syncResult = await syncOfficialSourcesV2(db, supplemental);
  const newAlertCandidates = await listAlertCandidates(db);
  const emailAdapter = createEmailAdapter();
  const pushAdapter = createWebPushAdapter();

  const reminders = await dispatchPendingReminders(db, emailAdapter);
  const newAlerts = await dispatchNewAnnouncementAlerts(db, newAlertCandidates, emailAdapter);
  const pushAlerts = await dispatchPushForNewAnnouncements(db, newAlertCandidates, pushAdapter);

  const savedUpdatesSent = await dispatchSavedAnnouncementUpdates(db, pushAdapter);
  const checkpoints = await db.listSourceCheckpoints();
  const configuredSources = supplemental.renderIlanPage ? monitoredSources : monitoredSources.slice(0, 4);
  const sourceAlerts = configuredSources.map((source) =>
    sourceHealth(source, checkpoints.find((checkpoint) => checkpoint.source === source)),
  ).filter((health) => health.status !== 'current');
  if (pushAlerts.sentCount || pushAlerts.prunedCount || savedUpdatesSent) {
    console.info(JSON.stringify({
      event: 'web_push_provider_results', newAccepted: pushAlerts.sentCount,
      updatesAccepted: savedUpdatesSent, expiredSubscriptions: pushAlerts.prunedCount,
    }));
  }
  if (sourceAlerts.length) console.warn(JSON.stringify({ event: 'official_source_health', sources: sourceAlerts }));

  const finishedAt = new Date().toISOString();
  const status =
    syncResult.errors.length === 0 && sourceAlerts.length === 0
      ? 'success'
      : syncResult.syncedCount > 0 || syncResult.dedupedCount > 0
        ? 'partial'
        : 'error';

  const syncRun = await db.recordSyncRun({
    id: generateId(),
    triggeredBy,
    startedAt,
    finishedAt,
    status,
    syncedCount: syncResult.syncedCount,
    remindersSent: reminders.sentCount,
    newAlertsSent: newAlerts.sentCount,
    errorsJson: JSON.stringify(syncResult.errors),
  });

  return NextResponse.json(
    {
      syncedCount: syncResult.syncedCount,
      enrichedCount: syncResult.enrichedCount,
      dedupedCount: syncResult.dedupedCount,
      expiredCount: syncResult.expiredCount,
      prunedNoisyCount: syncResult.prunedNoisyCount,
      checkpoints: syncResult.checkpoints,
      errors: syncResult.errors,
      reminders,
      newAlerts,
      pushAlerts,
      savedUpdatesSent,
      sourceAlerts,
      syncRun,
    },
    { status: 200 },
  );
}
