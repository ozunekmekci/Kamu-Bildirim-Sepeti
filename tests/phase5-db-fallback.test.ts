import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

describe('getDb D1 schema verification and fallback', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.doUnmock('@opennextjs/cloudflare');
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('falls back to MemoryDbAdapter when local D1 lacks announcements table', async () => {
    const firstMock = vi.fn().mockRejectedValue(new Error('D1_ERROR: no such table: announcements'));
    const prepareMock = vi.fn(() => ({
      bind: () => ({ first: firstMock, all: vi.fn(), run: vi.fn() }),
      first: firstMock,
      all: vi.fn(),
      run: vi.fn(),
    }));

    vi.doMock('@opennextjs/cloudflare', () => ({
      getCloudflareContext: vi.fn(async () => ({
        env: {
          DB: {
            prepare: prepareMock,
            batch: vi.fn(),
          },
        },
      })),
    }));

    const { getDb, MemoryDbAdapter, resetMemoryDb } = await import('@/modules/db');
    resetMemoryDb();

    const db = await getDb();
    expect(db).toBeInstanceOf(MemoryDbAdapter);
    expect(prepareMock).toHaveBeenCalledWith('SELECT 1 FROM announcements LIMIT 1');

    const announcements = await db.listAnnouncements();
    expect(announcements.length).toBeGreaterThanOrEqual(24);
  });

  it.each(['missing binding', 'failed schema check', 'missing context'])(
    'rejects Worker database failure: %s',
    async (failure) => {
      vi.stubGlobal('navigator', { userAgent: 'Cloudflare-Workers' });
      vi.stubEnv('CRON_SECRET', 'test-cron-key');
      vi.doMock('@opennextjs/cloudflare', () => ({
        getCloudflareContext: async () => {
          if (failure === 'missing context') throw new Error('context unavailable');
          return {
            env: failure === 'missing binding' ? {} : {
              DB: { prepare: () => ({ first: async () => { throw new Error('schema unavailable'); } }) },
            },
          };
        },
      }));

      const { getDb, DatabaseUnavailableError } = await import('@/modules/db');
      await expect(getDb()).rejects.toBeInstanceOf(DatabaseUnavailableError);
      const { GET } = await import('@/app/api/health/route');
      expect((await GET()).status).toBe(503);
      const { PUT } = await import('@/app/api/profile/route');
      await expect(PUT(new Request('https://example.test/api/profile', { method: 'PUT' })))
        .rejects.toBeInstanceOf(DatabaseUnavailableError);
      const { POST } = await import('@/app/api/cron/ingest/route');
      await expect(POST(new Request('https://example.test/api/cron/ingest', {
        method: 'POST',
        headers: { authorization: 'Bearer test-cron-key' },
        body: JSON.stringify({ items: [], checkpoints: [] }),
      }))).rejects.toBeInstanceOf(DatabaseUnavailableError);
    },
  );

  it('returns D1Adapter and caches schema verification when announcements table exists', async () => {
    const firstMock = vi.fn().mockResolvedValue({ '1': 1 });
    const prepareMock = vi.fn(() => ({
      bind: () => ({ first: firstMock, all: vi.fn(), run: vi.fn() }),
      first: firstMock,
      all: vi.fn(),
      run: vi.fn(),
    }));

    const d1Binding = {
      prepare: prepareMock,
      batch: vi.fn(),
    };

    vi.doMock('@opennextjs/cloudflare', () => ({
      getCloudflareContext: vi.fn(async () => ({
        env: {
          DB: d1Binding,
        },
      })),
    }));

    const { getDb, D1Adapter } = await import('@/modules/db');

    const db1 = await getDb();
    expect(db1).toBeInstanceOf(D1Adapter);
    expect(prepareMock).toHaveBeenCalledTimes(1);

    const db2 = await getDb();
    expect(db2).toBeInstanceOf(D1Adapter);
    expect(prepareMock).toHaveBeenCalledTimes(1);
  });
});
