# Project Handoff: Kamu Bildirim Sepeti

- **Updated:** 2026-12-04 15:12 +03:00
- **Status:** WIP (resmî kaynak tazeliği ve başvuru durumu)
- **Branch / HEAD:** `codex/yaklasan-ilanlar` @ `98d4de7`, Codex çalışma kopyası
- **Live URL:** `https://kpssportal.ozunekmekci.workers.dev` (Version `ca0b833b-5d7f-4f58-baa0-dde793149a20`, Cron `*/5 * * * *`)
- **Database (D1):** `kamu_bildirim_sepeti` (`37ec183a-11be-4a6c-b0fd-caa2039677f7`, `EEUR`, `0001..0004`, 160 canli ilan: 156 acik, 4 kapali)
- **Verified Baseline Commands:**
  - `npx vitest run --no-file-parallelism`: 42/42 dosya, 421/421 test gecti (`43.76s`, `EXIT=0`)
  - `npm run lint`, `npx tsc --noEmit`, `npm run build` (53 rota), `npm run build:worker`: `EXIT=0`
  - Hijyen kontrolu (`AGENTS.md` 10+, `CLAUDE.md`, `GEMINI.md`, `.github/copilot-instructions.md`, `.cursor/rules/project.mdc`, `.windsurfrules`, `.clinerules`, `HANDOFF.md`, `.agents/skills/github-handoff/SKILL.md`): `0` em-dash (`\u2014`)
- **Bu değişiklik:** `npm test -- --no-file-parallelism` (42 dosya, 424 test), `npm run lint`, `npx tsc --noEmit`, `npm run build` (53 rota), `CIRCLE_NODE_TOTAL=1 npm run build:worker`, Wrangler paket provası, `node scripts/browser-audit.mjs` (14 rota, 20 yerleşim, 5 etkileşim) ve `git diff --check` geçti. Canlı yayın kontrolü bekliyor.

## Current Goal
Kariyer Kapısı ve SBB ilanlarını hızlı edinmek ve doğru başvuru durumuyla göstermek. Aktif değişiklik, başvurusu gelecekte başlayan ilanları görünür tutmak ve açık ilan sayısına katmamak. Plan: [Faz 9](docs/ROADMAP.md#öncelik-sırası-sonraki-fazlar).

## Completed Since Last Handoff (Coklu-Ajan Uyumluluk & Direktif Optimizasyonu)
- **Kanonik Direktif & Devir Protokolu (`AGENTS.md`, `.agents/skills/github-handoff/SKILL.md`):** `AGENTS.md` tek dogruluk kaynagi olarak guncellendi (SBB Kamu Ilan, `pdf-criteria.ts`, `official-link.ts`, `kpss_archive_summary.json`, `scripts/pdf-extract.ts`, `scripts/sync-remote.ts`, Edge/bundle kurallari, 44px dokunma hedefi, `npx tsc --noEmit` dogrulama kapisi ve Cross-Agent Entrypoints haritasi eklendi; 1-9. satir Next.js blogu korundu). `SKILL.md` icindeki `handoff-snapshot.sh` yolu duzeltildi ve desteklenen ajan listesi genisletildi.
- **Coklu-Ajan Yonlendirici Giris Dosyalari (`CLAUDE.md`, `GEMINI.md`, `.github/copilot-instructions.md`, `.cursor/rules/project.mdc`, `.windsurfrules`, `.clinerules`):** Claude Code, Gemini CLI / Antigravity, GitHub Copilot, Cursor (`alwaysApply: true`), Windsurf ve Cline / Roo Code icin kural tekrari yaratmayan kisa bootstrap dosyalari eklendi/hizalandi; tum ajanlar acilista dogrudan `AGENTS.md` + `HANDOFF.md` + `.agents/skills/github-handoff/SKILL.md` dosyalarina yonlendirilir.

## Decisions & Constraints (Do Not Re-litigate)
- **Tek Kaynak Ajan Mimarisi:** Kalici kurallar yalnizca `AGENTS.md`, canli durum yalnizca `HANDOFF.md` icinde tutulur; diger ajan dosyalari ince yonlendiricidir (drift yok).
- **Oncelik Sirasi:** Faz 7 + Faz 9 Sprint 1 + SBB/ISKUR PDF+OCR + Saha Cilasi tamam -> Faz 9 Sprint 2 veya Faz 10 -> **Faz 8 EN SON** (odeme/e-posta demoda kalir).
- **R2 & Istemci Tam Havuz Karari (YAGNI):** R2 incremental cache ve istemciye tum 160+ ilani indirme yerine debounced `/api/announcements` sunucu filtrelemesi tercih edildi.
- **WAF / Push-Ingest Mimarisi:** `kamuilan.sbb.gov.tr` ve `api.kariyerkapisi.gov.tr` Worker egress kisiti nedeniyle `.github/workflows/sync-official-sources.yml` (`scripts/sync-remote.ts`) `POST /api/cron/ingest` uzerinden basar; `checkpoints.activeCount` canli D1 acik sayisini yansitir.
- **Marka, Hijyen & Dizin:** YALNIZCA **Kamu Bildirim Sepeti**; 0 yasakli rakip adi, 0 em-dash (`\u2014`), `AGENTS.md` 1-9. satirlari koru; gercek repo `/home/znekm/Belgeler/kpssAtama`.

## Known Risks / Open Blockers
- 4 Aralık canlı kontrolde Worker SBB için HTTP 403, Kariyer Kapısı için RSS geri dönüşü bildirdi. GitHub Actions son dört aralığı yaklaşık 15 ila 24 saat oldu. Yerel `npm run sync:remote -- --dry-run --enrich-limit=0 --pdf-limit=0 --ocr-limit=0` 130 SBB ve 34 Kariyer Kapısı kaydı, 0 kaynak hatası bildirdi.
- Bozköy'ün 21–23 Aralık itfaiye eri alımı [27 Kasım Resmî Gazete duyurusuyla](https://www.resmigazete.gov.tr/ilanlar/eskiilanlar/2026/11/20261127-4-2.pdf) iptal edilmiş. İki canlı kayıt tespit edildi (`sbb-19e513b2ca14a4ca`, `iskur-b727b9192671a043`). Kodda doğrulanmış bu iki kimlik için iptal önceliği eklendi. Yeni iptalleri asıl ilanla otomatik eşleştirme açık.
- Canli D1 icinde daha once yazilmis bazi SBB `summary` satirlarinda cift parantez kalintisi bir sonraki `sync-official-sources.yml` / `sync:remote` calismasinda `parseSbbKamuIlanHtml` temizligiyle yenilenir.

## Next Atomic Steps
1. Yaklaşan başvuru durumu ve Bozköy iptal düzeltmesinin tam test, Worker paket ve canlı kontrolünü bitir.
2. Faz 9 Sprint 2 kapsamında kaynak bazında başarılı aktarım zamanını ve yayın gecikmesini ölç.

## Copy-Paste Resume Prompt
> Read `AGENTS.md`, `HANDOFF.md`, `.agents/skills/github-handoff/SKILL.md`, `docs/PROGRESS.md`, and `docs/ROADMAP.md`. Run `git status --short && git log -n 5 --oneline` and `npm test && npm run lint` to confirm baseline, follow all Decisions & Constraints without re-litigating (priority: Phase 9/10 before Phase 8), and execute Next Atomic Step #1.
