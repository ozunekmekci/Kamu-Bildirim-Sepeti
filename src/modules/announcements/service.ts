import { recordOfficialFollowups } from './followup';
import type { DatabaseAdapter } from '@/modules/db/types';
import { enrichKariyerKapisiDetail, fetchAllOfficialSourcesV2, type FetchAllOfficialV2Options } from './connectors';
import {
  filterAnnouncements,
  getAnnouncementFacets,
  getDeadlineDaysLeft,
  matchesSavedSearchFilters,
  savedSearchFiltersToAnnouncementFilter,
  saveIngestedSourceCheckpoints,
} from './filters';
import { fetchOfficialAnnouncements } from './parsers';
import { canLinkSupplementalListing } from './taxonomy';
import {
  Announcement,
  FetchErrorItem,
  SourceCheckpoint,
  SyncOfficialResult,
} from './types';

export {
  filterAnnouncements,
  getAnnouncementFacets,
  getDeadlineDaysLeft,
  matchesSavedSearchFilters,
  savedSearchFiltersToAnnouncementFilter,
  saveIngestedSourceCheckpoints,
};

export type UpsertCallbackResult =
  | number
  | void
  | { inserted?: number; updated?: number; total?: number };

export async function syncOfficialSources(
  upsertFn: (items: Announcement[]) => Promise<UpsertCallbackResult> | UpsertCallbackResult,
  fetcher?: typeof fetch,
  options?: { timeoutMs?: number; referenceDate?: string },
): Promise<SyncOfficialResult> {
  const { items, errors } = await fetchOfficialAnnouncements(fetcher, options);
  if (items.length === 0) {
    return {
      syncedCount: 0,
      items: [],
      errors,
    };
  }

  const result = await upsertFn(items);
  const syncedCount =
    typeof result === 'number'
      ? result
      : typeof result === 'object' && result !== null && typeof result.total === 'number'
        ? result.total
        : items.length;
  return {
    syncedCount,
    items,
    errors,
  };
}

export interface SyncOfficialV2Options extends Pick<FetchAllOfficialV2Options, 'includeYerelYonetimler' | 'renderIlanPage'> {
  fetcher?: typeof fetch;
  timeoutMs?: number;
  referenceDate?: string;
  maxEnrichPerRun?: number;
  maxIskurCities?: number;
  includeResmiGazete?: boolean;
}

export interface SyncOfficialV2Result {
  syncedCount: number;
  inserted: number;
  updated: number;
  rawCount: number;
  dedupedCount: number;
  enrichedCount: number;
  expiredCount: number;
  prunedNoisyCount: number;
  items: Announcement[];
  errors: FetchErrorItem[];
  checkpoints: SourceCheckpoint[];
}

export function extractKariyerGuid(announcement: Announcement): string | null {
  if (announcement.source !== 'kariyer_kapisi') return null;
  try {
    const parsedUrl = new URL(announcement.sourceUrl);
    const paramGuid = parsedUrl.searchParams.get('i')?.trim();
    if (paramGuid) return paramGuid;
  } catch {
    // Fallback to externalId prefix parsing
  }
  const extPrefix = 'KARIYER_KAPISI-';
  if (announcement.externalId.startsWith(extPrefix)) {
    const rest = announcement.externalId.slice(extPrefix.length).trim();
    return rest || null;
  }
  return null;
}

/**
 * Enriches a single Kariyer Kapisi announcement on-demand when viewing its detail page.
 */
export async function enrichAnnouncementOnDemand(
  db: DatabaseAdapter,
  announcement: Announcement,
  fetcher?: typeof fetch,
  options?: { timeoutMs?: number },
): Promise<Announcement> {
  if (
    announcement.source !== 'kariyer_kapisi' ||
    announcement.enrichmentStatus === 'enriched' ||
    announcement.isDemo === true
  ) {
    return announcement;
  }

  const guid = extractKariyerGuid(announcement);
  if (!guid) {
    return announcement;
  }

  try {
    const enriched = await enrichKariyerKapisiDetail(guid, announcement, fetcher, options);
    const positions = enriched.positions ?? [];
    if (enriched.enrichmentStatus === 'enriched' || positions.length > 0) {
      await db.upsertAnnouncements([{ ...enriched, positions, isDemo: false }], {
        persistPositions: true,
      });
      return {
        ...enriched,
        positions,
        positionsCount: positions.length,
      };
    }
    return announcement;
  } catch {
    return announcement;
  }
}



/**
 * Runs multi-source sync with checkpoints, expiry closure, and staged detail enrichment.
 */
export async function syncOfficialSourcesV2(
  db: DatabaseAdapter,
  options: SyncOfficialV2Options = {},
): Promise<SyncOfficialV2Result> {
  const timeoutMs = options.timeoutMs ?? 4000;
  const maxEnrichPerRun = Math.max(0, options.maxEnrichPerRun ?? 6);
  const existingCheckpoints = await db.listSourceCheckpoints();
  const checkpointsBySource: Record<string, SourceCheckpoint | undefined> = {};
  for (const cp of existingCheckpoints) {
    checkpointsBySource[cp.source] = cp;
  }

  // The dedicated runner refreshes every five minutes. Leave two cycles for its
  // retry before falling back to Worker egress, which can see a different response.
  const skipSources = new Set(
    existingCheckpoints.filter((cp) =>
      (cp.source === 'sbb' || cp.source === 'kariyer_kapisi') &&
      cp.lastError === null && cp.lastSuccessfulIngestAt &&
      Date.now() - Date.parse(cp.lastSuccessfulIngestAt) < 12 * 60_000 &&
      cp.lastSuccessfulRunner === 'priority_source_runner',
    ).map((cp) => cp.source),
  );

  const fetchResult = await fetchAllOfficialSourcesV2(options.fetcher, {
    includeYerelYonetimler: options.includeYerelYonetimler,
    renderIlanPage: options.renderIlanPage,
    timeoutMs,
    skipSources,
    referenceDate: options.referenceDate,
    checkpoints: checkpointsBySource,
    maxIskurCities: options.maxIskurCities,
    includeResmiGazete: options.includeResmiGazete,
  });

  let inserted = 0;
  let updated = 0;
  let prunedNoisyCount = 0;

  if (fetchResult.items.length > 0) {
    const supplementals = fetchResult.items.filter(({ source }) => source === 'ilan_gov' || source === 'yerel_yonetimler');
    const related = supplementals.length ? await db.listAnnouncements({
      includePositions: false,
      excludeDemo: true,
      relatedListings: {
        deadlines: [...new Set(supplementals.map((item) => item.deadlineAt).filter(Boolean))],
        sourceUrls: supplementals.map((item) => item.sourceUrl),
      },
    }) : [];
    const listings = new Map(fetchResult.items.map((item) => [item.id, item]));
    for (const item of supplementals) {
      const matches = related.filter((other) => canLinkSupplementalListing(other, item));
      if (matches.length !== 1) continue;
      const canonical = listings.get(matches[0].id) ?? matches[0];
      const refs = canonical.verifiedSources?.length ? canonical.verifiedSources : [{
        source: canonical.source, sourceName: canonical.sourceName, url: canonical.sourceUrl,
      }];
      if (!refs.some((ref) => ref.source === item.source && ref.url === item.sourceUrl)) {
        listings.set(canonical.id, { ...canonical, verifiedSources: [...refs, {
          source: item.source, sourceName: item.sourceName, url: item.sourceUrl,
        }] });
      }
      listings.delete(item.id);
    }
    const normalizedItems = [...listings.values()].map((item) => ({
      ...item,
      isDemo: false,
    }));
    const upsertRes = await db.upsertAnnouncements(normalizedItems);
    await recordOfficialFollowups(db, normalizedItems);
    inserted = upsertRes.inserted;
    updated = upsertRes.updated;

    const pruneRes = await db.pruneNoisyAndDemoProductionRows();
    prunedNoisyCount = pruneRes.prunedNoisy;
  }

  const expiredCount = await db.markExpiredAnnouncements(options.referenceDate);

  const savedCheckpoints = await saveIngestedSourceCheckpoints(db, fetchResult.sourceCheckpoints);

  let enrichedCount = 0;
  const errors = [...fetchResult.errors];
  if (maxEnrichPerRun > 0 && !skipSources.has('kariyer_kapisi')) {
    const liveList = await db.listAnnouncements({
      source: 'kariyer_kapisi',
      status: 'hepsi',
      includePositions: false,
      excludeDemo: true,
    });
    const pendingCandidates = liveList
      .filter((item) => item.enrichmentStatus === 'pending' && Boolean(extractKariyerGuid(item)))
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
      .slice(0, maxEnrichPerRun);

    for (let idx = 0; idx < pendingCandidates.length; idx += 1) {
      const candidate = pendingCandidates[idx];
      const guid = extractKariyerGuid(candidate);
      if (!guid) continue;
      try {
        const enriched = await enrichKariyerKapisiDetail(guid, candidate, options.fetcher, {
          timeoutMs,
        });
        if (enriched.enrichmentStatus !== 'enriched') {
          if (idx === 0) {
            break;
          }
          continue;
        }
        const positions = enriched.positions ?? [];
        await db.upsertAnnouncements([{ ...enriched, positions, isDemo: false }], {
          persistPositions: true,
        });
        enrichedCount += 1;
      } catch (err) {
        errors.push({
          source: 'kariyer_kapisi',
          sourceName: candidate.sourceName,
          url: candidate.sourceUrl,
          message: err instanceof Error ? err.message : 'Detay zenginleştirme hatası.',
        });
        if (idx === 0) {
          break;
        }
      }
    }
  }

  const syncedCount = inserted + updated;
  return {
    syncedCount,
    inserted,
    updated,
    rawCount: fetchResult.rawCount,
    dedupedCount: fetchResult.dedupedCount,
    enrichedCount,
    expiredCount,
    prunedNoisyCount,
    items: fetchResult.items,
    errors,
    checkpoints: savedCheckpoints,
  };
}
