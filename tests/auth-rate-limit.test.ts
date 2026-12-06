import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as forgotPasswordHandler } from '@/app/api/auth/forgot-password/route';
import { POST as loginHandler } from '@/app/api/auth/login/route';
import { POST as registerHandler } from '@/app/api/auth/register/route';
import { resetMemoryDb } from '@/modules/db';
import { enforceAuthRateLimit, resetAuthRateLimits } from '@/modules/identity/rate-limit';

function makeJsonRequest(url: string, body: unknown, headers: Record<string, string> = {}): Request {
  return new Request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
}

describe('auth rate limiting', () => {
  beforeEach(() => {
    resetMemoryDb();
    resetAuthRateLimits();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    resetAuthRateLimits();
  });

  it('bypasses in test environment when no IP header is present and enforces outside test', () => {
    for (let i = 0; i < 20; i += 1) {
      expect(enforceAuthRateLimit(new Request('http://localhost/api/auth/login'), 'login', 3, 60_000)).toBeNull();
    }

    vi.stubEnv('NODE_ENV', 'production');
    for (let i = 0; i < 3; i += 1) {
      expect(enforceAuthRateLimit(new Request('http://localhost/api/auth/login'), 'login', 3, 60_000)).toBeNull();
    }
    const blocked = enforceAuthRateLimit(new Request('http://localhost/api/auth/login'), 'login', 3, 60_000);
    expect(blocked?.status).toBe(429);
  });

  it('enforces per-action and per-ip windows, extracts first x-forwarded-for, and resets after windowMs', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-06T12:00:00Z'));

    const reqA1 = new Request('http://localhost/api/auth/login', {
      headers: { 'x-forwarded-for': '198.51.100.1, 10.0.0.2' },
    });
    const reqA2 = new Request('http://localhost/api/auth/login', {
      headers: { 'x-forwarded-for': '198.51.100.1, 10.0.0.9' },
    });
    const reqB = new Request('http://localhost/api/auth/login', {
      headers: { 'cf-connecting-ip': '198.51.100.2' },
    });

    expect(enforceAuthRateLimit(reqA1, 'login', 2, 60_000)).toBeNull();
    expect(enforceAuthRateLimit(reqA2, 'login', 2, 60_000)).toBeNull();

    const blocked = enforceAuthRateLimit(reqA1, 'login', 2, 60_000);
    expect(blocked).not.toBeNull();
    expect(blocked!.status).toBe(429);
    expect(Number(blocked!.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1);
    expect(await blocked!.json()).toEqual({
      error: 'Çok fazla deneme yapıldı. Lütfen birkaç dakika sonra tekrar deneyin.',
      code: 'RATE_LIMITED',
    });

    expect(enforceAuthRateLimit(reqB, 'login', 2, 60_000)).toBeNull();
    expect(enforceAuthRateLimit(reqA1, 'register', 2, 60_000)).toBeNull();

    vi.advanceTimersByTime(60_001);
    expect(enforceAuthRateLimit(reqA1, 'login', 2, 60_000)).toBeNull();
  });

  it('prunes expired buckets opportunistically when buckets exceed 500 entries', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-06T12:00:00Z'));

    for (let i = 0; i < 505; i += 1) {
      const req = new Request('http://localhost/api/auth/login', {
        headers: { 'cf-connecting-ip': `192.0.2.${i}` },
      });
      expect(enforceAuthRateLimit(req, 'login', 1, 10_000)).toBeNull();
    }

    vi.advanceTimersByTime(10_001);
    const probe = new Request('http://localhost/api/auth/login', {
      headers: { 'cf-connecting-ip': '192.0.2.0' },
    });
    expect(enforceAuthRateLimit(probe, 'login', 1, 10_000)).toBeNull();
  });

  it('enforces route limits on login (15), register (10), and forgot-password (6)', async () => {
    const loginHeaders = { 'cf-connecting-ip': '203.0.113.11' };
    for (let i = 0; i < 15; i += 1) {
      const res = await loginHandler(
        makeJsonRequest('http://localhost/api/auth/login', { email: 'a@b.com', password: 'wrong' }, loginHeaders),
      );
      expect(res.status).not.toBe(429);
    }
    const loginLimited = await loginHandler(
      makeJsonRequest('http://localhost/api/auth/login', { email: 'a@b.com', password: 'wrong' }, loginHeaders),
    );
    expect(loginLimited.status).toBe(429);

    const registerHeaders = { 'x-forwarded-for': '203.0.113.12, 10.0.0.1' };
    for (let i = 0; i < 10; i += 1) {
      const res = await registerHandler(
        makeJsonRequest('http://localhost/api/auth/register', { email: 'bad' }, registerHeaders),
      );
      expect(res.status).not.toBe(429);
    }
    const registerLimited = await registerHandler(
      makeJsonRequest('http://localhost/api/auth/register', { email: 'bad' }, registerHeaders),
    );
    expect(registerLimited.status).toBe(429);

    const forgotHeaders = { 'cf-connecting-ip': '203.0.113.13' };
    for (let i = 0; i < 6; i += 1) {
      const res = await forgotPasswordHandler(
        makeJsonRequest('http://localhost/api/auth/forgot-password', { email: 'user@example.com' }, forgotHeaders),
      );
      expect(res.status).not.toBe(429);
    }
    const forgotLimited = await forgotPasswordHandler(
      makeJsonRequest('http://localhost/api/auth/forgot-password', { email: 'user@example.com' }, forgotHeaders),
    );
    expect(forgotLimited.status).toBe(429);
  });
});
