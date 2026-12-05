<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Kamu Bildirim Sepeti - Canonical Agent Directives

> **Single Source of Truth:** All AI coding agents (Antigravity, Claude Code, Codex CLI, Cursor, Windsurf, GitHub Copilot, Gemini CLI, Cline/Roo Code, OpenCode) MUST follow this file for permanent rules/architecture and `HANDOFF.md` for live state. Other agent entrypoint files (`CLAUDE.md`, `GEMINI.md`, `.github/copilot-instructions.md`, `.cursor/rules/project.mdc`, `.windsurfrules`, `.clinerules`) are thin pointers back here.

## Mandatory Agent Bootstrap (First 30 Seconds)
1. Read `HANDOFF.md` (live status, deploy state, settled decisions, Next Atomic Step #1, and any `AUTO-SNAPSHOT` block).
2. Read `.agents/skills/github-handoff/SKILL.md` (cross-agent GitHub continuity protocol).
3. Read `docs/PROGRESS.md` (latest verified milestone) and `docs/ROADMAP.md` (phase scope & priorities).
4. Run `git status --short && git log -n 5 --oneline` to verify disk truth matches `HANDOFF.md`.
5. Run baseline health check (`npm test && npm run lint` or `npx vitest run --no-file-parallelism && npm run lint`) before editing.
6. Honor `Decisions & Constraints` in `HANDOFF.md` without re-litigating (current priority: **Phase 9 Sprint 2 / Phase 10 before Phase 8**, payments/email stay in demo mode until Phase 8).
7. Execute `Next Atomic Steps` #1 directly. When wrapping up (or at `<= 20%` quota/context), run the full `github-handoff` flow: update `HANDOFF.md` + `docs/PROGRESS.md`, pass all verification gates, commit cleanly, and `git push origin main`.

## Product & Hard Rules
- **Brand:** ONLY **Kamu Bildirim Sepeti**. Never reference or introduce any competing third-party app name anywhere in code, comments, tests, or docs.
- **Copy Hygiene:** Never use the em dash character (`\u2014`) in UI copy, error messages, or documentation (excluding the auto-generated Next.js header on lines 1-9 of this file). Use commas, colons, periods, or parentheses instead.
- **No Fabricated Claims:** Never add fake user counts, fake uptime claims, or fake testimonials.
- **Official Sources & Binding Disclaimer:**
  - Kariyer Kapısı: `https://kariyerkapisi.gov.tr`
  - SBB Kamu İlan: `https://kamuilan.sbb.gov.tr/` (detail pages require SBB Referer; use `official-link.ts` fallback for external clicks)
  - İŞKUR: `https://www.iskur.gov.tr/`
  - Resmî Gazete: `https://www.resmigazete.gov.tr/`
  - Basın İlan Kurumu: `https://www.ilan.gov.tr/ilan/kategori/8/kamu-akademik-personel`
  - Yerel Yönetimler Genel Müdürlüğü: `https://yerelyonetimler.csb.gov.tr/duyurular`
  - ÖSYM KPSS Arşivi: preserved under `/kpss-arsivi`
  - Every announcement view and legal notice must state that the official text published by the hiring public institution is binding and takes precedence in case of discrepancy.
- **UI & Accessibility:** Support both Light and Dark themes (`@custom-variant dark (&:where(.dark, .dark *));`) with WCAG AA contrast (`>= 4.5:1` body text), crisp 1px borders, `tabular-nums` on numbers/dates/quotas, `>= 44px` mobile touch targets, and no gradients, glassmorphism, or decorative glows.
- **KVKK & Security:** Disclose the 5 collected data categories (Ad [İsteğe bağlı], E-posta adresi, Kullanıcı kimlikleri, Telefon numarası [İsteğe bağlı], Profil bilgileri), state no third-party data sharing, encryption in transit, and self-service permanent deletion (`DELETE /api/account` with `'SIL'` confirmation). Never stage `.env*`, secrets, or tokens.
- **Edge & Bundle Discipline:** Keep Edge/Worker modules (`src/modules/**`, `src/app/**`) free of `node:*` imports (e.g. `pdf-criteria.ts` is pure Edge; CLI PDF/OCR lives in `scripts/pdf-extract.ts`). Keep `kpss_records.json` out of Worker SSR paths (use `src/data/kpss_archive_summary.json` via `npm run build:archive-summary`).

## Cross-Agent Entrypoints Map
| Agent / IDE | Entrypoint File | Role |
| --- | --- | --- |
| Codex CLI / OpenCode / General | `AGENTS.md` | Canonical permanent rules & architecture (this file) |
| All Agents (Live State) | `HANDOFF.md` | Live deploy state, settled decisions, Next Atomic Step #1 |
| Claude Code | `CLAUDE.md` | `@AGENTS.md` + `@HANDOFF.md` bootstrap pointer |
| Gemini CLI / Antigravity | `GEMINI.md` | `@AGENTS.md` + `@HANDOFF.md` bootstrap pointer |
| GitHub Copilot | `.github/copilot-instructions.md` | Bootstrap pointer to `AGENTS.md` + `HANDOFF.md` |
| Cursor | `.cursor/rules/project.mdc` | `alwaysApply: true` pointer to `AGENTS.md` + `HANDOFF.md` |
| Windsurf | `.windsurfrules` | Bootstrap pointer to `AGENTS.md` + `HANDOFF.md` |
| Cline / Roo Code | `.clinerules` | Bootstrap pointer to `AGENTS.md` + `HANDOFF.md` |
| Handoff Protocol & Hooks | `.agents/skills/github-handoff/SKILL.md`, `.agents/hooks.json` | Wrap-up/resume procedure + SessionStart/PreInvocation/Stop hooks |

## Architecture & Deep Modules Map

| Layer | Path | Responsibility |
| --- | --- | --- |
| Announcements | `src/modules/announcements/` (`types.ts`, `taxonomy.ts`, `connectors.ts`, `parsers.ts`, `pdf-criteria.ts`, `official-link.ts`, `seed.ts`, `service.ts`, `index.ts`) | Unified `Announcement` & `AnnouncementPosition` schemas, Kariyer Kapısı JSON API/detail/altilan + SBB (deterministic IDs & Referer-safe links) + İŞKUR Kamu Memur + RG connectors, pure Edge PDF criteria enrichment, taxonomy, cross-source dedupe, and `syncOfficialSourcesV2` |
| Matching | `src/modules/matching/` (`engine.ts`, `index.ts`) | Profile & sub-position eligibility scoring (`evaluateAnnouncementMatch`, `matchAnnouncementsForProfile`, `matchedPositionCount`, `scoreMargin`, license/certificate/department checks) reusing `@/lib/turkish`, `@/data/departments`, `@/data/qualifications` |
| Database | `src/modules/db/` (`types.ts`, `d1-adapter.ts`, `memory-adapter.ts`, `index.ts`) | `DatabaseAdapter` seam with Cloudflare D1 adapter (`announcement_positions`, `source_checkpoints`, `saved_searches`, monotonic upsert & RSS status preservation, demo/noise pruning) and `MemoryDbAdapter` fallback |
| Worker Cron & Push-Ingest | `custom-worker.mjs`, `src/modules/worker/scheduled.ts`, `wrangler.jsonc`, `scripts/sync-remote.ts`, `scripts/pdf-extract.ts`, `.github/workflows/sync-official-sources.yml` | OpenNext `fetch` + DO re-exports wrapped with `scheduled()` (`*/5 * * * *`) calling `/api/cron/sync`, plus GitHub Actions `npm run sync:remote` (with `pdftotext`/Tesseract OCR enrichment) -> `POST /api/cron/ingest` push pipeline |
| Identity | `src/modules/identity/` (`crypto.ts`, `service.ts`, `index.ts`) | Edge-compatible Web Crypto PBKDF2 + HMAC-SHA256 `kbs_session` cookies, registration/login, email verification & password reset tokens, profile management, KVKK cascade deletion |
| Tracking | `src/modules/tracking/` (`email-adapters.ts`, `service.ts`, `index.ts`) | Saved announcements, saved search alerts, free/premium save limits, notification preferences, reminder & new-announcement deduplication behind `Resend`/`MailChannels`/`Noop` `EmailAdapter` seam |
| Billing | `src/modules/billing/` (`payment-adapters.ts`, `service.ts`, `index.ts`) | `EntitlementGate` (Free: 15 visible / 10 saved; Premium: unlimited + profile match + instant alerts) and `Demo`/`Stripe`/`iyzico` `PaymentAdapter` seam with fail-closed webhook verification |
| Web Push & SW | `src/modules/push/` (`vapid.ts`, `service.ts`, `index.ts`), `public/sw.js` | Zero-dep Web Crypto RFC 8291 (`aes128gcm`) & RFC 8292 (`ES256` VAPID) sender, `VapidWebPushAdapter`, 404/410 auto-pruning, `dispatchPushForNewAnnouncements`, and lightweight PWA Service Worker |
| Analytics & SEO | `src/modules/analytics/` (`public-insights.ts`, `index.ts`), `src/data/kpss_archive_summary.json`, `scripts/generate-archive-summary.ts`, `src/app/sitemap.ts` | Precomputed `<100KB` KPSS archive summary (`npm run build:archive-summary`), live insights, 81-province SEO catalog (`getCitySeoCatalog`, `getCityLandingData`, `getSourceLandingData`), scenario delta (`compareProfileScenarios`), and expanded sitemap |
| D1 Schema | `migrations/0001_init.sql`..`0004_phase7_enrichment.sql` | SQLite/D1 schema (users, sessions, auth_tokens, user_profiles, announcements, announcement_positions, source_checkpoints, saved_announcements, saved_searches, notification_prefs, reminder_logs, subscriptions, sync_runs, push_subscriptions) with `ON DELETE CASCADE` |
| API Routes | `src/app/api/**` | `auth/*`, `profile`, `account`, `announcements/{,id,matched}`, `saved`, `saved-searches`, `notifications/preferences`, `billing/*`, `push/*`, `cron/{sync,ingest}`, `sync/status`, `health` |
| App Routes | `src/app/**` | `/`, `/analiz`, `/sehir/[slug]`, `/kaynak/[slug]`, `/ilan/[id]`, `/kayitli`, `/profil`, `/ayarlar`, `/premium`, `/giris`, `/kayit`, `/sifre-sifirla`, `/eposta-dogrula`, `/kpss-arsivi`, `/gizlilik-politikasi`, `/kullanim-kosullari` |
| Deploy, Probe & QA | `scripts/setup-cloudflare.sh`, `scripts/probe-sources.ts`, `scripts/browser-audit.mjs`, `.env.example` | Dry-run Wrangler D1/VAPID setup, live official source diagnostic probe (`npm run probe:sources`), headless Chromium audit (`node scripts/browser-audit.mjs`), and 17-variable `.env.example` |

## Environment Variables
- Site & Auth/Cron: `NEXT_PUBLIC_SITE_URL`, `SESSION_SECRET`, `CRON_SECRET`
- Email: `RESEND_API_KEY`, `MAILCHANNELS_API_KEY`, `EMAIL_FROM`
- Billing & Webhooks: `PAYMENT_PROVIDER`, `STRIPE_SECRET_KEY`, `STRIPE_PRICE_ID_PREMIUM`, `STRIPE_WEBHOOK_SECRET`, `IYZICO_API_KEY`, `IYZICO_SECRET_KEY`, `IYZICO_BASE_URL`
- Web Push (VAPID): `VAPID_PUBLIC_KEY`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`

## Verification & Commit Convention
Every milestone must pass all checks before updating `HANDOFF.md` + `docs/PROGRESS.md` and committing:
1. `npm test` (or `npx vitest run --no-file-parallelism` on constrained runners)
2. `npm run lint`
3. `npx tsc --noEmit`
4. `npm run build`
5. `npm run build:worker`
(Run `node scripts/browser-audit.mjs` for UI/route changes.)

Use structured commit messages in Turkish/English ASCII summary format:
```text
feat(scope): short milestone summary

Tamamlananlar:
- ...

Dogrulama:
- npm test: ...
- npm run lint: ...
- npm run build: ...
- npm run build:worker: ...

Kaldigimiz Yer:
- ...

Sonraki Adim:
- ...
```
