import { NextResponse } from 'next/server';

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

// ponytail: per-isolate fixed window; upgrade to Cloudflare WAF Rate Limit Rule or D1 counter if distributed abuse appears
const buckets = new Map<string, RateLimitBucket>();

function extractClientIp(request: Request): string | null {
  const cfIp = request.headers.get('cf-connecting-ip')?.trim();
  if (cfIp) return cfIp;
  const xff = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return xff || null;
}

export function enforceAuthRateLimit(
  request: Request,
  action: string,
  maxRequests: number,
  windowMs: number,
): NextResponse | null {
  const ip = extractClientIp(request);
  if (!ip && process.env.NODE_ENV === 'test') {
    return null;
  }

  const now = Date.now();
  const key = `${action}:${ip ?? 'unknown'}`;
  const existing = buckets.get(key);

  if (!existing || existing.resetAt <= now) {
    if (buckets.size > 500) {
      for (const [bucketKey, bucket] of buckets) {
        if (bucket.resetAt <= now) buckets.delete(bucketKey);
      }
    }
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return null;
  }

  if (existing.count >= maxRequests) {
    const retryAfter = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
    return NextResponse.json(
      {
        error: 'Çok fazla deneme yapıldı. Lütfen birkaç dakika sonra tekrar deneyin.',
        code: 'RATE_LIMITED',
      },
      { status: 429, headers: { 'Retry-After': String(retryAfter) } },
    );
  }

  existing.count += 1;
  return null;
}

export function resetAuthRateLimits(): void {
  buckets.clear();
}
