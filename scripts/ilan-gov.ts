import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import type { FetchAllOfficialV2Result } from '../src/modules/announcements/connectors';
import { stripTags } from '../src/modules/announcements/parsers';
import {
  parseIlanGovListing,
  readSupplementalSource,
  type RenderedIlanPage,
} from '../src/modules/announcements/supplemental-sources';

const execFileAsync = promisify(execFile);
const DETAIL_LIMIT = 3;
const MAX_CACHED_DETAILS = 200;

export type DumpDomFn = (url: string) => Promise<string>;

export function extractBodyTextFromDom(html: string): string {
  const body = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1] ?? html;
  return stripTags(
    body
      .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript\b[\s\S]*?<\/noscript>/gi, ' '),
  ).slice(0, 32_000);
}

export async function dumpDomWithChromium(
  targetUrl: string,
  options?: { chromeBin?: string; timeoutMs?: number; virtualTimeBudgetMs?: number },
): Promise<string> {
  const chromeBin = options?.chromeBin || process.env.CHROME_BIN || '/usr/bin/chromium';
  const timeoutMs = options?.timeoutMs ?? 35_000;
  const budgetMs = options?.virtualTimeBudgetMs ?? 12_000;
  const profileDir = await mkdtemp(path.join(tmpdir(), 'kbs-ilan-gov-'));
  try {
    const { stdout } = await execFileAsync(
      chromeBin,
      [
        '--headless=new',
        '--disable-gpu',
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-background-networking',
        `--user-data-dir=${profileDir}`,
        `--virtual-time-budget=${budgetMs}`,
        '--dump-dom',
        targetUrl,
      ],
      { timeout: timeoutMs, maxBuffer: 8 * 1024 * 1024 },
    );
    return stdout;
  } finally {
    await rm(profileDir, { recursive: true, force: true }).catch(() => {});
  }
}

export async function scanIlanGov(
  cacheDir?: string,
  dumpDom: DumpDomFn = dumpDomWithChromium,
  now = new Date(),
): Promise<FetchAllOfficialV2Result> {
  const cacheFile = cacheDir ? path.join(cacheDir, 'ilan-gov.json') : null;
  const cachedDetails: Record<string, string> = cacheFile
    ? await readFile(cacheFile, 'utf8')
        .then((raw) => {
          const parsed = JSON.parse(raw);
          return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
            ? (parsed as Record<string, string>)
            : {};
        })
        .catch(() => ({}))
    : {};

  const renderPage = async (baseUrl: string): Promise<RenderedIlanPage> => {
    const listingUrl = new URL(baseUrl);
    listingUrl.searchParams.set('currentPage', '1');
    const html = await dumpDom(listingUrl.href);
    const parsedItems = parseIlanGovListing(html);
    if (parsedItems.length === 0) {
      return { html, details: {} };
    }

    const details: Record<string, string> = {};
    const pendingUrls: string[] = [];
    for (const item of parsedItems) {
      if (typeof cachedDetails[item.sourceUrl] === 'string' && cachedDetails[item.sourceUrl].length > 0) {
        details[item.sourceUrl] = cachedDetails[item.sourceUrl];
      } else {
        pendingUrls.push(item.sourceUrl);
      }
    }

    for (const detailUrl of pendingUrls.slice(0, DETAIL_LIMIT)) {
      try {
        const parsedDetailUrl = new URL(detailUrl);
        if (parsedDetailUrl.origin !== listingUrl.origin) continue;
        const detailHtml = await dumpDom(parsedDetailUrl.href);
        const text = extractBodyTextFromDom(detailHtml);
        if (text.length > 0) {
          details[detailUrl] = text;
          cachedDetails[detailUrl] = text;
        }
      } catch {
        // Keep listing row even if an individual detail page times out.
      }
    }

    if (cacheFile) {
      const entries = Object.entries(cachedDetails).slice(-MAX_CACHED_DETAILS);
      await writeFile(cacheFile, JSON.stringify(Object.fromEntries(entries)), { mode: 0o600 }).catch(() => {});
    }

    return { html, details };
  };

  const result = await readSupplementalSource('ilan_gov', renderPage, undefined, now);
  return {
    items: result.items,
    rawCount: result.items.length,
    dedupedCount: result.items.length,
    errors: result.error ? [result.error] : [],
    sourceCheckpoints: [result.checkpoint],
  };
}
