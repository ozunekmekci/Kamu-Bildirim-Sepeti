import { getIstanbulDay } from '@/modules/announcements/application-status';
import { monitoredSources, sourceHealth } from '@/modules/announcements/source-health';
import { NextResponse } from 'next/server';
import type { AnnouncementStatusRow } from '@/modules/db';
import { getDb } from '@/modules/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const db = await getDb();
  const [runs, checkpoints, allItems] = await Promise.all([
    db.listSyncRuns(10),
    db.listSourceCheckpoints(),
    db.listAnnouncementStatuses(),
  ]);

  const liveOpenBySource: Record<string, number> = {};
  const latestBySource = new Map<string, AnnouncementStatusRow>();
  let openCount = 0;
  for (const item of allItems) {
    if (item.status === 'acik') {
      openCount += 1;
      liveOpenBySource[item.source] = (liveOpenBySource[item.source] ?? 0) + 1;
    }
    if (!item.sourceListedOn || !item.firstIngestedAt) continue;
    const ingestedAt = Date.parse(item.firstIngestedAt);
    if (!Number.isFinite(ingestedAt) || getIstanbulDay(new Date(ingestedAt)) < item.sourceListedOn) continue;
    const latest = latestBySource.get(item.source);
    if (!latest || item.sourceListedOn > latest.sourceListedOn! ||
      (item.sourceListedOn === latest.sourceListedOn && item.firstIngestedAt > latest.firstIngestedAt!)) {
      latestBySource.set(item.source, item);
    }
  }

  const alignedCheckpoints = checkpoints.map((cp) => {
    const latestSample = latestBySource.get(cp.source);
    return {
      ...cp,
      latestScannedCount: cp.activeCount,
      openPrimaryCount: liveOpenBySource[cp.source] ?? 0,
      activeCount: liveOpenBySource[cp.source] ?? 0,
      latestListingSample: latestSample ? {
        id: latestSample.id,
        sourceListedOn: latestSample.sourceListedOn,
        firstIngestedAt: latestSample.firstIngestedAt,
      } : null,
    };
  });

  const sources = monitoredSources.map((source) => sourceHealth(source, checkpoints.find((cp) => cp.source === source)));

  return NextResponse.json(
    {
      lastRun: runs[0] ?? null,
      runs,
      checkpoints: alignedCheckpoints,
      sourceHealth: sources,
      coverageStatus: sources.every(({ status }) => status === 'current') ? 'current' : 'degraded',
      liveSummary: {
        openCount,
        totalCount: allItems.length,
      },
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60',
      },
    },
  );
}
