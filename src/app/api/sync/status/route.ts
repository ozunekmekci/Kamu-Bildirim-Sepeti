import { NextResponse } from 'next/server';
import { getDb } from '@/modules/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const db = await getDb();
  const [runs, checkpoints, allItems] = await Promise.all([
    db.listSyncRuns(10),
    db.listSourceCheckpoints(),
    db.listAnnouncements({ status: 'hepsi' }),
  ]);

  const liveOpenBySource: Record<string, number> = {};
  let openCount = 0;
  for (const item of allItems) {
    if (item.status === 'acik') {
      openCount += 1;
      liveOpenBySource[item.source] = (liveOpenBySource[item.source] ?? 0) + 1;
    }
  }

  const istanbulDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' });
  const alignedCheckpoints = checkpoints.map((cp) => {
    const latestSample = allItems.filter((item) => item.source === cp.source &&
      item.sourceListedOn && item.firstIngestedAt &&
      Number.isFinite(Date.parse(item.firstIngestedAt)) &&
      istanbulDay.format(new Date(item.firstIngestedAt)) >= item.sourceListedOn)
      .sort((a, b) => b.sourceListedOn!.localeCompare(a.sourceListedOn!) ||
        b.firstIngestedAt!.localeCompare(a.firstIngestedAt!))[0];
    return {
      ...cp,
      activeCount: liveOpenBySource[cp.source] ?? 0,
      latestListingSample: latestSample ? {
        id: latestSample.id,
        sourceListedOn: latestSample.sourceListedOn,
        firstIngestedAt: latestSample.firstIngestedAt,
      } : null,
    };
  });

  return NextResponse.json(
    {
      lastRun: runs[0] ?? null,
      runs,
      checkpoints: alignedCheckpoints,
      liveSummary: {
        openCount,
        totalCount: allItems.length,
      },
    },
    { status: 200 },
  );
}
