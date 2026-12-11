import { scanGazette } from './gazette';
import { scanIlanGov, type DumpDomFn } from './ilan-gov';
import { isFollowupNotice } from '../src/modules/announcements/followup';
import path from 'node:path';
import { readFile, writeFile } from 'node:fs/promises';
import { computeContentHash } from '../src/modules/announcements/taxonomy';
import { fileURLToPath } from 'node:url';
import {
  enrichKariyerKapisiDetail,
  fetchAllOfficialSourcesV2,
} from '../src/modules/announcements/connectors';
import { enrichAnnouncementFromPdfText } from '../src/modules/announcements/pdf-criteria';
import { extractKariyerGuid } from '../src/modules/announcements/service';
import type { Announcement, AnnouncementPosition } from '../src/modules/announcements/types';
import {
  extractTextFromPdfBuffer,
  fetchPdfBuffer,
  type ExtractPdfTextOptions,
  type PdfTextExtractionResult,
} from './pdf-extract';

export interface SyncRemoteCliOptions {
  target: string;
  enrichLimit: number;
  pdfLimit: number;
  ocrLimit: number;
  dryRun: boolean;
  priorityOnly?: boolean;
  minuteCheck?: boolean;
  gazetteOnly?: boolean;
  ilanGovOnly?: boolean;
  includeSupplemental?: boolean;
}

export type PdfTextExtractorFn = (
  pdfBuffer: Buffer,
  options?: ExtractPdfTextOptions,
) => Promise<PdfTextExtractionResult>;

export interface EnrichPdfBatchOptions {
  pdfLimit: number;
  ocrLimit: number;
  skipIds?: ReadonlySet<string>;
  fetcher?: typeof fetch;
  pdfExtractor?: PdfTextExtractorFn;
}

type DetailFailure = { id: string; reason: 'unavailable' | 'unverified' };

export interface EnrichPdfBatchResult {
  failures: DetailFailure[];
  items: Announcement[];
  positionsByAnnouncementId: Record<string, AnnouncementPosition[]>;
  pdfEnrichedCount: number;
  ocrUsedCount: number;
  skippedCount: number;
}

export interface RunSyncRemoteDeps {
  alreadyEnrichedIds?: ReadonlySet<string>;
  pdfExtractor?: PdfTextExtractorFn;
  dumpDom?: DumpDomFn;
}

const DEFAULT_TARGET_URL = 'https://kpssportal.ozunekmekci.workers.dev';
const DEFAULT_ENRICH_LIMIT = 25;
const DEFAULT_PDF_LIMIT = 35;
const DEFAULT_OCR_LIMIT = 8;
const DETAIL_CONCURRENCY = 4;
const PDF_CONCURRENCY = 4;
const MIN_PDF_ENRICH_CHARS = 50;
const INGEST_CHUNK_SIZE = 80;

function parseNonNegativeInt(raw: string): number | null {
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Math.floor(parsed);
}

export function parseSyncRemoteArgs(
  argv: string[],
  env: Record<string, string | undefined> = process.env,
): SyncRemoteCliOptions {
  let target = env.SYNC_TARGET_URL?.trim() || DEFAULT_TARGET_URL;
  let enrichLimit = DEFAULT_ENRICH_LIMIT;
  let pdfLimit = DEFAULT_PDF_LIMIT;
  let ocrLimit = DEFAULT_OCR_LIMIT;
  let dryRun = false;
  let priorityOnly = false;
  let includeSupplemental = env.INCLUDE_SUPPLEMENTAL === '1' || env.INCLUDE_SUPPLEMENTAL === 'true';

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--priority-only') {
      priorityOnly = true;
      continue;
    }
    if (arg === '--include-supplemental') {
      includeSupplemental = true;
      continue;
    }
    if (arg === '--dry-run') {
      dryRun = true;
      continue;
    }
    if (arg.startsWith('--target=')) {
      const value = arg.slice('--target='.length).trim();
      if (value) target = value;
      continue;
    }
    if (arg === '--target' && argv[i + 1]) {
      target = argv[i + 1].trim();
      i += 1;
      continue;
    }
    if (arg.startsWith('--enrich-limit=')) {
      const parsed = parseNonNegativeInt(arg.slice('--enrich-limit='.length));
      if (parsed !== null) enrichLimit = parsed;
      continue;
    }
    if (arg === '--enrich-limit' && argv[i + 1]) {
      const parsed = parseNonNegativeInt(argv[i + 1]);
      if (parsed !== null) enrichLimit = parsed;
      i += 1;
      continue;
    }
    if (arg.startsWith('--pdf-limit=')) {
      const parsed = parseNonNegativeInt(arg.slice('--pdf-limit='.length));
      if (parsed !== null) pdfLimit = parsed;
      continue;
    }
    if (arg === '--pdf-limit' && argv[i + 1]) {
      const parsed = parseNonNegativeInt(argv[i + 1]);
      if (parsed !== null) pdfLimit = parsed;
      i += 1;
      continue;
    }
    if (arg.startsWith('--ocr-limit=')) {
      const parsed = parseNonNegativeInt(arg.slice('--ocr-limit='.length));
      if (parsed !== null) ocrLimit = parsed;
      continue;
    }
    if (arg === '--ocr-limit' && argv[i + 1]) {
      const parsed = parseNonNegativeInt(argv[i + 1]);
      if (parsed !== null) ocrLimit = parsed;
      i += 1;
    }
  }

  return {
    target: target.replace(/\/+$/, ''),
    enrichLimit,
    pdfLimit,
    ocrLimit,
    dryRun,
    ...(argv.includes('--gazette-only') ? { gazetteOnly: true } : {}),
    ...(argv.includes('--ilan-gov-only') ? { ilanGovOnly: true } : {}),
    ...(priorityOnly ? { priorityOnly } : {}),
    ...(priorityOnly && argv.includes('--minute-check') ? { minuteCheck: true } : {}),
    ...(includeSupplemental ? { includeSupplemental } : {}),
  };
}

function redactSecret(text: string, secret: string | undefined): string {
  if (!secret) return text;
  return text.split(secret).join('[REDACTED]');
}

function resolveFetchFn(fetcher?: typeof fetch): typeof fetch | null {
  return (
    fetcher ?? (typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : null)
  );
}

/**
 * Fetches IDs of already-enriched announcements from the remote ingest endpoint.
 * Fail-open: returns an empty set if the endpoint is unavailable or returns non-200.
 */
export async function fetchAlreadyEnrichedIds(
  target: string,
  cronSecret: string,
  fetcher?: typeof fetch,
): Promise<Set<string>> {
  return (await fetchDetailWork(target, cronSecret, fetcher, false)).skipIds;
}

async function fetchDetailWork(
  target: string,
  cronSecret: string,
  fetcher?: typeof fetch,
  includeDetails = true,
): Promise<{ skipIds: Set<string>; candidates?: Announcement[] }> {
  const fetchFn = resolveFetchFn(fetcher);
  if (!fetchFn || !cronSecret) return { skipIds: new Set<string>() };

  const endpoint = `${target.replace(/\/+$/, '')}/api/cron/ingest${includeDetails ? '?details=1' : ''}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetchFn(endpoint, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${cronSecret}`,
      },
      signal: controller.signal,
    });
    if (!response.ok) return { skipIds: new Set<string>() };

    const payload = (await response.json()) as { enrichedIds?: unknown; detailCandidates?: Announcement[] };
    return {
      skipIds: new Set((Array.isArray(payload?.enrichedIds) ? payload.enrichedIds : [])
        .filter((id): id is string => typeof id === 'string' && id.length > 0)),
      candidates: Array.isArray(payload?.detailCandidates) ? payload.detailCandidates : undefined,
    };
  } catch {
    return { skipIds: new Set<string>() };
  } finally {
    clearTimeout(timer);
  }
}

async function enrichKariyerBatch(
  items: Announcement[],
  enrichLimit: number,
  fetcher?: typeof fetch,
  skipIds: ReadonlySet<string> = new Set(),
): Promise<{
  items: Announcement[];
  positionsByAnnouncementId: Record<string, AnnouncementPosition[]>;
  enrichedCount: number;
  failures: DetailFailure[];
}> {
  const updatedItems = [...items];
  const positionsByAnnouncementId: Record<string, AnnouncementPosition[]> = {};
  if (enrichLimit <= 0) {
    return { items: updatedItems, positionsByAnnouncementId, enrichedCount: 0, failures: [] };
  }

  const candidateIndices: number[] = [];
  for (let i = 0; i < updatedItems.length; i += 1) {
    const item = updatedItems[i];
    if (item.source === 'kariyer_kapisi' && !skipIds.has(item.id) && extractKariyerGuid(item)) {
      candidateIndices.push(i);
      if (candidateIndices.length >= enrichLimit) break;
    }
  }

  let cursor = 0;
  let enrichedCount = 0;
  const failures: DetailFailure[] = [];

  async function worker(): Promise<void> {
    while (cursor < candidateIndices.length) {
      const idx = candidateIndices[cursor];
      cursor += 1;
      const base = updatedItems[idx];
      const guid = extractKariyerGuid(base);
      if (!guid) continue;
      try {
        const enriched = await enrichKariyerKapisiDetail(guid, base, fetcher, {
          timeoutMs: 12_000,
        });
        updatedItems[idx] = enriched;
        if (enriched.enrichmentStatus === 'enriched') {
          enrichedCount += 1;
        } else {
          failures.push({ id: base.id, reason: 'unavailable' });
        }
        if (enriched.positions && enriched.positions.length > 0) {
          positionsByAnnouncementId[enriched.id] = enriched.positions;
        }
      } catch {
        failures.push({ id: base.id, reason: 'unavailable' });
      }
    }
  }

  const workerCount = Math.min(DETAIL_CONCURRENCY, candidateIndices.length);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));

  return { items: updatedItems, positionsByAnnouncementId, enrichedCount, failures };
}

/**
 * Enriches SBB and ISKUR announcements by fetching their official PDF notices,
 * running fast concurrent `pdftotext` extraction first and sequential OCR up to `ocrLimit`
 * for scanned PDFs.
 */
export async function enrichPdfBatch(
  items: Announcement[],
  options: EnrichPdfBatchOptions,
): Promise<EnrichPdfBatchResult> {
  const updatedItems = [...items];
  const positionsByAnnouncementId: Record<string, AnnouncementPosition[]> = {};
  const pdfLimit = Math.max(0, Math.floor(options.pdfLimit));
  const ocrLimit = Math.max(0, Math.floor(options.ocrLimit));
  const skipIds = options.skipIds;
  const extractor = options.pdfExtractor ?? extractTextFromPdfBuffer;
  const failures: DetailFailure[] = [];

  if (pdfLimit <= 0) {
    return {
      items: updatedItems,
      positionsByAnnouncementId,
      failures,
      pdfEnrichedCount: 0,
      ocrUsedCount: 0,
      skippedCount: 0,
    };
  }

  const openIndices: number[] = [];
  const closedIndices: number[] = [];
  let skippedCount = 0;

  for (let i = 0; i < updatedItems.length; i += 1) {
    const item = updatedItems[i];
    if (item.source !== 'sbb' && item.source !== 'iskur') continue;
    if (skipIds?.has(item.id)) {
      skippedCount += 1;
      continue;
    }
    if (!item.sourceUrl) continue;
    if (item.status === 'acik') {
      openIndices.push(i);
    } else {
      closedIndices.push(i);
    }
  }

  const candidateIndices = [...openIndices, ...closedIndices].slice(0, pdfLimit);
  if (candidateIndices.length === 0) {
    return {
      items: updatedItems,
      positionsByAnnouncementId,
      failures,
      pdfEnrichedCount: 0,
      ocrUsedCount: 0,
      skippedCount,
    };
  }

  let cursor = 0;
  let pdfEnrichedCount = 0;
  let ocrUsedCount = 0;
  const ocrQueue: Array<{ idx: number; buffer: Buffer }> = [];

  async function textWorker(): Promise<void> {
    while (cursor < candidateIndices.length) {
      const idx = candidateIndices[cursor];
      cursor += 1;
      const base = updatedItems[idx];

      try {
        const buffer = await fetchPdfBuffer(base.sourceUrl, {
          source: base.source,
          timeoutMs: 15_000,
          fetcher: options.fetcher,
        });
        if (!buffer) {
          failures.push({ id: base.id, reason: 'unavailable' });
          continue;
        }

        const direct = await extractor(buffer, { enableOcr: false });
        if (direct.text.trim().length >= MIN_PDF_ENRICH_CHARS) {
          const enriched = enrichAnnouncementFromPdfText(base, direct.text);
          updatedItems[idx] = enriched;
          pdfEnrichedCount += 1;
          if (enriched.positions && enriched.positions.length > 0) {
            positionsByAnnouncementId[enriched.id] = enriched.positions;
          }
          continue;
        }

        if (ocrLimit > 0 && ocrQueue.length < ocrLimit) {
          ocrQueue.push({ idx, buffer });
        } else {
          failures.push({ id: base.id, reason: 'unverified' });
        }
      } catch {
        failures.push({ id: base.id, reason: 'unavailable' });
      }
    }
  }

  const workerCount = Math.min(PDF_CONCURRENCY, candidateIndices.length);
  await Promise.all(Array.from({ length: workerCount }, () => textWorker()));

  // Run scanned-PDF OCR sequentially and strictly bounded by ocrLimit
  for (const entry of ocrQueue.slice(0, ocrLimit)) {
    const base = updatedItems[entry.idx];
    try {
      const ocrResult = await extractor(entry.buffer, { enableOcr: true });
      if (ocrResult.method === 'ocr') {
        ocrUsedCount += 1;
      }
      if (ocrResult.text.trim().length >= MIN_PDF_ENRICH_CHARS) {
        const enriched = enrichAnnouncementFromPdfText(base, ocrResult.text);
        updatedItems[entry.idx] = enriched;
        pdfEnrichedCount += 1;
        if (enriched.positions && enriched.positions.length > 0) {
          positionsByAnnouncementId[enriched.id] = enriched.positions;
        }
      } else {
        failures.push({ id: base.id, reason: 'unverified' });
      }
    } catch {
      failures.push({ id: base.id, reason: 'unavailable' });
    }
  }

  return {
    items: updatedItems,
    positionsByAnnouncementId,
    failures,
    pdfEnrichedCount,
    ocrUsedCount,
    skippedCount,
  };
}

export async function runSyncRemote(
  options: SyncRemoteCliOptions,
  env: Record<string, string | undefined> = process.env,
  fetcher?: typeof fetch,
  deps?: RunSyncRemoteDeps,
): Promise<void> {
  const cronSecret = env.SOURCE_INGEST_SECRET?.trim() || env.CRON_SECRET?.trim();
  const fetchFn = resolveFetchFn(fetcher);
  if (!fetchFn) throw new Error('Global fetch is unavailable in this runtime.');
  const requests = fetchFn;
  if (!options.dryRun && !cronSecret) throw new Error('A source ingest secret is required.');

  // Extra minute checks send only changed snapshots. The regular five-minute
  // reconciliation still runs even if the local cache survives a restart.
  const quick = options.minuteCheck && new Date().getUTCMinutes() % 5 !== 0;
  const cacheFile = options.minuteCheck && !options.dryRun && env.CACHE_DIRECTORY
    ? path.join(env.CACHE_DIRECTORY, 'priority.hash') : null;
  const v2 = options.gazetteOnly
    ? await scanGazette(fetchFn, env.CACHE_DIRECTORY)
    : options.ilanGovOnly
      ? await scanIlanGov(env.CACHE_DIRECTORY, deps?.dumpDom)
      : await fetchAllOfficialSourcesV2(fetchFn, {
          timeoutMs: 12_000,
          priorityOnly: options.priorityOnly,
          includeYerelYonetimler: !quick && Boolean(options.includeSupplemental),
        });
  const priority = v2.sourceCheckpoints.filter(cp => cp.source === 'kariyer_kapisi' || cp.source === 'sbb');
  const fingerprint = computeContentHash([options.target, ...priority.map(cp => [cp.source, cp.bodyHash, cp.lastError])]);
  if (quick && cacheFile && priority.every(cp => !cp.lastError) &&
      await readFile(cacheFile, 'utf8').catch(() => '') === fingerprint) {
    console.log(JSON.stringify({ stage: 'priority_unchanged', count: v2.items.length }));
    return;
  }
  const trigger = options.gazetteOnly
    ? 'gazette_pdf_runner'
    : options.ilanGovOnly
      ? 'ilan_gov_runner'
      : options.priorityOnly
        ? 'priority_source_runner'
        : 'github_actions_sync_remote';
  let totalInserted = 0;
  let totalUpdated = 0;
  let totalPositionsSaved = 0;
  let chunks = 0;

  async function ingest(
    items: Announcement[],
    positions: Record<string, AnnouncementPosition[]>,
    includeCheckpoints: boolean,
    detailFailures: DetailFailure[] = [],
  ) {
    for (let i = 0; i < Math.max(items.length, 1); i += INGEST_CHUNK_SIZE) {
      const chunk = items.slice(i, i + INGEST_CHUNK_SIZE);
      const isLastChunk = i + INGEST_CHUNK_SIZE >= items.length;
      const body = JSON.stringify({
        items: chunk,
        positionsByAnnouncementId: Object.fromEntries(
          chunk.filter((item) => positions[item.id]).map((item) => [item.id, positions[item.id]]),
        ),
        checkpoints: isLastChunk && includeCheckpoints ? v2.sourceCheckpoints : [],
        sourceErrors: isLastChunk && includeCheckpoints ? v2.errors : [],
        triggeredBy: trigger,
        stage: includeCheckpoints ? 'listings' : 'details',
        ...(isLastChunk && detailFailures.length ? { detailFailures } : {}),
      });
      const request = () => requests(options.target + '/api/cron/ingest', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + cronSecret,
        },
        body,
        signal: AbortSignal.timeout(30_000),
      });

      let response = await request().catch(() => null);
      if (!response || response.status >= 500 || response.status === 408) {
        await response?.body?.cancel().catch(() => {});
        response = await request();
      }
      if (!response.ok) {
        const message = redactSecret(await response.text().catch(() => ''), cronSecret).slice(0, 240);
        throw new Error('Remote ingest failed with HTTP ' + response.status + ' ' + message);
      }

      const result = (await response.json()) as {
        inserted?: number; updated?: number; positionsSaved?: number;
      };
      chunks += 1;
      totalInserted += result.inserted ?? 0;
      totalUpdated += result.updated ?? 0;
      totalPositionsSaved += result.positionsSaved ?? 0;
    }
  }

  if (!options.dryRun) {
    await ingest(v2.items, {}, true);
    if (cacheFile) await writeFile(cacheFile, fingerprint, { mode: 0o600 });
    console.log(JSON.stringify({
      stage: 'source_ingest',
      inserted: totalInserted,
      updated: totalUpdated,
      checkpoints: v2.sourceCheckpoints.map(({ source, lastSuccessfulFetchAt, lastError }) =>
        ({ source, lastSuccessfulFetchAt, lastError })),
    }));
  }

  if (options.gazetteOnly) {
    console.log(JSON.stringify({ stage: 'gazette', count: v2.items.length, errors: v2.errors }));
    if (v2.errors.length) throw new Error('Gazette scan incomplete.');
    return;
  }
  if (options.ilanGovOnly) {
    console.log(JSON.stringify({ stage: 'ilan_gov', count: v2.items.length, errors: v2.errors }));
    if (v2.errors.length) throw new Error('Ilan.gov.tr scan incomplete.');
    return;
  }
  if (quick && !options.dryRun) {
    if (priority.some(cp => cp.lastError)) throw new Error('Priority scan incomplete.');
    return;
  }
  const work = !options.dryRun && cronSecret && !deps?.alreadyEnrichedIds && (options.pdfLimit > 0 || options.enrichLimit > 0)
    ? await fetchDetailWork(options.target, cronSecret, fetchFn) : undefined;
  const skipIds = deps?.alreadyEnrichedIds ?? work?.skipIds ?? new Set<string>();

  // Cycle through pending detail records so an unreadable first page cannot starve the rest.
  const offset = v2.items.length ? Math.floor(Date.now() / 300_000) % v2.items.length : 0;
  const listedCandidates = [...v2.items.slice(offset), ...v2.items.slice(0, offset)]
    .filter((item) => item.enrichmentStatus !== 'enriched' && (
      ((item.status === 'acik' || item.status === 'yaklasan') && (item.noticeType ?? 'ilan') === 'ilan') ||
      (isFollowupNotice(item) && Date.parse(item.sourceListedOn ?? item.publishedAt) > Date.now() - 30 * 86_400_000)
    ));
  const candidates = work?.candidates?.filter((item) => {
    if (item.source === 'kariyer_kapisi') return true;
    try {
      const url = new URL(item.sourceUrl);
      if (url.protocol !== 'https:') return false;
      if (item.source === 'sbb') return url.hostname === 'kamuilan.sbb.gov.tr';
      return !options.priorityOnly && item.source === 'iskur' &&
        (url.hostname === 'www.iskur.gov.tr' || url.hostname === 'iskur.gov.tr');
    } catch {
      return false;
    }
  }) ?? listedCandidates;
  const detailSkipIds = work?.candidates ? undefined : skipIds;
  const [kkEnriched, pdfEnriched] = await Promise.all([
    enrichKariyerBatch(candidates, options.enrichLimit, fetchFn, detailSkipIds),
    enrichPdfBatch(candidates, {
      pdfLimit: options.pdfLimit,
      ocrLimit: options.ocrLimit,
      skipIds: detailSkipIds,
      fetcher: fetchFn,
      pdfExtractor: deps?.pdfExtractor,
    }),
  ]);

  const positionsByAnnouncementId = {
    ...kkEnriched.positionsByAnnouncementId,
    ...pdfEnriched.positionsByAnnouncementId,
  };
  const enrichedItems = [kkEnriched.items, pdfEnriched.items].flatMap((items) =>
    items.filter((item, index) => item !== candidates[index] && item.enrichmentStatus === 'enriched'),
  );
  const detailFailures = [...kkEnriched.failures, ...pdfEnriched.failures];
  if (!options.dryRun && (enrichedItems.length > 0 || detailFailures.length > 0)) {
    await ingest(enrichedItems, positionsByAnnouncementId, false, detailFailures);
  }

  const totalPositions = Object.values(positionsByAnnouncementId).reduce(
    (sum, list) => sum + list.length,
    0,
  );

  if (options.dryRun) {
    console.log(
      JSON.stringify(
        {
          mode: 'dry-run',
          target: options.target,
          rawCount: v2.rawCount,
          dedupedCount: v2.dedupedCount,
          enrichedCount: kkEnriched.enrichedCount,
          pdfEnrichedCount: pdfEnriched.pdfEnrichedCount,
          ocrUsedCount: pdfEnriched.ocrUsedCount,
          pdfSkippedCount: pdfEnriched.skippedCount,
          positionsCount: totalPositions,
          reviewedCount: enrichedItems.filter((item) => item.criteria.requirementsReviewed).length,
          errorsCount: v2.errors.length,
          checkpoints: v2.sourceCheckpoints.map((cp) => ({
            source: cp.source,
            activeCount: cp.activeCount,
            lastSuccessfulFetchAt: cp.lastSuccessfulFetchAt ?? null,
            lastError: cp.lastError,
          })),
        },
        null,
        2,
      ),
    );
    return;
  }

  console.log(
    JSON.stringify(
      {
        mode: 'live',
        target: options.target,
        chunks,
        dedupedCount: v2.dedupedCount,
        enrichedCount: kkEnriched.enrichedCount,
        pdfEnrichedCount: pdfEnriched.pdfEnrichedCount,
        ocrUsedCount: pdfEnriched.ocrUsedCount,
        pdfSkippedCount: pdfEnriched.skippedCount,
        inserted: totalInserted,
        updated: totalUpdated,
        positionsSaved: totalPositionsSaved,
        reviewedCount: enrichedItems.filter((item) => item.criteria.requirementsReviewed).length,
        errorsCount: v2.errors.length,
        sourceIssues: v2.sourceCheckpoints
          .filter((cp) => cp.lastError)
          .map(({ source, lastError }) => ({ source, message: lastError })),
      },
      null,
      2,
    ),
  );
  const prioritySources = new Set(['sbb', 'kariyer_kapisi']);
  if (
    options.priorityOnly &&
    v2.sourceCheckpoints.some((cp) => prioritySources.has(cp.source) && cp.lastError)
  ) {
    throw new Error('At least one priority source could not be read completely.');
  }
}

const isDirectEntry =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectEntry) {
  const options = parseSyncRemoteArgs(process.argv.slice(2));
  runSyncRemote(options).catch((err) => {
    const rawMsg = err instanceof Error ? err.message : String(err);
    const secret = process.env.SOURCE_INGEST_SECRET?.trim() || process.env.CRON_SECRET?.trim();
    console.error('sync-remote failed:', redactSecret(rawMsg, secret));
    process.exitCode = 1;
  });
}
